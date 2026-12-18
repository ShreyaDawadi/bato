/**
 * The OpenStreetMap import, with the real files.
 * Everything happens in a transaction that is rolled back.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PoolClient } from "pg";
import { pool } from "../../src/config/database.js";
import { importOsm, readOsmFiles } from "../../src/db/importOsm.js";
import { runMigrations } from "../../src/db/migrate.js";

let client: PoolClient;
beforeAll(async () => {
  await runMigrations(() => {});
});
beforeEach(async () => {
  client = await pool.connect();
  await client.query("BEGIN");
});
afterEach(async () => {
  await client.query("ROLLBACK");
  client.release();
});
afterAll(() => pool.end());

describe("importOsm", () => {
  it("adds every stop and route as unverified, with the stops in travel order", async () => {
    const files = await readOsmFiles();
    expect(await importOsm(client)).toEqual({ stops: files.stops.length, routes: files.routes.length });
    for (const table of ["stops", "routes"]) {
      const { rows } = await client.query(
        `SELECT DISTINCT verification_status AS status FROM ${table} WHERE osm_ref IS NOT NULL`,
      );
      expect(rows).toEqual([{ status: "unverified" }]);
    }
    const { rows } = await client.query(
      `SELECT r.osm_ref AS "osmRef", array_agg(s.osm_ref ORDER BY rs.stop_order) AS stops
       FROM routes r JOIN route_stops rs ON rs.route_id = r.id JOIN stops s ON s.id = rs.stop_id
       WHERE r.osm_ref IS NOT NULL GROUP BY r.id`,
    );
    expect(Object.fromEntries(rows.map((row) => [row.osmRef, row.stops]))).toEqual(
      Object.fromEntries(files.routes.map((route) => [route.osmRef, route.stops])),
    );
  });

  it("links the two directions of a route to each other", async () => {
    await importOsm(client);
    const { rows } = await client.query(
      `SELECT a.direction_label AS there, b.direction_label AS back FROM routes a
       JOIN routes b ON b.id = a.reverse_route_id AND b.reverse_route_id = a.id
       WHERE a.osm_ref IS NOT NULL ORDER BY 1`,
    );
    expect(rows).toEqual([
      { there: "Budhanilkantha School to Ratna Park", back: "Ratna Park to Budhanilkantha School" },
      { there: "Ratna Park to Budhanilkantha School", back: "Budhanilkantha School to Ratna Park" },
    ]);
  });

  it("adds nothing the second time and keeps an admin's changes", async () => {
    await importOsm(client);
    const [stop] = (await readOsmFiles()).stops.filter(({ aliases }) => aliases.length > 0);
    await client.query("UPDATE stops SET name = 'Corrected', is_active = false WHERE osm_ref = $1", [stop!.osmRef]);
    await client.query("DELETE FROM stop_aliases WHERE stop_id = (SELECT id FROM stops WHERE osm_ref = $1)", [
      stop!.osmRef,
    ]);
    await client.query("UPDATE routes SET reverse_route_id = NULL");
    expect(await importOsm(client)).toEqual({ stops: 0, routes: 0 });
    const { rows } = await client.query(
      `SELECT name, is_active AS "isActive",
              (SELECT count(*)::int FROM stop_aliases WHERE stop_id = stops.id) AS aliases,
              (SELECT count(reverse_route_id)::int FROM routes) AS links
       FROM stops WHERE osm_ref = $1`,
      [stop!.osmRef],
    );
    expect(rows).toEqual([{ name: "Corrected", isActive: false, aliases: 0, links: 0 }]);
  });

  it("tells apart stops that share a name", async () => {
    const names = (await readOsmFiles()).stops.map((stop) => `${stop.name.toLowerCase()} | ${stop.landmark}`);
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });
});
