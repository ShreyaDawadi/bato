/**
 * Adds the stops and routes in database/imports/openstreetmap, as "unverified".
 *
 * Only rows whose osm_ref is not in the database yet are added, so it can be
 * run again at any time and never overwrites what an admin has changed.
 *
 * Usage (from the repository root):  npm run db:import:osm
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PoolClient } from "pg";
import { pool } from "../config/database.js";
import { inTransaction } from "./transaction.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const IMPORT_DIR = path.resolve(here, "../../../database/imports/openstreetmap");

export type OsmStop = {
  osmRef: string;
  name: string;
  nameNe: string | null;
  landmark: string | null;
  latitude: number;
  longitude: number;
  aliases: { alias: string; language: "en" | "ne" }[];
};
export type OsmRoute = {
  /** Ends in "#reverse" when the return trip is a guess: the mapped route backwards, with detours around one-way streets. */
  osmRef: string;
  reverseOsmRef: string | null;
  routeName: string;
  directionLabel: string;
  vehicleType: string;
  /** The osmRef of each stop, in travel order. */
  stops: string[];
};

export async function readOsmFiles(): Promise<{ stops: OsmStop[]; routes: OsmRoute[] }> {
  const read = async (file: string) => JSON.parse(await readFile(path.join(IMPORT_DIR, file), "utf8"));
  return { stops: await read("stops.json"), routes: await read("routes.json") };
}

/** Returns how many stops and routes were added. The caller owns the transaction. */
export async function importOsm(client: PoolClient): Promise<{ stops: number; routes: number }> {
  const data = await readOsmFiles();
  const stops = await client.query<{ osmRef: string }>(
    `INSERT INTO stops (osm_ref, name, name_ne, landmark, location, verification_status)
     SELECT s."osmRef", s.name, s."nameNe", s.landmark,
            ST_SetSRID(ST_MakePoint(s.longitude, s.latitude), 4326)::geography, 'unverified'
     FROM jsonb_to_recordset($1::jsonb) AS s
          ("osmRef" text, name text, "nameNe" text, landmark text, latitude float8, longitude float8)
     ON CONFLICT (osm_ref) DO NOTHING
     RETURNING osm_ref AS "osmRef"`,
    [JSON.stringify(data.stops)],
  );
  const newStops = new Set(stops.rows.map((row) => row.osmRef));
  await client.query(
    `INSERT INTO stop_aliases (stop_id, alias, language)
     SELECT s.id, a.alias, a.language
     FROM jsonb_to_recordset($1::jsonb) AS a ("osmRef" text, alias text, language text)
     JOIN stops s ON s.osm_ref = a."osmRef"
     ON CONFLICT (stop_id, normalized_alias) DO NOTHING`,
    [
      JSON.stringify(
        data.stops
          .filter((stop) => newStops.has(stop.osmRef))
          .flatMap((stop) => stop.aliases.map((alias) => ({ osmRef: stop.osmRef, ...alias }))),
      ),
    ],
  );

  const added: OsmRoute[] = [];
  for (const route of data.routes) {
    if (route.osmRef.endsWith("#reverse")) {
      // No guess is needed once an admin has linked the real return trip.
      const { rowCount } = await client.query(
        "SELECT 1 FROM routes WHERE osm_ref = $1 AND reverse_route_id IS NOT NULL",
        [route.reverseOsmRef],
      );
      if (rowCount) continue;
    }
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO routes (osm_ref, route_name, direction_label, vehicle_type_id, verification_status)
       VALUES ($1, $2, $3, (SELECT id FROM vehicle_types WHERE code = $4), 'unverified')
       ON CONFLICT (osm_ref) DO NOTHING
       RETURNING id`,
      [route.osmRef, route.routeName, route.directionLabel, route.vehicleType],
    );
    if (!rows[0]) continue;
    const { rowCount } = await client.query(
      `INSERT INTO route_stops (route_id, stop_id, stop_order)
       SELECT $1, s.id, given.position
       FROM unnest($2::text[]) WITH ORDINALITY AS given (osm_ref, position)
       JOIN stops s ON s.osm_ref = given.osm_ref`,
      [rows[0].id, route.stops],
    );
    if (rowCount !== route.stops.length) throw new Error(`${route.osmRef} uses a stop that is not in stops.json`);
    added.push(route);
  }
  // Link the two directions, but leave links alone that an admin has set.
  for (const route of added) {
    await client.query(
      `UPDATE routes r SET reverse_route_id = back.id
       FROM routes back
       WHERE r.osm_ref IN ($1, $2) AND back.osm_ref IN ($1, $2) AND r.id <> back.id
         AND NOT EXISTS (
           SELECT 1 FROM routes linked
           WHERE (linked.id IN (r.id, back.id) AND linked.reverse_route_id IS NOT NULL)
              OR linked.reverse_route_id IN (r.id, back.id))`,
      [route.osmRef, route.reverseOsmRef],
    );
  }
  return { stops: newStops.size, routes: added.length };
}

// Run directly from the command line.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  inTransaction(importOsm)
    .then(({ stops, routes }) => console.log(`  added ${stops} stops and ${routes} routes from OpenStreetMap`))
    .catch((error) => {
      console.error(`[import] ${(error as Error).message}`);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
