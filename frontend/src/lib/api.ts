/**
 * Typed helpers for calling the Bato API.
 * All requests go to /api/v1 on the same origin; next.config.ts forwards
 * them to Express.
 */
export const API_BASE = "/api/v1";

type ServiceStatus = { status: "ok" | "unavailable"; latencyMs: number; reason?: string };

export type SystemHealth = {
  status: "ok" | "degraded" | "down";
  timestamp: string;
  uptimeSeconds: number;
  services: {
    database: ServiceStatus & { postgresVersion?: string; postgisVersion?: string | null };
    aiService: ServiceStatus & { version?: string };
  };
};

export async function fetchHealth(signal?: AbortSignal): Promise<SystemHealth> {
  const response = await fetch(`${API_BASE}/health`, { signal, cache: "no-store" });
  // 503 still carries a health body (database down), so read it either way.
  if (!response.ok && response.status !== 503) {
    throw new Error(`Backend responded with HTTP ${response.status}`);
  }
  return (await response.json()) as SystemHealth;
}

/** An error answer from the API. `code` is stable, e.g. "STOP_NOT_FOUND". */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    /** Names of the fields that were refused, for VALIDATION_ERROR. */
    public readonly fields: string[] = [],
  ) {
    super(`API error ${status} ${code}`);
    this.name = "ApiError";
  }
}

/** The answer, and when it was saved if it is an offline copy (see public/sw.js). */
async function requestWithAge<T>(path: string, init?: RequestInit): Promise<{ body: T; savedAt: string | null }> {
  const response = await fetch(`${API_BASE}${path}`, init);
  if (!response.ok) {
    // The proxy answers with plain text when the backend is not running.
    const body = (await response.json().catch(() => null)) as {
      error?: { code?: string; details?: unknown };
    } | null;
    const details = body?.error?.details;
    const fields = Array.isArray(details) ? details.map((issue) => String(issue?.path?.[0])) : [];
    throw new ApiError(response.status, body?.error?.code ?? "UNKNOWN", fields);
  }
  // 204 means success without a body.
  const body = (response.status === 204 ? undefined : await response.json()) as T;
  return { body, savedAt: response.headers.get("x-bato-saved-at") };
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  return (await requestWithAge<T>(path, init)).body;
}

function getJson<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  return requestJson(`${path}?${new URLSearchParams(params)}`, { signal });
}

function postJson<T>(path: string, body: object = {}, method: "POST" | "PUT" | "PATCH" = "POST"): Promise<T> {
  return requestJson(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export type VerificationStatus = "demo" | "unverified" | "community" | "verified";

export type Stop = {
  id: string;
  name: string;
  nameNe: string | null;
  area: string | null;
  municipality: string | null;
  landmark: string | null;
  verificationStatus: VerificationStatus;
};

/** The position of some stops is not known. */
export type StopOnMap = Stop & { location: { latitude: number; longitude: number } | null };

export type StopMatch = Stop & { matchedAlias: string | null };

export type JourneyStop = Pick<StopOnMap, "id" | "name" | "nameNe" | "verificationStatus" | "location">;

export type JourneyLeg = {
  /** On foot to the first stop of this bus, in a straight line; 0 = already there. */
  walkMeters: number;
  routeId: string;
  routeName: string;
  routeCode: string | null;
  directionLabel: string;
  verificationStatus: VerificationStatus;
  vehicleType: { code: string; nameEn: string; nameNe: string };
  /** From the boarding stop to the alighting stop, both included. */
  stops: JourneyStop[];
};

export type Journey = {
  transfers: number;
  stopCount: number;
  /** Empty when the two stops are so close that you can walk. */
  legs: JourneyLeg[];
  /** On foot from the last bus to the destination, or the whole way without a bus. */
  walkToEndMeters: number;
};

export type JourneySearchResult = {
  from: StopOnMap;
  to: StopOnMap;
  journeys: Journey[];
  /** Set when there was no connection and this is the copy saved on this device. */
  savedAt: string | null;
};

export async function searchStops(q: string, signal?: AbortSignal): Promise<StopMatch[]> {
  return (await getJson<{ stops: StopMatch[] }>("/stops", { q }, signal)).stops;
}

export type NearbyStop = Stop & { distanceMeters: number };

/** The nearest stops with a bus. Four decimals are about 10 m: no more is needed. */
export async function findNearbyStops(
  { latitude, longitude }: { latitude: number; longitude: number },
  signal?: AbortSignal,
): Promise<NearbyStop[]> {
  const round = (degrees: number) => Number(degrees.toFixed(4));
  const { stops } = await requestJson<{ stops: NearbyStop[] }>("/stops/nearby", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ latitude: round(latitude), longitude: round(longitude) }),
    signal,
  });
  return stops;
}

/** `near` is the closest stop with another name, to tell apart stops that share one. */
export type AskChoice = Stop & { near: Pick<Stop, "name" | "nameNe"> | null };
/** A place named in a question: `stop` when it is certain, otherwise the stops it may be. */
export type AskedPlace = { heard: string; stop: Stop | null; choices: AskChoice[] };
/**
 * `about` is set alone, for a question about the buses at one stop, and `routes`
 * for a question about a route: the routes it may be, best first.
 */
export type AskAnswer = { from: AskedPlace | null; to: AskedPlace | null; about: AskedPlace | null; routes: RouteListItem[] };

/** "kalanki bata ratnapark jane bus" */
export const askForJourney = (question: string) => postJson<AskAnswer>("/ask", { question });

/** The address of a search; public/sw.js stores answers under exactly this address. */
/** The longest walk the API allows, and the default. */
export const MAX_WALK_METERS = 500;

/** maxWalk only when it is shorter than the default, so most searches keep one address (and offline copy). */
export const journeysPath = (from: string, to: string, maxWalk = MAX_WALK_METERS) =>
  `/journeys?${new URLSearchParams({ from, to, ...(maxWalk < MAX_WALK_METERS && { maxWalk: String(maxWalk) }) })}`;

export async function findJourneys(
  from: string,
  to: string,
  maxWalk: number,
  signal?: AbortSignal,
): Promise<JourneySearchResult> {
  const path = journeysPath(from, to, maxWalk);
  const { body, savedAt } = await requestWithAge<Omit<JourneySearchResult, "savedAt">>(path, { signal });
  return { ...body, savedAt };
}

export type User = {
  id: string;
  email: string;
  displayName: string;
  role: "user" | "admin";
  /** False until they open the link we sent. Needed for sending suggestions. */
  emailVerified: boolean;
  /** Of the emails Bato sends. */
  language: "en" | "ne";
  /** The longest single walk in journey results. */
  maxWalkMeters: number;
};
export type Preferences = Partial<Pick<User, "language" | "maxWalkMeters">>;

export async function updatePreferences(preferences: Preferences): Promise<User> {
  return (await postJson<{ user: User }>("/auth/me", preferences, "PATCH")).user;
}

// The login itself is an HttpOnly cookie: the browser stores and sends it, and
// this code never sees it.

/** The logged-in user, or null for a guest. */
export async function fetchCurrentUser(signal?: AbortSignal): Promise<User | null> {
  return (await requestJson<{ user: User | null }>("/auth/me", { signal, cache: "no-store" })).user;
}

export async function login(input: { email: string; password: string }): Promise<User> {
  return (await postJson<{ user: User }>("/auth/login", input)).user;
}

export async function register(input: {
  email: string;
  password: string;
  displayName: string;
  language: User["language"];
}): Promise<User> {
  return (await postJson<{ user: User }>("/auth/register", input)).user;
}

export function logout(): Promise<void> {
  return postJson("/auth/logout");
}

/** `token` comes from the link in the email. */
export function verifyEmail(token: string): Promise<void> {
  return postJson("/auth/verify-email", { token });
}

export function resendVerificationEmail(): Promise<void> {
  return postJson("/auth/verify-email/resend");
}

/** Also succeeds when no account has this email, so that nobody can find out. */
export function requestPasswordReset(email: string): Promise<void> {
  return postJson("/auth/forgot-password", { email });
}

export function resetPassword(input: { token: string; password: string }): Promise<void> {
  return postJson("/auth/reset-password", input);
}

/** Other devices are logged out; this one stays logged in. */
export function changePassword(input: { currentPassword: string; newPassword: string }): Promise<void> {
  return postJson("/auth/password", input);
}

/** The new address must be confirmed again. */
export async function changeEmail(input: { password: string; email: string }): Promise<User> {
  return (await postJson<{ user: User }>("/auth/email", input, "PUT")).user;
}

/** Returns how many other logins were ended. */
export async function logoutOtherDevices(): Promise<number> {
  return (await postJson<{ loggedOut: number }>("/auth/logout-others")).loggedOut;
}

export function deleteAccount(password: string): Promise<void> {
  return postJson("/auth/delete-account", { password });
}

/** One direction of a bus route; the return trip is a separate route. */
export type RouteSummary = {
  id: string;
  routeName: string;
  routeCode: string | null;
  directionLabel: string;
  verificationStatus: VerificationStatus;
  vehicleType: { code: string; nameEn: string; nameNe: string };
};

/** Enough to name a route, e.g. in a picker. */
export type RouteName = Pick<RouteSummary, "id" | "routeName" | "directionLabel">;

export type RouteListItem = RouteSummary & {
  totalStops: number;
  firstStop: string | null;
  lastStop: string | null;
  firstStopNe: string | null;
  lastStopNe: string | null;
};

export type RouteDetails = RouteSummary & {
  lastVerifiedAt: string | null;
  reverseRouteId: string | null;
  /** In travel order. A circular route repeats a stop. */
  stops: StopOnMap[];
};

export type RoutePage = {
  total: number;
  routes: RouteListItem[];
  /** The stop of the filter. */
  stop: Pick<Stop, "id" | "name" | "nameNe"> | null;
};

/** Empty filters are left out. */
export function listRoutes(
  filter: { q: string; vehicleType: string; stop: string },
  offset: number,
  signal?: AbortSignal,
): Promise<RoutePage> {
  const used = Object.entries(filter).filter(([, value]) => value !== "");
  return getJson("/routes", { ...Object.fromEntries(used), offset: String(offset) }, signal);
}

export async function searchRoutes(q: string, signal?: AbortSignal): Promise<RouteSummary[]> {
  return (await getJson<{ routes: RouteListItem[] }>("/routes", { q, limit: "8" }, signal)).routes;
}

export async function fetchRoute(id: string, signal?: AbortSignal): Promise<RouteDetails> {
  return (await requestJson<{ route: RouteDetails }>(`/routes/${encodeURIComponent(id)}`, { signal })).route;
}

export type SuggestionType = "missing_stop" | "missing_route" | "wrong_stop" | "wrong_route" | "other";

export type Suggestion = {
  id: string;
  type: SuggestionType;
  message: string;
  stop: { id: string; name: string } | null;
  route: { id: string; routeName: string; directionLabel: string } | null;
  status: "pending" | "approved" | "rejected";
  reviewerNote: string | null;
  createdAt: string;
};

export type NewSuggestion = { type: SuggestionType; message: string; stopId?: string; routeId?: string };

export async function sendSuggestion(input: NewSuggestion): Promise<Suggestion> {
  return (await postJson<{ suggestion: Suggestion }>("/suggestions", input)).suggestion;
}

/** The logged-in user's own suggestions, newest first. */
export function fetchSuggestions(
  offset: number,
  signal?: AbortSignal,
): Promise<{ total: number; suggestions: Suggestion[] }> {
  return requestJson(`/suggestions?offset=${offset}`, { signal, cache: "no-store" });
}

/** A suggestion as an admin sees it. */
export type AdminSuggestion = Suggestion & { senderName: string };

export function fetchSuggestionsForReview(
  status: Suggestion["status"],
  offset: number,
  signal?: AbortSignal,
): Promise<{ total: number; suggestions: AdminSuggestion[] }> {
  return requestJson(`/admin/suggestions?status=${status}&offset=${offset}`, { signal, cache: "no-store" });
}

export async function reviewSuggestion(
  id: string,
  input: { decision: "approved" | "rejected"; note: string },
): Promise<void> {
  await postJson(`/admin/suggestions/${id}/review`, input);
}

export type StopAlias = { alias: string; language: "en" | "ne" | "ne-Latn" };

/** What an admin can fill in for a stop. */
export type StopInput = Omit<Stop, "id" | "verificationStatus"> & {
  location: { latitude: number; longitude: number } | null;
  aliases: StopAlias[];
  isActive: boolean;
  verificationStatus: Exclude<VerificationStatus, "demo">;
  /** Save even if another stop already has this name. */
  allowSameName?: boolean;
};

export type AdminStop = Stop &
  Pick<StopInput, "location" | "aliases" | "isActive"> & {
    lastVerifiedAt: string | null;
    /** Sent back with a change, so that nobody's newer change is lost. */
    updatedAt: string;
    /** Active routes that use this stop. */
    routeCount: number;
  };

export type AdminFilter = { q: string; status: string; active: string };

/** Empty filters are left out. */
function getAdminList<T>(path: string, filter: AdminFilter, offset: number, signal?: AbortSignal): Promise<T> {
  const used = Object.entries(filter).filter(([, value]) => value !== "");
  const query = new URLSearchParams({ ...Object.fromEntries(used), offset: String(offset) });
  return requestJson(`${path}?${query}`, { signal, cache: "no-store" });
}

export function listStopsForAdmin(
  filter: AdminFilter,
  offset: number,
  signal?: AbortSignal,
): Promise<{ total: number; stops: AdminStop[] }> {
  return getAdminList("/admin/stops", filter, offset, signal);
}

export async function fetchStopForAdmin(id: string, signal?: AbortSignal): Promise<AdminStop> {
  const path = `/admin/stops/${encodeURIComponent(id)}`;
  return (await requestJson<{ stop: AdminStop }>(path, { signal, cache: "no-store" })).stop;
}

export async function createStop(input: StopInput): Promise<AdminStop> {
  return (await postJson<{ stop: AdminStop }>("/admin/stops", input)).stop;
}

export async function updateStop(id: string, input: StopInput & { updatedAt: string }): Promise<AdminStop> {
  return (await postJson<{ stop: AdminStop }>(`/admin/stops/${id}`, input, "PUT")).stop;
}

/** What an admin can fill in for one direction of a route. */
export type RouteInput = Pick<RouteSummary, "routeName" | "directionLabel"> & {
  routeCode: string | null;
  /** The code of the vehicle type, e.g. "bus". */
  vehicleType: string;
  reverseRouteId: string | null;
  /** In travel order. */
  stopIds: string[];
  isActive: boolean;
  verificationStatus: Exclude<VerificationStatus, "demo">;
  /** Save even if another route has the same name, direction and vehicle. */
  allowDuplicate?: boolean;
};

export type AdminRoute = RouteSummary & {
  isActive: boolean;
  lastVerifiedAt: string | null;
  /** Sent back with a change, so that nobody's newer change is lost. */
  updatedAt: string;
  reverseRoute: RouteName | null;
  /** In travel order, including hidden stops. */
  stops: (Stop & { isActive: boolean })[];
};

export function listRoutesForAdmin(
  filter: AdminFilter,
  offset: number,
  signal?: AbortSignal,
): Promise<{ total: number; routes: AdminRoute[] }> {
  return getAdminList("/admin/routes", filter, offset, signal);
}

export async function fetchRouteForAdmin(id: string, signal?: AbortSignal): Promise<AdminRoute> {
  const path = `/admin/routes/${encodeURIComponent(id)}`;
  return (await requestJson<{ route: AdminRoute }>(path, { signal, cache: "no-store" })).route;
}

export async function createRoute(input: RouteInput): Promise<AdminRoute> {
  return (await postJson<{ route: AdminRoute }>("/admin/routes", input)).route;
}

export async function updateRoute(id: string, input: RouteInput & { updatedAt: string }): Promise<AdminRoute> {
  return (await postJson<{ route: AdminRoute }>(`/admin/routes/${id}`, input, "PUT")).route;
}

export type ChangeSubject = "stop" | "route" | "suggestion" | "user";

/** One entry in the record of who changed what. */
export type AdminChange = {
  id: string;
  subject: ChangeSubject;
  subjectId: string;
  action: "created" | "changed" | "approved" | "rejected" | "made_admin" | "removed_admin";
  /** The item's name after the change; a user's email. */
  name: string;
  /** id is null for the command line and for deleted accounts. */
  admin: { id: string | null; name: string };
  /** The fields that differ between before and after. */
  fields: string[];
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
};

/** Latest first. Without a subject, the changes of everything. */
export function fetchAdminChanges(
  filter: { subject?: ChangeSubject; subjectId?: string },
  offset: number,
  signal?: AbortSignal,
): Promise<{ total: number; changes: AdminChange[] }> {
  const query = new URLSearchParams({ offset: String(offset) });
  if (filter.subject) query.set("subject", filter.subject);
  if (filter.subjectId) query.set("subjectId", filter.subjectId);
  return requestJson(`/admin/changes?${query}`, { signal, cache: "no-store" });
}

export type SavedJourney = {
  from: Pick<Stop, "id" | "name" | "nameNe">;
  to: Pick<Stop, "id" | "name" | "nameNe">;
  /** False while one of the stops is hidden. */
  isAvailable: boolean;
};

/** The logged-in user's own saved journeys, newest first; savedAt as in findJourneys. */
export async function fetchSavedJourneys(signal?: AbortSignal): Promise<{ journeys: SavedJourney[]; savedAt: string | null }> {
  const path = "/saved-journeys";
  const { body, savedAt } = await requestWithAge<{ savedJourneys: SavedJourney[] }>(path, { signal, cache: "no-store" });
  return { journeys: body.savedJourneys, savedAt };
}

export function saveJourney(from: string, to: string): Promise<unknown> {
  return requestJson(`/saved-journeys/${from}/${to}`, { method: "PUT" });
}

export function unsaveJourney(from: string, to: string): Promise<void> {
  return requestJson(`/saved-journeys/${from}/${to}`, { method: "DELETE" });
}

export type PlaceKind = "home" | "work" | "other";
export type Place = {
  stop: Stop;
  kind: PlaceKind;
  /** Only for "other"; the website names home and work in the language of the page. */
  label: string | null;
  /** False while the stop is hidden. */
  isAvailable: boolean;
};
export type PlaceInput = { kind: "home" | "work" } | { kind: "other"; label: string };

/** The logged-in user's places: home, work, then the others by name. */
export async function fetchPlaces(signal?: AbortSignal): Promise<Place[]> {
  return (await requestJson<{ places: Place[] }>("/places", { signal, cache: "no-store" })).places;
}

/** Saves a stop as a place, or changes one. A new home or work replaces the old one. */
export async function savePlace(stopId: string, input: PlaceInput): Promise<Place> {
  return (await postJson<{ place: Place }>(`/places/${stopId}`, input, "PUT")).place;
}

export function removePlace(stopId: string): Promise<void> {
  return requestJson(`/places/${stopId}`, { method: "DELETE" });
}
