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

  it("links the two directions of every route to each other", async () => {
    await importOsm(client);
    const { rows } = await client.query(
      `SELECT count(*)::int AS linked FROM routes a
       JOIN routes b ON b.id = a.reverse_route_id AND b.reverse_route_id = a.id
       WHERE a.osm_ref IS NOT NULL`,
    );
    expect(rows).toEqual([{ linked: (await readOsmFiles()).routes.length }]);
  });

  it("has guessed return trips that are the mapped route backwards", async () => {
    const { routes } = await readOsmFiles();
    const guessed = routes.filter(({ osmRef }) => osmRef.endsWith("#reverse"));
    expect(guessed).toHaveLength(4);
    for (const route of guessed) {
      const mapped = routes.find(({ osmRef }) => osmRef === route.reverseOsmRef)!;
      expect(`${mapped.osmRef}#reverse`).toBe(route.osmRef);
      expect(route.stops).toEqual([...mapped.stops].reverse());
    }
  });

  it("adds and links a guessed return trip later, unless an admin linked the real one", async () => {
    await importOsm(client);
    await client.query("DELETE FROM routes WHERE osm_ref LIKE '%#reverse'");
    const { rows } = await client.query<{ mapped: string }>(
      "SELECT id AS mapped FROM routes WHERE reverse_route_id IS NULL AND osm_ref IS NOT NULL ORDER BY id LIMIT 1",
    );
    const real = await client.query<{ id: string }>(
      `INSERT INTO routes (route_name, direction_label, vehicle_type_id, reverse_route_id)
       SELECT 'Real', 'Back', id, $1 FROM vehicle_types WHERE code = 'bus' RETURNING id`,
      [rows[0]!.mapped],
    );
    await client.query("UPDATE routes SET reverse_route_id = $2 WHERE id = $1", [rows[0]!.mapped, real.rows[0]!.id]);
    expect(await importOsm(client)).toEqual({ stops: 0, routes: 3 });
    const after = await client.query(
      "SELECT count(*)::int AS unlinked FROM routes WHERE osm_ref IS NOT NULL AND reverse_route_id IS NULL",
    );
    expect(after.rows).toEqual([{ unlinked: 0 }]);
    const kept = await client.query("SELECT reverse_route_id AS back FROM routes WHERE id = $1", [rows[0]!.mapped]);
    expect(kept.rows).toEqual([{ back: real.rows[0]!.id }]);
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
