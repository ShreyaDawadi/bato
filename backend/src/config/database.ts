/**
 * PostgreSQL connection pool.
 *
 * A "pool" keeps a few database connections open and lends them out to
 * requests, which is much faster than opening a new connection each time.
 * All SQL in Bato goes through this pool using parameterized queries
 * ($1, $2, ...) so user input can never be executed as SQL.
 */
import pg from "pg";
import { env } from "./env.js";

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on("error", (error) => {
  // An idle connection failed (e.g. the database restarted). The pool
  // replaces it automatically; we only log it.
  console.error("[database] idle client error:", error.message);
});

export async function closePool(): Promise<void> {
  await pool.end();
}
