/**
 * HTTP tests for stop autocomplete and journey search.
 *
 * The app uses its own database connections, so the demo data is really saved
 * in the test database here, and removed again at the end.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";
import { runSeeds } from "../../src/db/seed.js";

const app = createApp();
let ids: Record<string, string>;

async function removeDemoData(): Promise<void> {
  await pool.query("DELETE FROM routes WHERE verification_status = 'demo'");
  await pool.query("DELETE FROM stops WHERE verification_status = 'demo'");
}

beforeAll(async () => {
  await runMigrations(() => {});
  const client = await pool.connect();
  try {
    await runSeeds(client);
  } finally {
    client.release();
  }
  await pool.query(`
    INSERT INTO stops (name, area, is_active, verification_status) VALUES
      ('Demo Stop Closed', NULL, false, 'demo'),
      ('Twin Demo', 'North side', true, 'demo'),
      ('Twin Demo', 'South side', true, 'demo'),
      ('Odd 100%_x Demo', NULL, true, 'demo')`);
  const { rows } = await pool.query("SELECT id, name FROM stops WHERE verification_status = 'demo'");
  ids = Object.fromEntries(rows.map((r) => [r.name.replace("Demo Stop ", ""), r.id]));
});
afterAll(async () => {
  await removeDemoData();
  await pool.end();
});

const stops = (query: Record<string, unknown>) => request(app).get("/api/v1/stops").query(query);
const journeys = (query: Record<string, unknown>) => request(app).get("/api/v1/journeys").query(query);
const names = async (q: string) =>
  (await stops({ q })).body.stops.map((s: { name: string }) => s.name);

describe("GET /api/v1/stops", () => {
  it("returns a matching stop with the fields the UI needs", async () => {
    const res = await stops({ q: "demo stop a" });
    expect(res.status).toBe(200);
    expect(res.body.stops).toEqual([{
      id: ids.A, name: "Demo Stop A", nameNe: "डेमो स्टप A", area: "Demo Area",
      municipality: null, landmark: null, verificationStatus: "demo", matchedAlias: null,
    }]);
  });

  it("ignores case and extra spaces", async () => {
    expect(await names("  DEMO   stop  B ")).toEqual(["Demo Stop B"]);
  });

  it("finds a stop by its Nepali name", async () => {
    expect(await names("स्टप C")).toEqual(["Demo Stop C"]);
  });

  it("finds a stop by an alias and says which one matched", async () => {
    for (const [q, alias] of [["chow", "Demo Chowk"], ["चोक", "डेमो चोक"]]) {
      const res = await stops({ q });
      expect(res.body.stops).toMatchObject([{ name: "Demo Stop C", matchedAlias: alias }]);
    }
  });

  it("lists a stop once even when several of its names match", async () => {
    const found = await names("demo");
    expect(found.filter((n: string) => n === "Demo Stop C")).toHaveLength(1);
  });

  it("puts names that start with the text before other matches", async () => {
    const found = await names("demo");
    expect(found[0]).toBe("Demo Stop A");
    const all = (await stops({ q: "demo", limit: 20 })).body.stops.map((s: { name: string }) => s.name);
    expect(all.slice(-3)).toEqual(["Odd 100%_x Demo", "Twin Demo", "Twin Demo"]);
  });

  it("keeps different stops that share a name apart", async () => {
    const res = await stops({ q: "twin" });
    expect(res.body.stops.map((s: { area: string }) => s.area)).toEqual(["North side", "South side"]);
  });

  it("hides inactive stops", async () => {
    expect(await names("closed")).toEqual([]);
  });

  it("treats % and _ as ordinary characters", async () => {
    expect(await names("%")).toEqual(["Odd 100%_x Demo"]);
    expect(await names("_")).toEqual(["Odd 100%_x Demo"]);
    expect(await names("\\")).toEqual([]);
  });

  it("treats SQL in the search text as text", async () => {
    expect(await names("'; DROP TABLE stops; --")).toEqual([]);
    expect(await names("demo stop a")).toEqual(["Demo Stop A"]);
  });

  it("respects the limit", async () => {
    expect((await stops({ q: "demo", limit: 2 })).body.stops).toHaveLength(2);
  });

  it.each([
    [{}], [{ q: "   " }], [{ q: "x".repeat(101) }], [{ q: "a\0b" }], [{ q: ["a", "b"] }],
    [{ q: "a", limit: 0 }], [{ q: "a", limit: 21 }], [{ q: "a", limit: "many" }],
  ])("rejects invalid input %j", async (query) => {
    const res = await stops(query);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("GET /api/v1/journeys", () => {
  it("returns both stops and the journeys between them", async () => {
    const res = await journeys({ from: ids.B, to: ids.G });
    expect(res.status).toBe(200);
    expect(res.body.from).toMatchObject({ id: ids.B, name: "Demo Stop B", location: { latitude: 27.7, longitude: 85.31 } });
    expect(res.body.to).toMatchObject({ id: ids.G, name: "Demo Stop G" });
    expect(res.body.journeys[0]).toMatchObject({
      transfers: 1,
      stopCount: 2,
      legs: [{ routeCode: "DEMO-1" }, { routeCode: "DEMO-2" }],
    });
  });

  it("returns an empty list when there is no journey", async () => {
    const res = await journeys({ from: ids.A, to: ids.H });
    expect(res.status).toBe(200);
    expect(res.body.journeys).toEqual([]);
  });

  it("respects the limit", async () => {
    expect((await journeys({ from: ids.A, to: ids.G })).body.journeys).toHaveLength(2);
    expect((await journeys({ from: ids.A, to: ids.G, limit: 1 })).body.journeys).toHaveLength(1);
  });

  it("returns 404 for an unknown or inactive stop and says which one", async () => {
    const unknown = await journeys({ from: "999999999999999999", to: ids.A });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error).toMatchObject({ code: "STOP_NOT_FOUND", details: { field: "from" } });
    const closed = await journeys({ from: ids.A, to: ids.Closed });
    expect(closed.status).toBe(404);
    expect(closed.body.error.details).toEqual({ field: "to" });
  });

  it("rejects a trip from a stop to itself", async () => {
    const res = await journeys({ from: ids.A, to: ids.A });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("SAME_STOP");
  });

  it.each([
    [{}], [{ from: "1" }], [{ from: "abc", to: "2" }], [{ from: "-1", to: "2" }], [{ from: "01", to: "1" }],
    [{ from: "9".repeat(30), to: "2" }], [{ from: "1", to: "2", limit: 11 }],
  ])("rejects invalid input %j", async (query) => {
    const res = await journeys(query);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("POST /api/v1/stops/nearby", () => {
  const nearby = (body: object) => request(app).post("/api/v1/stops/nearby").send(body);
  const found = async (latitude: number, longitude: number) =>
    (await nearby({ latitude, longitude })).body.stops.map((s: { name: string }) => s.name);

  it("returns the nearest stops with their distance", async () => {
    const res = await nearby({ latitude: 27.7005, longitude: 85.32 });
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body.stops[0]).toEqual({
      id: ids.C, name: "Demo Stop C", nameNe: "डेमो स्टप C", area: "Demo Area",
      municipality: null, landmark: null, verificationStatus: "demo", distanceMeters: 55,
    });
    const distances = res.body.stops.map((s: { distanceMeters: number }) => s.distanceMeters);
    expect(distances).toHaveLength(5);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it("leaves out stops without a bus, but finds others near them", async () => {
    // Between Demo Stop H, which no route serves, and E.
    const names = await found(27.715, 85.35);
    expect(names).toContain("Demo Stop E");
    expect(names).not.toContain("Demo Stop H");
  });

  it("leaves out hidden stops, and stops where every bus ends", async () => {
    // G is the last stop of line 2, but the circular line goes on from there.
    expect(await found(27.69, 85.32)).toContain("Demo Stop G");
    await pool.query("UPDATE routes SET is_active = false WHERE route_code = 'DEMO-3' AND verification_status = 'demo'");
    await pool.query("UPDATE stops SET is_active = false WHERE id = $1", [ids.C]);
    try {
      const names = await found(27.69, 85.32);
      expect(names).not.toContain("Demo Stop G");
      expect(names).not.toContain("Demo Stop C");
      expect(names).toContain("Demo Stop B");
    } finally {
      await pool.query("UPDATE routes SET is_active = true WHERE route_code = 'DEMO-3' AND verification_status = 'demo'");
      await pool.query("UPDATE stops SET is_active = true WHERE id = $1", [ids.C]);
    }
  });

  it("finds nothing far away and refuses impossible positions", async () => {
    expect(await found(28.2096, 83.9856)).toEqual([]);
    for (const body of [{}, { latitude: 91, longitude: 85 }, { latitude: "27.7", longitude: 85.3 }, { latitude: 27.7 }]) {
      expect((await nearby(body)).status).toBe(400);
    }
  });
});
