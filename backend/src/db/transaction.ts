import type { PoolClient } from "pg";
import { pool } from "../config/database.js";

/** Runs several statements as one: either all of them are saved, or none. */
export async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    // If even ROLLBACK fails, the connection is unusable and must not be reused.
    await client.query("ROLLBACK").catch((reason: Error) => (broken = reason));
    throw error;
  } finally {
    client.release(broken);
  }
}
