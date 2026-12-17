/**
 * Minimal SQL migration runner.
 *
 * A "migration" is a numbered .sql file in database/migrations that changes
 * the schema. This script:
 *   1. creates a schema_migrations table (if missing) to remember what ran,
 *   2. runs each new file in filename order, each inside a transaction,
 *   3. records it, so it never runs twice.
 * If a file fails, its transaction rolls back and nothing partial is left.
 *
 * Usage (from backend/):  npm run db:migrate
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../config/database.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR =
  process.env.MIGRATIONS_DIR ?? path.resolve(here, "../../../database/migrations");

export async function runMigrations(log: (msg: string) => void = console.log): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  const { rows } = await pool.query<{ filename: string }>("SELECT filename FROM schema_migrations");
  const done = new Set(rows.map((r) => r.filename));
  const applied: string[] = [];

  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
      await client.query("COMMIT");
      applied.push(file);
      log(`  applied ${file}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
    } finally {
      client.release();
    }
  }
  if (applied.length === 0) log("  database is up to date");
  return applied;
}

// Run directly from the command line.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  console.log(`[migrate] using ${MIGRATIONS_DIR}`);
  runMigrations()
    .then(() => pool.end())
    .catch(async (error) => {
      console.error(`[migrate] ${(error as Error).message}`);
      await pool.end();
      process.exit(1);
    });
}
