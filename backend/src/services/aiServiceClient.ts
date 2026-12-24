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

/** Words of a question that name a place, and stops with a similar name: score 0-100, best first. */
export type PlaceInQuestion = { text: string; matches: { id: string; score: number }[] };
type Understood = {
  start: PlaceInQuestion | null;
  end: PlaceInQuestion | null;
  /** Set alone, for a question about the buses at one stop. */
  about: PlaceInQuestion | null;
  /** Set alone, for a question about a route: ids, best first. */
  routes: string[];
};

/** Null when the AI service does not answer, or not properly. */
export async function understandQuestion(
  question: string,
  stops: { id: string; names: string[] }[],
  routes: { id: string; name: string; code: string | null; direction: string; vehicle: string }[],
): Promise<Understood | null> {
  try {
    const response = await fetch(`${env.AI_SERVICE_URL}/api/v1/understand`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Internal-Api-Key": env.AI_SERVICE_API_KEY },
      body: JSON.stringify({ question, stops, routes }),
      signal: AbortSignal.timeout(env.AI_SERVICE_TIMEOUT_MS),
    });
    if (response.ok) return (await response.json()) as Understood;
    // The status only: the question is nobody else's business.
    console.error(`AI service refused a question: HTTP ${response.status}`);
  } catch (error) {
    console.error("AI service did not answer a question:", error instanceof Error ? error.name : "unknown error");
  }
  return null;
}
