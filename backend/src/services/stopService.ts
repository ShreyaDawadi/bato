/** Finding stops: autocomplete, and lookup by id. */
import { pool } from "../config/database.js";
import { loadSql } from "../db/loadSql.js";
import { escapeLike, normalizeSearchText } from "../utils/searchText.js";

const SEARCH_SQL = loadSql("search_stops.sql");
const NEARBY_SQL = loadSql("nearby_stops.sql");
const NEARBY_METERS = 3_000;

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

/** A stop to draw on a map. The position of some stops is not known. */
export type StopOnMap = Stop & { location: { latitude: number; longitude: number } | null };

/** matchedAlias is set when the stop was found by another name, not its own. */
export type StopMatch = Stop & { matchedAlias: string | null };

export async function searchStops(query: string, limit: number): Promise<StopMatch[]> {
  const text = normalizeSearchText(query);
  const { rows } = await pool.query<StopMatch>(SEARCH_SQL, [text, escapeLike(text), limit]);
  return rows;
}

export type NearbyStop = Stop & { distanceMeters: number };

/** The nearest stops where a bus can be boarded, at most 3 km away. */
export async function findNearbyStops(
  { latitude, longitude }: { latitude: number; longitude: number },
  limit: number,
): Promise<NearbyStop[]> {
  const { rows } = await pool.query<NearbyStop>(NEARBY_SQL, [longitude, latitude, NEARBY_METERS, limit]);
  return rows;
}

/** Returns null when the stop does not exist or is not active. */
export async function getActiveStop(id: string): Promise<StopOnMap | null> {
  const { rows } = await pool.query<StopOnMap>(
    `SELECT id, name, name_ne AS "nameNe", area, municipality, landmark,
            verification_status AS "verificationStatus",
            CASE WHEN location IS NOT NULL THEN json_build_object(
              'latitude', ST_Y(location::geometry), 'longitude', ST_X(location::geometry)) END AS location
     FROM stops WHERE id = $1 AND is_active`,
    [id],
  );
  return rows[0] ?? null;
}
