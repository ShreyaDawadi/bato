/**
 * Health checks for the backend's dependencies.
 *
 * - database: can we run a query, and is PostGIS installed?
 * - aiService: is FastAPI reachable? (optional — Bato must keep working
 *   without it, so its failure makes the system "degraded", not "down")
 */
import { pool } from "../config/database.js";
import { checkAiServiceHealth, type AiServiceHealth } from "./aiServiceClient.js";

export type DatabaseHealth =
  | { status: "ok"; latencyMs: number; postgresVersion: string; postgisVersion: string | null }
  | { status: "unavailable"; latencyMs: number; reason: string };

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  const started = performance.now();
  try {
    const { rows } = await pool.query<{ pg: string; postgis: string | null }>(
      `SELECT current_setting('server_version') AS pg,
              (SELECT extversion FROM pg_extension WHERE extname = 'postgis') AS postgis`,
    );
    const row = rows[0];
    return {
      status: "ok",
      latencyMs: Math.round(performance.now() - started),
      postgresVersion: row?.pg?.split(" ")[0] ?? "unknown",
      postgisVersion: row?.postgis ?? null,
    };
  } catch {
    return {
      status: "unavailable",
      latencyMs: Math.round(performance.now() - started),
      reason: "database query failed",
    };
  }
}

export type SystemHealth = {
  status: "ok" | "degraded" | "down";
  timestamp: string;
  uptimeSeconds: number;
  services: { database: DatabaseHealth; aiService: AiServiceHealth };
};

export async function getSystemHealth(): Promise<SystemHealth> {
  const [database, aiService] = await Promise.all([checkDatabaseHealth(), checkAiServiceHealth()]);
  let status: SystemHealth["status"] = "ok";
  if (database.status !== "ok") status = "down";
  else if (aiService.status !== "ok") status = "degraded";
  return {
    status,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    services: { database, aiService },
  };
}
