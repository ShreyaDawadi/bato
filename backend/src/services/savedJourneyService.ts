/** Journeys a user saved to open again. Only the two stops are stored. */
import type { PoolClient } from "pg";
import { pool } from "../config/database.js";
import { inTransaction } from "../db/transaction.js";
import { HttpError } from "../utils/httpError.js";

const MAX_PER_USER = 50;

type StopName = { id: string; name: string; nameNe: string | null };

export type SavedJourney = {
  from: StopName;
  to: StopName;
  /** False while one of the stops is hidden, so a search would not work. */
  isAvailable: boolean;
  createdAt: Date;
};

const SELECT_SAVED = `
  SELECT json_build_object('id', a.id::text, 'name', a.name, 'nameNe', a.name_ne) AS "from",
         json_build_object('id', b.id::text, 'name', b.name, 'nameNe', b.name_ne) AS "to",
         a.is_active AND b.is_active AS "isAvailable",
         j.created_at AS "createdAt"
  FROM saved_journeys j
  JOIN stops a ON a.id = j.from_stop_id
  JOIN stops b ON b.id = j.to_stop_id
  WHERE j.user_id = $1`;

/** Newest first. There are never more than MAX_PER_USER, so no pages are needed. */
export async function listSavedJourneys(userId: string): Promise<SavedJourney[]> {
  const { rows } = await pool.query<SavedJourney>(
    `${SELECT_SAVED} ORDER BY j.created_at DESC, j.from_stop_id, j.to_stop_id`,
    [userId],
  );
  return rows;
}

async function findSaved(client: PoolClient, key: [string, string, string]): Promise<SavedJourney | null> {
  const { rows } = await client.query<SavedJourney>(
    `${SELECT_SAVED} AND j.from_stop_id = $2 AND j.to_stop_id = $3`,
    key,
  );
  return rows[0] ?? null;
}

/** Saving a journey that is already saved changes nothing. */
export function saveJourney(userId: string, fromStopId: string, toStopId: string): Promise<SavedJourney> {
  if (fromStopId === toStopId) {
    throw new HttpError(400, "SAME_STOP", "Start and destination must be different stops");
  }
  const key: [string, string, string] = [userId, fromStopId, toStopId];
  return inTransaction(async (client) => {
    // One save at a time per user, so that the limit is exact.
    await client.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [userId]);
    const existing = await findSaved(client, key);
    if (existing) return existing;

    const stops = await client.query("SELECT 1 FROM stops WHERE id IN ($1, $2) AND is_active", [
      fromStopId,
      toStopId,
    ]);
    if (stops.rowCount !== 2) throw new HttpError(404, "STOP_NOT_FOUND", "Stop not found");
    const { rows } = await client.query<{ total: number }>(
      "SELECT count(*)::int AS total FROM saved_journeys WHERE user_id = $1",
      [userId],
    );
    if (rows[0]!.total >= MAX_PER_USER) {
      throw new HttpError(409, "TOO_MANY_SAVED", `You can save ${MAX_PER_USER} journeys`);
    }
    await client.query("INSERT INTO saved_journeys (user_id, from_stop_id, to_stop_id) VALUES ($1, $2, $3)", key);
    return (await findSaved(client, key))!;
  });
}

/** Removing a journey that is not saved is fine: the result is the same. */
export async function removeSavedJourney(userId: string, fromStopId: string, toStopId: string): Promise<void> {
  await pool.query("DELETE FROM saved_journeys WHERE user_id = $1 AND from_stop_id = $2 AND to_stop_id = $3", [
    userId,
    fromStopId,
    toStopId,
  ]);
}
