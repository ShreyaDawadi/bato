/** HTTP tests for adding and changing routes. Test data is called "Zzroute …" and is removed. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";

const app = createApp();
const ORIGIN = "http://localhost:3000";
const PATH = "/api/v1/admin/routes";
let admin: string;
let user: string;
/** Stop ids by letter. X is hidden, D is a demo stop. */
let stop: Record<string, string>;

const removeRoutes = () => pool.query("DELETE FROM routes WHERE route_name ILIKE 'zzroute%'");
async function removeAccounts() {
  // Changes of deleted admins would stay in the record without a name to find them by.
  await pool.query("DELETE FROM admin_changes WHERE admin_id IN (SELECT id FROM users WHERE email LIKE '%@adminroutes.test')");
  await pool.query("DELETE FROM users WHERE email LIKE '%@adminroutes.test'");
}
const removeStops = () => pool.query("DELETE FROM stops WHERE name LIKE 'Zzroute %'");

async function signUp(name: string): Promise<string> {
  const res = await request(app).post("/api/v1/auth/register").set("Origin", ORIGIN).send({
    email: `${name}@adminroutes.test`, password: "correct horse battery", displayName: name,
  });
  return res.get("Set-Cookie")![0]!.split(";")[0]!;
}
const ids = (letters: string) => [...letters].map((letter) => stop[letter]!);
const input = (letters = "ABC", changes: object = {}) => ({
  routeName: "Zzroute Line", routeCode: "ZZ-1", vehicleType: "bus", directionLabel: "A to C", reverseRouteId: null,
  stopIds: ids(letters), isActive: true, verificationStatus: "unverified", ...changes,
});
const add = (body: object, as = admin) => request(app).post(PATH).set("Origin", ORIGIN).set("Cookie", as).send(body);
const change = (id: string, body: object, as = admin) =>
  request(app).put(`${PATH}/${id}`).set("Origin", ORIGIN).set("Cookie", as).send(body);
const get = (path = "", query = {}, as = admin) => request(app).get(PATH + path).set("Cookie", as).query(query);
const load = async (id: string) => (await get(`/${id}`)).body.route;
const answer = (res: request.Response) => [res.status, res.body.error?.code];
const letters = (route: { stops: { name: string }[] }) => route.stops.map((s) => s.name.at(-1)).join("");
const journeys = async (from: string, to: string) =>
  (await request(app).get("/api/v1/journeys").query({ from: stop[from], to: stop[to] })).body.journeys.length;

beforeAll(async () => {
  await runMigrations(() => {});
  await removeRoutes();
  await removeStops();
  await removeAccounts();
  admin = await signUp("boss");
  user = await signUp("ram");
  await pool.query("UPDATE users SET role = 'admin' WHERE email = 'boss@adminroutes.test'");
  const { rows } = await pool.query(
    `INSERT INTO stops (name, is_active, verification_status)
     SELECT 'Zzroute ' || l, l <> 'X', CASE l WHEN 'D' THEN 'demo' ELSE 'unverified' END
     FROM unnest('{A,B,C,X,D}'::text[]) l RETURNING id, right(name, 1) AS letter`,
  );
  stop = Object.fromEntries(rows.map((row) => [row.letter, row.id]));
});
beforeEach(removeRoutes);
afterAll(async () => {
  await removeRoutes();
  await removeStops();
  await removeAccounts();
  await pool.end();
});

it("refuses guests, normal users and other websites", async () => {
  const { route } = (await add(input())).body;
  const edit = input("CBA", { updatedAt: route.updatedAt });
  for (const [cookie, code] of [["", "LOGIN_REQUIRED"], [user, "ADMIN_ONLY"]] as const) {
    const all = [await get("", {}, cookie), await get(`/${route.id}`, {}, cookie),
      await add(input("AB", { directionLabel: "New" }), cookie), await change(route.id, edit, cookie)];
    expect(all.map((res) => res.body.error.code)).toEqual([code, code, code, code]);
  }
  const foreign = await request(app).put(`${PATH}/${route.id}`)
    .set("Origin", "https://evil.example").set("Cookie", admin).send(edit);
  expect(answer(foreign)).toEqual([403, "CSRF_REJECTED"]);
  expect((await get("", { q: "zzroute" })).body).toMatchObject({ total: 1, routes: [route] });
});

describe("adding a route", () => {
  it("saves every detail in order, and journeys use it in that direction only", async () => {
    const res = await add(input("ABCA", { routeName: " Zzroute  Line " }));
    expect(res.status).toBe(201);
    const { route } = res.body;
    expect(route).toMatchObject({
      routeName: "Zzroute Line", routeCode: "ZZ-1", directionLabel: "A to C", isActive: true,
      vehicleType: { code: "bus" }, verificationStatus: "unverified", lastVerifiedAt: null, reverseRoute: null,
    });
    expect(letters(route)).toBe("ABCA");
    expect(await load(route.id)).toEqual(route);
    expect([await journeys("A", "B"), await journeys("B", "A")]).toEqual([1, 1]);
    await removeRoutes();
    await add(input("ABC"));
    expect([await journeys("A", "C"), await journeys("C", "A")]).toEqual([1, 0]);
  });

  it("links the return route on both sides", async () => {
    const out = (await add(input())).body.route;
    const back = (await add(input("CBA", { directionLabel: "C to A", reverseRouteId: out.id }))).body.route;
    expect(back.reverseRoute).toEqual({ id: out.id, routeName: "Zzroute Line", directionLabel: "A to C" });
    expect((await load(out.id)).reverseRoute.id).toBe(back.id);
    const publicRoute = await request(app).get(`/api/v1/routes/${out.id}`);
    expect(publicRoute.body.route.reverseRouteId).toBe(back.id);
  });

  it("keeps an unfinished route hidden, and accepts hidden stops", async () => {
    const { route } = (await add(input("", { isActive: false }))).body;
    expect((await request(app).get(`/api/v1/routes/${route.id}`)).status).toBe(404);
    const withHidden = (await add(input("AXB", { directionLabel: "Other" }))).body.route;
    expect(withHidden.stops.map((s: { isActive: boolean }) => s.isActive)).toEqual([true, false, true]);
  });

  it("asks before adding the same route twice", async () => {
    await add(input());
    const same = input("AB", { routeName: "ZZROUTE line", directionLabel: "a TO c" });
    expect(answer(await add(same))).toEqual([409, "ROUTE_EXISTS"]);
    expect((await add({ ...same, vehicleType: "tempo" })).status).toBe(201);
    expect((await add({ ...same, allowDuplicate: true })).status).toBe(201);
  });

  it("rejects invalid input and saves nothing", async () => {
    const { routeCode: _code, ...withoutCode } = input();
    const bad = [
      {}, withoutCode, input("ABBC"), input("A"), input(""), input("ABC", { routeName: "Z" }),
      input("ABC", { directionLabel: " " }), input("ABC", { routeCode: "x".repeat(21) }),
      input("ABC", { vehicleType: "spaceship" }), input("ABC", { vehicleType: "Bus" }),
      input("ABC", { verificationStatus: "demo" }), input("ABC", { stopIds: [1, 2] }),
      input("ABC", { stopIds: Array.from({ length: 201 }, (_, i) => stop[i % 2 ? "A" : "B"]) }),
      input("ABC", { surprise: true }),
    ];
    for (const body of bad) expect(answer(await add(body)), JSON.stringify(body)).toEqual([400, "VALIDATION_ERROR"]);
    expect(answer(await add(input("ABC", { stopIds: [stop.A, "999999999"] })))).toEqual([404, "STOP_NOT_FOUND"]);
    expect(answer(await add(input("ABD")))).toEqual([409, "DEMO_STOP"]);
    expect(answer(await add(input("ABC", { reverseRouteId: "999999999" })))).toEqual([404, "REVERSE_NOT_FOUND"]);
    expect((await get("", { q: "zzroute" })).body.total).toBe(0);
  });
});

describe("changing a route", () => {
  it("replaces the details and the stop order", async () => {
    const { route } = (await add(input())).body;
    const next = input("CAB", {
      routeName: "Zzroute New", routeCode: null, vehicleType: "microbus", directionLabel: "C to B",
      updatedAt: route.updatedAt,
    });
    const saved = (await change(route.id, next)).body.route;
    expect(saved).toMatchObject({ id: route.id, routeName: "Zzroute New", routeCode: null, vehicleType: { code: "microbus" } });
    expect(letters(saved)).toBe("CAB");
    expect([await journeys("C", "B"), await journeys("B", "C")]).toEqual([1, 0]);
  });

  it("refuses an old version, also when only the stops changed", async () => {
    const { route } = (await add(input())).body;
    expect((await change(route.id, input("AC", { updatedAt: route.updatedAt }))).status).toBe(200);
    expect(answer(await change(route.id, input("AB", { updatedAt: route.updatedAt })))).toEqual([409, "ROUTE_CHANGED"]);
    expect(letters(await load(route.id))).toBe("AC");
  });

  it("changes nothing when a later step fails", async () => {
    const { route } = (await add(input())).body;
    const bad = input("CBD", { routeName: "Zzroute Broken", updatedAt: route.updatedAt });
    expect(answer(await change(route.id, bad))).toEqual([409, "DEMO_STOP"]);
    expect(await load(route.id)).toEqual(route);
  });

  it("moves and removes the return link on both sides, and protects other pairs", async () => {
    const make = async (directionLabel: string) => (await add(input("AB", { directionLabel }))).body.route;
    const [one, two, three] = [await make("one"), await make("two"), await make("three")];
    const link = async (route: { id: string; directionLabel: string }, reverseRouteId: string | null) =>
      change(route.id, input("AB", {
        directionLabel: route.directionLabel, reverseRouteId, updatedAt: (await load(route.id)).updatedAt,
      }));
    const pairs = async () =>
      Promise.all([one, two, three].map(async ({ id }) => (await load(id)).reverseRoute?.directionLabel ?? null));
    await link(one, two.id);
    expect(await pairs()).toEqual(["two", "one", null]);
    expect(answer(await link(three, two.id))).toEqual([409, "REVERSE_TAKEN"]);
    await link(one, three.id);
    expect(await pairs()).toEqual(["three", null, "one"]);
    await link(three, null);
    expect(await pairs()).toEqual([null, null, null]);
    expect(answer(await link(one, one.id))).toEqual([400, "VALIDATION_ERROR"]);
  });

  it("does not get stuck when two admins link the same pair from both sides", async () => {
    for (let round = 0; round < 5; round++) {
      await removeRoutes();
      const one = (await add(input("AB", { directionLabel: "one" }))).body.route;
      const two = (await add(input("BA", { directionLabel: "two" }))).body.route;
      const results = await Promise.all([
        change(one.id, input("AB", { directionLabel: "one", reverseRouteId: two.id, updatedAt: one.updatedAt })),
        change(two.id, input("BA", { directionLabel: "two", reverseRouteId: one.id, updatedAt: two.updatedAt })),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect((await load(one.id)).reverseRoute.id).toBe(two.id);
      expect((await load(two.id)).reverseRoute.id).toBe(one.id);
    }
  });

  it("sets, keeps and clears the date of the check", async () => {
    let { route } = (await add(input("AB", { verificationStatus: "verified" }))).body;
    expect(Math.abs(Date.now() - Date.parse(route.lastVerifiedAt))).toBeLessThan(60_000);
    await pool.query("UPDATE routes SET last_verified_at = '2025-01-01T00:00:00Z' WHERE id = $1", [route.id]);
    const save = async (verificationStatus: string) => {
      const { updatedAt } = await load(route.id);
      ({ route } = (await change(route.id, input("ABC", { verificationStatus, updatedAt }))).body);
      return route.lastVerifiedAt;
    };
    expect(await save("verified")).toBe("2025-01-01T00:00:00.000Z");
    expect(await save("unverified")).toBeNull();
  });

  it("refuses demo and unknown routes", async () => {
    const { rows } = await pool.query(
      `INSERT INTO routes (route_name, vehicle_type_id, direction_label, verification_status)
       SELECT 'Zzroute Demo', min(id), 'A to B', 'demo' FROM vehicle_types RETURNING id, updated_at AS "updatedAt"`,
    );
    const edit = input("AB", { updatedAt: rows[0].updatedAt });
    expect(answer(await change(rows[0].id, edit))).toEqual([409, "DEMO_ROUTE"]);
    expect(answer(await add(input("AB", { reverseRouteId: rows[0].id })))).toEqual([409, "DEMO_ROUTE"]);
    expect(answer(await change("999999999", edit))).toEqual([404, "ROUTE_NOT_FOUND"]);
    expect(answer(await get("/999999999"))).toEqual([404, "ROUTE_NOT_FOUND"]);
  });
});

it("lists routes by name, with search, filters and pages", async () => {
  await add(input("AB", { routeName: "Zzroute b", routeCode: "QQ%7" }));
  await add(input("AB", { routeName: "Zzroute A", verificationStatus: "verified" }));
  await add(input("", { routeName: "Zzroute C", isActive: false }));
  const names = async (query: object) =>
    (await get("", query)).body.routes.map((r: { routeName: string }) => r.routeName.at(-1)).join();
  expect(await names({ q: "ZZROUTE" })).toBe("A,b,C");
  expect(await names({ q: "qq%" })).toBe("b");
  expect(await names({ q: "zzroute", status: "verified" })).toBe("A");
  expect(await names({ q: "zzroute", active: "false" })).toBe("C");
  expect((await get("", { q: "zzroute", limit: 1, offset: 1 })).body).toMatchObject({ total: 3, routes: [{ routeName: "Zzroute b" }] });
});
