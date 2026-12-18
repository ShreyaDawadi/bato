/** Finding stops: autocomplete, and lookup by id. */
import { pool } from "../config/database.js";
import { loadSql } from "../db/loadSql.js";

const SEARCH_SQL = loadSql("search_stops.sql");

export type VerificationStatus = "demo" | "unverified" | "community" | "verified";

export type Stop = {
  id: string;
  name: string;
  nameNe: string | null;
  /** area, municipality and landmark tell apart stops that share a name. */
  area: string | null;
  municipality: string | null;
  landmark: string | null;
  verificationStatus: VerificationStatus;
};

/** matchedAlias is set when the stop was found by another name, not its own. */
export type StopMatch = Stop & { matchedAlias: string | null };

export async function searchStops(query: string, limit: number): Promise<StopMatch[]> {
  // Same clean-up as stop_aliases.normalized_alias in the database.
  const text = query.trim().replace(/\s+/g, " ").toLowerCase();
  // In LIKE, % and _ are wildcards; escape them so they match literally.
  const pattern = text.replace(/[\\%_]/g, "\\$&");
  const { rows } = await pool.query<StopMatch>(SEARCH_SQL, [text, pattern, limit]);
  return rows;
}

/** Returns null when the stop does not exist or is not active. */
export async function getActiveStop(id: string): Promise<Stop | null> {
  const { rows } = await pool.query<Stop>(
    `SELECT id, name, name_ne AS "nameNe", area, municipality, landmark,
            verification_status AS "verificationStatus"
     FROM stops WHERE id = $1 AND is_active`,
    [id],
  );
  return rows[0] ?? null;
}
