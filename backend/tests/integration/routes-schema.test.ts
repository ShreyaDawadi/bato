/**
 * Database rule tests for stop_aliases, routes and route_stops (migration 0003)
 * and for the demonstration data.
 *
 * Every test loads the demo network inside a transaction that is rolled back.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PoolClient } from "pg";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";
import { runSeeds } from "../../src/db/seed.js";

let client: PoolClient;

beforeAll(async () => {
  await runMigrations(() => {});
});
beforeEach(async () => {
  client = await pool.connect();
  await client.query("BEGIN");
  await runSeeds(client);
});
afterEach(async () => {
  await client.query("ROLLBACK");
  client.release();
});
afterAll(async () => {
  await pool.end();
});

async function stopId(letter: string): Promise<string> {
  const { rows } = await client.query("SELECT id FROM stops WHERE name = $1", [`Demo Stop ${letter}`]);
  return rows[0].id;
}
async function routeId(code: string, direction: string): Promise<string> {
  const { rows } = await client.query(
    "SELECT id FROM routes WHERE route_code = $1 AND direction_label = $2",
    [code, direction],
  );
  return rows[0].id;
}
const insertAlias = "INSERT INTO stop_aliases (stop_id, alias, language) VALUES ($1, $2, $3)";
const insertRouteStop = "INSERT INTO route_stops (route_id, stop_id, stop_order) VALUES ($1, $2, $3)";

describe("stop_aliases", () => {
  it("normalizes case and spaces automatically", async () => {
    const { rows } = await client.query(`${insertAlias} RETURNING normalized_alias`, [
      await stopId("B"), "  Demo   BETA ", "en",
    ]);
    expect(rows[0].normalized_alias).toBe("demo beta");
  });

  it("rejects the same alias twice for one stop", async () => {
    await expect(client.query(insertAlias, [await stopId("A"), "DEMO  alpha", "en"]))
      .rejects.toThrow(/stop_aliases_unique_per_stop/);
  });

  it("allows two stops to share an alias", async () => {
    await client.query(insertAlias, [await stopId("B"), "Demo Alpha", "en"]);
  });

  it("rejects an unknown language", async () => {
    await expect(client.query(insertAlias, [await stopId("B"), "Demo Beta", "xx"]))
      .rejects.toThrow(/language_check/);
  });

  it("removes aliases together with their stop", async () => {
    const id = await stopId("H");
    await client.query(insertAlias, [id, "Demo Eta", "en"]);
    await client.query("DELETE FROM stops WHERE id = $1", [id]);
    const { rows } = await client.query("SELECT 1 FROM stop_aliases WHERE stop_id = $1", [id]);
    expect(rows).toHaveLength(0);
  });
});

describe("routes", () => {
  it("rejects a vehicle type that does not exist", async () => {
    await expect(client.query(
      "INSERT INTO routes (route_name, vehicle_type_id, direction_label) VALUES ('Demo X', 999, 'A to B')",
    )).rejects.toThrow(/foreign key/);
  });

  it("rejects a route that is its own reverse", async () => {
    await expect(client.query("UPDATE routes SET reverse_route_id = id WHERE route_code = 'DEMO-2'"))
      .rejects.toThrow(/routes_not_own_reverse/);
  });

  it("rejects a 'verified' route without a verification date", async () => {
    await expect(client.query("UPDATE routes SET verification_status = 'verified' WHERE route_code = 'DEMO-2'"))
      .rejects.toThrow(/routes_verified_has_date/);
  });

  it("keeps the return route when one direction is deleted", async () => {
    const back = await routeId("DEMO-1", "E to A");
    await client.query("DELETE FROM routes WHERE id = $1", [await routeId("DEMO-1", "A to E")]);
    const { rows } = await client.query("SELECT reverse_route_id FROM routes WHERE id = $1", [back]);
    expect(rows).toEqual([{ reverse_route_id: null }]);
  });
});

describe("route_stops", () => {
  it("rejects two stops at the same position", async () => {
    await expect(client.query(insertRouteStop, [await routeId("DEMO-2", "F to G"), await stopId("A"), 1]))
      .rejects.toThrow(/route_stops_unique_order/);
  });

  it("rejects position zero", async () => {
    await expect(client.query(insertRouteStop, [await routeId("DEMO-2", "F to G"), await stopId("A"), 0]))
      .rejects.toThrow(/stop_order_check/);
  });

  it("allows gaps in the order", async () => {
    await client.query(insertRouteStop, [await routeId("DEMO-2", "F to G"), await stopId("H"), 9]);
  });

  it("refuses to delete a stop that a route still uses", async () => {
    await expect(client.query("DELETE FROM stops WHERE id = $1", [await stopId("C")]))
      .rejects.toThrow(/foreign key/);
  });

  it("removes the stop list together with its route", async () => {
    const id = await routeId("DEMO-2", "F to G");
    await client.query("DELETE FROM routes WHERE id = $1", [id]);
    const { rows } = await client.query("SELECT 1 FROM route_stops WHERE route_id = $1", [id]);
    expect(rows).toHaveLength(0);
  });
});

describe("demo network", () => {
  async function stopsOf(code: string, direction: string): Promise<string> {
    const { rows } = await client.query(
      `SELECT right(s.name, 1) AS letter FROM route_stops rs JOIN stops s ON s.id = rs.stop_id
       WHERE rs.route_id = $1 ORDER BY rs.stop_order`,
      [await routeId(code, direction)],
    );
    return rows.map((r) => r.letter).join("");
  }

  it("stores each direction in its own order, including the loop", async () => {
    expect(await stopsOf("DEMO-1", "A to E")).toBe("ABCDE");
    expect(await stopsOf("DEMO-1", "E to A")).toBe("EDCBA");
    expect(await stopsOf("DEMO-2", "F to G")).toBe("FCG");
    expect(await stopsOf("DEMO-3", "Loop from A")).toBe("AFGA");
  });

  it("links both directions of Demo Line 1 to each other", async () => {
    const { rows } = await client.query(
      `SELECT 1 FROM routes a JOIN routes b ON a.reverse_route_id = b.id AND b.reverse_route_id = a.id`,
    );
    expect(rows).toHaveLength(2);
  });

  it("can be loaded again without duplicates or touching other data", async () => {
    await client.query("INSERT INTO stops (name) VALUES ('Kept Stop')");
    await runSeeds(client);
    const { rows } = await client.query(
      `SELECT (SELECT count(*)::int FROM stops WHERE verification_status = 'demo') AS stops,
              (SELECT count(*)::int FROM routes WHERE verification_status = 'demo') AS routes,
              (SELECT count(*)::int FROM stops WHERE name = 'Kept Stop') AS kept`,
    );
    expect(rows[0]).toEqual({ stops: 8, routes: 5, kept: 1 });
  });
});
