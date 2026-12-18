/** Waits until the whole stack works, then loads the demo network. */
import { readFile } from "node:fs/promises";
import { query, pool } from "./tests/database.js";

const HEALTH_URL = "http://localhost:3100/api/v1/health";
const PATIENCE_MS = 90_000;

async function waitForStack(): Promise<void> {
  const deadline = Date.now() + PATIENCE_MS;
  let last = "no answer";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(5_000) });
      last = `${response.status} ${await response.text()}`;
      // "ok" needs all four parts: this answer comes through the website, from
      // the backend, which has asked the database and the AI service.
      if (response.ok && JSON.parse(last.slice(4)).status === "ok") return;
    } catch (error) {
      last = String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The stack did not start. Last answer: ${last}`);
}

export default async function globalSetup(): Promise<void> {
  await waitForStack();
  // Left over when the tests ran before against the same stack.
  await query("DELETE FROM users WHERE email LIKE '%@e2e.test'");
  await query("DELETE FROM routes WHERE route_name ILIKE 'e2e %'");
  await query("DELETE FROM stops WHERE name ILIKE 'e2e %'");
  await query(await readFile(new URL("../database/seeds/development/0001_demo_network.sql", import.meta.url), "utf8"));
  await pool.end();
}
