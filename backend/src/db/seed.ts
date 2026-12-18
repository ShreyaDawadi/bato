/**
 * Loads the demonstration data in database/seeds/development.
 *
 * Unlike migrations, seeds can be run again at any time: they replace the
 * rows marked 'demo'. They are for development only, so production is refused.
 *
 * Usage (from the repository root):  npm run db:seed
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PoolClient } from "pg";
import { env } from "../config/env.js";
import { pool } from "../config/database.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const SEEDS_DIR = path.resolve(here, "../../../database/seeds/development");

/** Runs every seed file on the given client. The caller owns the transaction. */
export async function runSeeds(client: PoolClient): Promise<string[]> {
  if (env.NODE_ENV === "production") {
    throw new Error("demonstration data must not be loaded in production");
  }
  const files = (await readdir(SEEDS_DIR)).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    await client.query(await readFile(path.join(SEEDS_DIR, file), "utf8"));
  }
  return files;
}

async function main(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const files = await runSeeds(client);
    await client.query("COMMIT");
    for (const file of files) console.log(`  seeded ${file}`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// Run directly from the command line.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main()
    .catch((error) => {
      console.error(`[seed] ${(error as Error).message}`);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
