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

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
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
  return (response.status === 204 ? undefined : await response.json()) as T;
}

function getJson<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  return requestJson(`${path}?${new URLSearchParams(params)}`, { signal });
}

function postJson<T>(path: string, body: object = {}): Promise<T> {
  return requestJson(path, {
    method: "POST",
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

export type StopMatch = Stop & { matchedAlias: string | null };

export type JourneyStop = Pick<Stop, "id" | "name" | "nameNe" | "verificationStatus">;

export type JourneyLeg = {
  routeId: string;
  routeName: string;
  routeCode: string | null;
  directionLabel: string;
  verificationStatus: VerificationStatus;
  vehicleType: { code: string; nameEn: string; nameNe: string };
  /** From the boarding stop to the alighting stop, both included. */
  stops: JourneyStop[];
};

export type Journey = { transfers: number; stopCount: number; legs: JourneyLeg[] };

export type JourneySearchResult = { from: Stop; to: Stop; journeys: Journey[] };

export async function searchStops(q: string, signal?: AbortSignal): Promise<StopMatch[]> {
  return (await getJson<{ stops: StopMatch[] }>("/stops", { q }, signal)).stops;
}

export function findJourneys(from: string, to: string, signal?: AbortSignal): Promise<JourneySearchResult> {
  return getJson("/journeys", { from, to }, signal);
}

export type User = { id: string; email: string; displayName: string; role: "user" | "admin" };

// The login itself is an HttpOnly cookie: the browser stores and sends it, and
// this code never sees it.

/** The logged-in user, or null for a guest. */
export async function fetchCurrentUser(signal?: AbortSignal): Promise<User | null> {
  return (await requestJson<{ user: User | null }>("/auth/me", { signal, cache: "no-store" })).user;
}

export async function login(input: { email: string; password: string }): Promise<User> {
  return (await postJson<{ user: User }>("/auth/login", input)).user;
}

export async function register(input: { email: string; password: string; displayName: string }): Promise<User> {
  return (await postJson<{ user: User }>("/auth/register", input)).user;
}

export function logout(): Promise<void> {
  return postJson("/auth/logout");
}
