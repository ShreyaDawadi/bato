/**
 * Client for the Python FastAPI AI service.
 *
 * Express is the only component that talks to FastAPI. Every call has a
 * timeout, so a slow or crashed AI service can never block route search.
 */
import { env } from "../config/env.js";

export type AiServiceHealth =
  | { status: "ok"; latencyMs: number; version?: string }
  | { status: "unavailable"; latencyMs: number; reason: string };

export async function checkAiServiceHealth(): Promise<AiServiceHealth> {
  const started = performance.now();
  try {
    const response = await fetch(`${env.AI_SERVICE_URL}/health`, {
      headers: { "X-Internal-Api-Key": env.AI_SERVICE_API_KEY },
      signal: AbortSignal.timeout(env.AI_SERVICE_TIMEOUT_MS),
    });
    const latencyMs = Math.round(performance.now() - started);
    if (!response.ok) {
      return { status: "unavailable", latencyMs, reason: `HTTP ${response.status}` };
    }
    const body = (await response.json()) as { version?: string };
    return { status: "ok", latencyMs, version: body.version };
  } catch (error) {
    const latencyMs = Math.round(performance.now() - started);
    const reason =
      error instanceof Error && error.name === "TimeoutError" ? "timeout" : "connection failed";
    return { status: "unavailable", latencyMs, reason };
  }
}
