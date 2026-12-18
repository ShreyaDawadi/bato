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
  ) {
    super(`API error ${status} ${code}`);
    this.name = "ApiError";
  }
}

async function getJson<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${API_BASE}${path}?${new URLSearchParams(params)}`, { signal });
  if (!response.ok) {
    // The proxy answers with plain text when the backend is not running.
    const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    throw new ApiError(response.status, body?.error?.code ?? "UNKNOWN");
  }
  return (await response.json()) as T;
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
