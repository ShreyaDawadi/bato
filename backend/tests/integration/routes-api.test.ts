/**
 * HTTP tests for the route list and route details.
 * Demo data is saved in the test database here and removed at the end.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";
import { runSeeds } from "../../src/db/seed.js";

const app = createApp();
let ids: Record<string, string>;

beforeAll(async () => {
  await runMigrations(() => {});
});
beforeEach(async () => {
  const client = await pool.connect();
  try {
    await runSeeds(client); // replaces earlier demo rows, so every test starts clean
  } finally {
    client.release();
  }
  const { rows } = await pool.query("SELECT id, route_code || ' ' || direction_label AS key FROM routes");
  ids = Object.fromEntries(rows.map((r) => [r.key, r.id]));
});
afterAll(async () => {
  await pool.query("DELETE FROM routes WHERE verification_status = 'demo'");
  await pool.query("DELETE FROM stops WHERE verification_status = 'demo'");
  await pool.end();
});

const list = (query: Record<string, unknown> = {}) => request(app).get("/api/v1/routes").query(query);
const details = (id: string | undefined) => request(app).get(`/api/v1/routes/${id}`);
const labels = (body: { routes: { routeCode: string; directionLabel: string }[] }) =>
  body.routes.map((r) => `${r.routeCode} ${r.directionLabel}`);

describe("GET /api/v1/routes", () => {
  it("lists active routes by name, each direction separately", async () => {
    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 4, limit: 20, offset: 0 });
    expect(labels(res.body)).toEqual([
      "DEMO-3 Loop from A", "DEMO-1 A to E", "DEMO-1 E to A", "DEMO-2 F to G",
    ]);
  });

  it("includes the vehicle, the end stops and the number of stops", async () => {
    const res = await list({ q: "demo-2" });
    expect(res.body.routes).toEqual([{
      id: ids["DEMO-2 F to G"], routeName: "Demo Line 2", routeCode: "DEMO-2",
      directionLabel: "F to G", verificationStatus: "demo",
      vehicleType: { code: "microbus", nameEn: "Microbus", nameNe: "माइक्रोबस" },
      totalStops: 3, firstStop: "Demo Stop F", lastStop: "Demo Stop G",
      firstStopNe: "डेमो स्टप F", lastStopNe: "डेमो स्टप G",
    }]);
  });

  it("filters by name and by vehicle type", async () => {
    expect((await list({ q: " CIRCULAR " })).body.total).toBe(1);
    expect(labels((await list({ vehicleType: "bus" })).body)).toEqual(["DEMO-1 A to E", "DEMO-1 E to A"]);
    expect((await list({ q: "circular", vehicleType: "bus" })).body).toMatchObject({ total: 0, routes: [] });
    expect((await list({ q: "%" })).body.total).toBe(0);
  });

  it("pages through results and keeps the total", async () => {
    const second = await list({ limit: 2, offset: 2 });
    expect(second.body.total).toBe(4);
    expect(labels(second.body)).toEqual(["DEMO-1 E to A", "DEMO-2 F to G"]);
    expect((await list({ offset: 50 })).body).toMatchObject({ total: 4, routes: [] });
  });

  it("still lists a route that has no stops yet", async () => {
    await pool.query("DELETE FROM route_stops WHERE route_id = $1", [ids["DEMO-2 F to G"]]);
    const res = await list({ q: "demo-2" });
    expect(res.body.routes[0]).toMatchObject({ totalStops: 0, firstStop: null, lastStop: null, firstStopNe: null, lastStopNe: null });
  });

  it.each([
    [{ q: "" }], [{ vehicleType: "Bus!" }], [{ limit: 0 }], [{ limit: 51 }], [{ offset: -1 }],
  ])("rejects invalid input %j", async (query) => {
    const res = await list(query);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("GET /api/v1/routes/:id", () => {
  it("returns the stops in travel order and the return route", async () => {
    const res = await details(ids["DEMO-1 E to A"]);
    expect(res.status).toBe(200);
    expect(res.body.route).toMatchObject({
      id: ids["DEMO-1 E to A"],
      reverseRouteId: ids["DEMO-1 A to E"],
      lastVerifiedAt: null,
      verificationStatus: "demo",
    });
    expect(res.body.route.stops.map((s: { name: string }) => s.name.slice(-1)).join("")).toBe("EDCBA");
    expect(res.body.route.stops[0]).toMatchObject({ nameNe: "डेमो स्टप E", area: "Demo Area", location: { latitude: 27.7, longitude: 85.34 } });
  });

  it("says when the position of a stop is not known", async () => {
    await pool.query("UPDATE stops SET location = NULL WHERE name = 'Demo Stop B'");
    const { route } = (await details(ids["DEMO-1 A to E"])).body;
    expect(route.stops.map((s: { location: unknown }) => s.location === null)).toEqual([false, true, false, false, false]);
  });

  it("shows a stop twice on a circular route", async () => {
    const res = await details(ids["DEMO-3 Loop from A"]);
    expect(res.body.route.stops.map((s: { name: string }) => s.name.slice(-1)).join("")).toBe("AFGA");
    expect(res.body.route.reverseRouteId).toBeNull();
  });

  it("leaves out inactive stops and an inactive return route", async () => {
    await pool.query("UPDATE stops SET is_active = false WHERE name = 'Demo Stop C'");
    await pool.query("UPDATE routes SET is_active = false WHERE id = $1", [ids["DEMO-1 E to A"]]);
    const { route } = (await details(ids["DEMO-1 A to E"])).body;
    expect(route.stops.map((s: { name: string }) => s.name.slice(-1)).join("")).toBe("ABDE");
    expect(route.reverseRouteId).toBeNull();
  });

  it("returns 404 for an unknown or inactive route", async () => {
    for (const id of ["999999999999999999", ids["DEMO-4 A to G"]]) {
      const res = await details(id);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
    }
  });

  it("rejects something that is not an id", async () => {
    const res = await details("abc");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
