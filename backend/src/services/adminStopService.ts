/** Adding and changing stops. Stops are hidden, never deleted, because routes and suggestions refer to them. */
import type { PoolClient } from "pg";
import { pool } from "../config/database.js";
import { inTransaction } from "../db/transaction.js";
import { recordChange, stopSnapshot, type Changer } from "./adminChangeService.js";
import { HttpError } from "../utils/httpError.js";
import { escapeLike, normalizeSearchText } from "../utils/searchText.js";
import type { Stop, VerificationStatus } from "./stopService.js";

type Alias = { alias: string; language: "en" | "ne" | "ne-Latn" };

type StopInput = Omit<Stop, "id" | "verificationStatus"> & {
  location: { latitude: number; longitude: number } | null;
  aliases: Alias[];
  isActive: boolean;
  verificationStatus: Exclude<VerificationStatus, "demo">;
};

export type AdminStop = Stop &
  Pick<StopInput, "location" | "aliases" | "isActive"> & {
    lastVerifiedAt: Date | null;
    updatedAt: Date;
    /** Active routes that use this stop. */
    routeCount: number;
  };

const SELECT_STOP = `
  SELECT s.id, s.name, s.name_ne AS "nameNe", s.area, s.municipality, s.landmark,
         s.verification_status AS "verificationStatus", s.is_active AS "isActive",
         s.last_verified_at AS "lastVerifiedAt", s.updated_at AS "updatedAt",
         CASE WHEN s.location IS NOT NULL THEN json_build_object(
           'latitude', ST_Y(s.location::geometry), 'longitude', ST_X(s.location::geometry)
         ) END AS location,
         COALESCE((
           SELECT json_agg(json_build_object('alias', a.alias, 'language', a.language) ORDER BY a.id)
           FROM stop_aliases a WHERE a.stop_id = s.id
         ), '[]'::json) AS aliases,
         (SELECT count(DISTINCT rs.route_id)::int
          FROM route_stops rs JOIN routes r ON r.id = rs.route_id AND r.is_active
          WHERE rs.stop_id = s.id) AS "routeCount"
  FROM stops s`;

export async function findStopForAdmin(id: string, db: Pick<PoolClient, "query"> = pool): Promise<AdminStop | null> {
  const { rows } = await db.query<AdminStop>(`${SELECT_STOP} WHERE s.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function listStopsForAdmin(
  filter: { q?: string; status?: VerificationStatus; active?: boolean },
  limit: number,
  offset: number,
): Promise<{ total: number; stops: AdminStop[] }> {
  const pattern = filter.q === undefined ? null : `%${escapeLike(normalizeSearchText(filter.q))}%`;
  // A filter that is NULL matches everything.
  const where = `
    WHERE ($1::text IS NULL OR lower(s.name) LIKE $1 OR lower(s.name_ne) LIKE $1 OR EXISTS (
            SELECT 1 FROM stop_aliases a WHERE a.stop_id = s.id AND a.normalized_alias LIKE $1))
      AND ($2::text IS NULL OR s.verification_status = $2)
      AND ($3::boolean IS NULL OR s.is_active = $3)`;
  const values = [pattern, filter.status ?? null, filter.active ?? null];
  const count = await pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM stops s ${where}`, values);
  const { rows } = await pool.query<AdminStop>(
    `${SELECT_STOP} ${where} ORDER BY lower(s.name), s.id LIMIT $4 OFFSET $5`,
    [...values, limit, offset],
  );
  return { total: count.rows[0]!.total, stops: rows };
}

/**
 * Two real stops can share a name (both sides of a road), so this is a
 * question to the admin, not a rule.
 */
async function refuseSameName(client: PoolClient, name: string, ownId: string | null): Promise<void> {
  const { rowCount } = await client.query(
    "SELECT 1 FROM stops WHERE lower(name) = lower($1) AND id IS DISTINCT FROM $2::bigint LIMIT 1",
    [name, ownId],
  );
  if (rowCount) throw new HttpError(409, "STOP_NAME_EXISTS", "Another stop already has this name");
}

async function saveAliases(client: PoolClient, stopId: string, aliases: Alias[]): Promise<void> {
  await client.query("DELETE FROM stop_aliases WHERE stop_id = $1", [stopId]);
  // The same name written twice is kept once.
  await client.query(
    `INSERT INTO stop_aliases (stop_id, alias, language)
     SELECT $1, alias, language
     FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS given (alias, language, position)
     ORDER BY position
     ON CONFLICT (stop_id, normalized_alias) DO NOTHING`,
    [stopId, aliases.map(({ alias }) => alias), aliases.map(({ language }) => language)],
  );
}

/** Values $1 to $9 for the statements below. ST_MakePoint gives NULL for NULL. */
const stopValues = (input: StopInput) => [
  input.name,
  input.nameNe,
  input.area,
  input.municipality,
  input.landmark,
  input.location?.longitude ?? null,
  input.location?.latitude ?? null,
  input.isActive,
  input.verificationStatus,
];
const POINT = "ST_SetSRID(ST_MakePoint($6::float8, $7::float8), 4326)::geography";

export function createStop(input: StopInput, allowSameName: boolean, by: Changer): Promise<AdminStop> {
  return inTransaction(async (client) => {
    if (!allowSameName) await refuseSameName(client, input.name, null);
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO stops (name, name_ne, area, municipality, landmark, location, is_active,
                          verification_status, last_verified_at)
       VALUES ($1, $2, $3, $4, $5, ${POINT}, $8, $9::text, CASE WHEN $9::text = 'verified' THEN now() END)
       RETURNING id`,
      stopValues(input),
    );
    const { id } = rows[0]!;
    await saveAliases(client, id, input.aliases);
    const stop = (await findStopForAdmin(id, client))!;
    await recordChange(client, { by, subject: "stop", subjectId: id, action: "created", before: null, after: stopSnapshot(stop) });
    return stop;
  });
}

/** `loadedVersion` is the updatedAt the admin saw when they started editing. */
export function updateStop(
  id: string,
  input: StopInput,
  loadedVersion: Date,
  allowSameName: boolean,
  by: Changer,
): Promise<AdminStop> {
  return inTransaction(async (client) => {
    // FOR UPDATE makes a second admin wait here until the first one is done.
    const { rows } = await client.query<{ name: string; status: VerificationStatus; updatedAt: Date }>(
      `SELECT name, verification_status AS status, updated_at AS "updatedAt" FROM stops WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const current = rows[0];
    if (!current) throw new HttpError(404, "STOP_NOT_FOUND", "Stop not found");
    if (current.status === "demo") throw new HttpError(409, "DEMO_STOP", "Demonstration stops cannot be edited");
    if (current.updatedAt.getTime() !== loadedVersion.getTime()) {
      throw new HttpError(409, "STOP_CHANGED", "This stop was changed after you loaded it");
    }
    // Only ask when the name changes, not at every later edit.
    if (!allowSameName && input.name.toLowerCase() !== current.name.toLowerCase()) {
      await refuseSameName(client, input.name, id);
    }
    const before = stopSnapshot((await findStopForAdmin(id, client))!);
    await client.query(
      `UPDATE stops
       SET name = $1, name_ne = $2, area = $3, municipality = $4, landmark = $5, location = ${POINT},
           is_active = $8, verification_status = $9::text,
           -- An edit does not count as a new check, so a verified stop keeps its date.
           last_verified_at = CASE
             WHEN $9::text <> 'verified' THEN NULL
             WHEN verification_status = 'verified' THEN last_verified_at
             ELSE now()
           END
       WHERE id = $10`,
      [...stopValues(input), id],
    );
    await saveAliases(client, id, input.aliases);
    const stop = (await findStopForAdmin(id, client))!;
    await recordChange(client, { by, subject: "stop", subjectId: id, action: "changed", before, after: stopSnapshot(stop) });
    return stop;
  });
}
