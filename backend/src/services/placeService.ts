/** Places a user often travels from or to: home, work, or a stop with a name of their own. */
import type { PoolClient } from "pg";
import { pool } from "../config/database.js";
import { inTransaction } from "../db/transaction.js";
import { HttpError } from "../utils/httpError.js";
import type { Stop } from "./stopService.js";

export const MAX_PLACES = 20;

export type PlaceKind = "home" | "work" | "other";
export type PlaceInput = { kind: "home" | "work" } | { kind: "other"; label: string };

export type Place = {
  /** The whole stop, so that the website can put it straight into the journey search. */
  stop: Stop;
  kind: PlaceKind;
  /** Only for "other": home and work are named by the website, in the language of the page. */
  label: string | null;
  /** False while the stop is hidden, so a search would not work. */
  isAvailable: boolean;
  createdAt: Date;
};

const SELECT_PLACES = `
  SELECT json_build_object('id', s.id::text, 'name', s.name, 'nameNe', s.name_ne, 'area', s.area,
                           'municipality', s.municipality, 'landmark', s.landmark,
                           'verificationStatus', s.verification_status) AS stop,
         p.kind, p.label, s.is_active AS "isAvailable", p.created_at AS "createdAt"
  FROM favorite_places p
  JOIN stops s ON s.id = p.stop_id
  WHERE p.user_id = $1`;

/** Home, then work, then the others by name. There are never more than MAX_PLACES. */
export async function listPlaces(userId: string): Promise<Place[]> {
  const { rows } = await pool.query<Place>(
    `${SELECT_PLACES} ORDER BY array_position(ARRAY['home', 'work', 'other'], p.kind), lower(p.label), p.stop_id`,
    [userId],
  );
  return rows;
}

async function findPlace(client: PoolClient, userId: string, stopId: string): Promise<Place> {
  const { rows } = await client.query<Place>(`${SELECT_PLACES} AND p.stop_id = $2`, [userId, stopId]);
  return rows[0]!;
}

/**
 * Saves a stop as a place, or changes the kind or name of one. A new home or
 * work takes the place of the old one, which is removed.
 */
export function savePlace(userId: string, stopId: string, input: PlaceInput): Promise<Place> {
  const label = input.kind === "other" ? input.label : null;
  return inTransaction(async (client) => {
    // One change at a time per user, so that the limit and "one home" are exact.
    await client.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [userId]);
    const stop = await client.query("SELECT 1 FROM stops WHERE id = $1 AND is_active", [stopId]);
    if (stop.rowCount !== 1) throw new HttpError(404, "STOP_NOT_FOUND", "Stop not found");

    if (input.kind !== "other") {
      await client.query("DELETE FROM favorite_places WHERE user_id = $1 AND kind = $2 AND stop_id <> $3", [
        userId,
        input.kind,
        stopId,
      ]);
    }
    const { rows } = await client.query<{ total: number; known: boolean }>(
      `SELECT count(*)::int AS total, bool_or(stop_id = $2) IS TRUE AS known
       FROM favorite_places WHERE user_id = $1`,
      [userId, stopId],
    );
    if (!rows[0]!.known && rows[0]!.total >= MAX_PLACES) {
      throw new HttpError(409, "TOO_MANY_PLACES", `You can keep ${MAX_PLACES} places`);
    }
    await client.query(
      `INSERT INTO favorite_places (user_id, stop_id, kind, label) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, stop_id) DO UPDATE SET kind = EXCLUDED.kind, label = EXCLUDED.label`,
      [userId, stopId, input.kind, label],
    );
    return findPlace(client, userId, stopId);
  });
}

/** Removing a stop that is not a place is fine: the result is the same. */
export async function removePlace(userId: string, stopId: string): Promise<void> {
  await pool.query("DELETE FROM favorite_places WHERE user_id = $1 AND stop_id = $2", [userId, stopId]);
}
