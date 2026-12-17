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
