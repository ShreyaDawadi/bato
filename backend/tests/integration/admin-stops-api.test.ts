/** HTTP tests for adding and changing stops. Test stops are called "Zztest …" and are removed. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";

const app = createApp();
const ORIGIN = "http://localhost:3000";
const PATH = "/api/v1/admin/stops";
let admin: string;
let user: string;

async function removeTestData() {
  await pool.query("DELETE FROM routes WHERE route_name LIKE 'Zztest%'");
  await pool.query("DELETE FROM stops WHERE name ILIKE 'zztest%'");
}
async function removeAccounts() {
  // Changes of deleted admins would stay in the record without a name to find them by.
  await pool.query("DELETE FROM admin_changes WHERE admin_id IN (SELECT id FROM users WHERE email LIKE '%@adminstops.test')");
  await pool.query("DELETE FROM users WHERE email LIKE '%@adminstops.test'");
}

async function signUp(name: string): Promise<string> {
  const res = await request(app).post("/api/v1/auth/register").set("Origin", ORIGIN).send({
    email: `${name}@adminstops.test`, password: "correct horse battery", displayName: name,
  });
  return res.get("Set-Cookie")![0]!.split(";")[0]!;
}

const input = (changes: object = {}) => ({
  name: "Zztest Chowk", nameNe: "परीक्षण चोक", area: "Area", municipality: "City", landmark: "Temple",
  location: { latitude: 27.7012345, longitude: 85.3154321 }, aliases: [{ alias: "Zztest Chok", language: "ne-Latn" }],
  isActive: true, verificationStatus: "unverified", ...changes,
});
const add = (body: object, as = admin) => request(app).post(PATH).set("Origin", ORIGIN).set("Cookie", as).send(body);
const change = (id: string, body: object, as = admin) =>
  request(app).put(`${PATH}/${id}`).set("Origin", ORIGIN).set("Cookie", as).send(body);
const get = (path = "", query = {}, as = admin) => request(app).get(PATH + path).set("Cookie", as).query(query);
const publicNames = async (q: string) =>
  (await request(app).get("/api/v1/stops").query({ q })).body.stops.map((s: { name: string }) => s.name);
const answer = (res: request.Response) => [res.status, res.body.error?.code];

beforeAll(async () => {
  await runMigrations(() => {});
  await removeAccounts();
  admin = await signUp("boss");
  user = await signUp("ram");
  await pool.query("UPDATE users SET role = 'admin' WHERE email = 'boss@adminstops.test'");
});
beforeEach(removeTestData);
afterAll(async () => {
  await removeTestData();
  await removeAccounts();
  await pool.end();
});

it("refuses guests, normal users and other websites", async () => {
  const { stop } = (await add(input())).body;
  const edit = input({ name: "Zztest Hacked", updatedAt: stop.updatedAt });
  for (const [cookie, code] of [["", "LOGIN_REQUIRED"], [user, "ADMIN_ONLY"]] as const) {
    const all = [await get("", {}, cookie), await get(`/${stop.id}`, {}, cookie),
      await add(input({ name: "Zztest New" }), cookie), await change(stop.id, edit, cookie)];
    expect(all.map((res) => res.body.error.code)).toEqual([code, code, code, code]);
  }
  const foreign = await request(app).put(`${PATH}/${stop.id}`)
    .set("Origin", "https://evil.example").set("Cookie", admin).send(edit);
  expect(answer(foreign)).toEqual([403, "CSRF_REJECTED"]);
  expect((await get("", { q: "zztest" })).body).toMatchObject({ total: 1, stops: [stop] });
});

describe("adding a stop", () => {
  it("saves every detail, and the public search finds it by each name", async () => {
    const res = await add(input());
    expect(res.status).toBe(201);
    expect(res.body.stop).toEqual({
      ...input(), id: expect.any(String), lastVerifiedAt: null, updatedAt: expect.any(String), routeCount: 0,
    });
    expect((await get(`/${res.body.stop.id}`)).body.stop).toEqual(res.body.stop);
    for (const q of ["zztest chowk", "परीक्षण", "zztest chok"]) expect(await publicNames(q)).toEqual(["Zztest Chowk"]);
  });

  it("tidies spaces, turns empty text into null and keeps a repeated alias once", async () => {
    const { stop } = (await add(input({
      name: "  Zztest \n Chowk ", nameNe: "", area: "  ", municipality: null, landmark: null, location: null,
      aliases: [{ alias: " Zztest  Chok ", language: "en" }, { alias: "ZZTEST CHOK", language: "en" }],
    }))).body;
    expect(stop).toMatchObject({
      name: "Zztest Chowk", nameNe: null, area: null, location: null,
      aliases: [{ alias: "Zztest Chok", language: "en" }],
    });
  });

  it("asks before using a name twice, also for hidden stops", async () => {
    await add(input({ isActive: false }));
    expect(answer(await add(input({ name: "zztest chowk" })))).toEqual([409, "STOP_NAME_EXISTS"]);
    expect((await add(input({ name: "zztest chowk", allowSameName: true }))).status).toBe(201);
  });

  it("rejects invalid input and saves nothing", async () => {
    const place = (latitude: unknown, longitude: unknown) => ({ location: { latitude, longitude } });
    const { area: _area, ...withoutArea } = input();
    const bad = [
      {}, withoutArea, input({ name: "x" }), input({ name: "Zztest " + "x".repeat(120) }), input({ name: "Zztest\0" }),
      input({ name: "😀" }), input(place(85.3, 27.7)), input(place("27.7", 85.3)), input(place(28, 85.3)),
      input({ aliases: [{ alias: " ", language: "en" }] }), input({ aliases: [{ alias: "Zz", language: "fr" }] }),
      input({ aliases: Array(21).fill({ alias: "Zz", language: "en" }) }),
      input({ verificationStatus: "demo" }), input({ lastVerifiedAt: "2020-01-01T00:00:00Z" }),
    ];
    for (const body of bad) expect(answer(await add(body)), JSON.stringify(body)).toEqual([400, "VALIDATION_ERROR"]);
    expect((await get("", { q: "zztest" })).body.total).toBe(0);
  });
});

describe("changing a stop", () => {
  it("replaces the details and the other names", async () => {
    const { stop } = (await add(input())).body;
    const next = input({ name: "Zztest Bazar", nameNe: null, location: null, aliases: [] });
    const res = await change(stop.id, { ...next, updatedAt: stop.updatedAt });
    expect(res.status).toBe(200);
    expect(res.body.stop).toMatchObject({ id: stop.id, ...next });
    expect(await publicNames("zztest chok")).toEqual([]);
    expect(await publicNames("zztest bazar")).toEqual(["Zztest Bazar"]);
  });

  it("sets, keeps and clears the date of the check", async () => {
    let { stop } = (await add(input())).body;
    const save = async (changes: object) =>
      ({ stop } = (await change(stop.id, input({ ...changes, updatedAt: stop.updatedAt }))).body);
    await save({ verificationStatus: "verified" });
    expect(Math.abs(Date.now() - Date.parse(stop.lastVerifiedAt))).toBeLessThan(60_000);
    await pool.query("UPDATE stops SET last_verified_at = '2025-01-01T00:00:00Z' WHERE id = $1", [stop.id]);
    ({ stop } = (await get(`/${stop.id}`)).body);
    await save({ verificationStatus: "verified", landmark: "Bank" });
    expect(stop.lastVerifiedAt).toBe("2025-01-01T00:00:00.000Z");
    await save({ verificationStatus: "community" });
    expect(stop.lastVerifiedAt).toBeNull();
  });

  it("lets only one of two edits of the same version win", async () => {
    const { stop } = (await add(input())).body;
    const results = await Promise.all(["Bank", "School"].map((landmark) =>
      change(stop.id, input({ landmark, updatedAt: stop.updatedAt }))));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe("STOP_CHANGED");
    const winner = results.find((r) => r.status === 200)!.body.stop;
    expect((await get(`/${stop.id}`)).body.stop).toEqual(winner);
  });

  it("asks about a used name only when the name changes", async () => {
    await add(input({ name: "Zztest Other" }));
    const { stop } = (await add(input({ allowSameName: true }))).body;
    const taken = input({ name: "zztest OTHER", updatedAt: stop.updatedAt });
    expect(answer(await change(stop.id, taken))).toEqual([409, "STOP_NAME_EXISTS"]);
    const saved = await change(stop.id, { ...taken, allowSameName: true });
    expect(saved.status).toBe(200);
    const again = await change(stop.id, { ...taken, area: "New", updatedAt: saved.body.stop.updatedAt });
    expect(again.status).toBe(200);
  });

  it("hides a stop from the public, counts its routes and can show it again", async () => {
    let { stop } = (await add(input())).body;
    await pool.query(
      `WITH r AS (
         INSERT INTO routes (route_name, vehicle_type_id, direction_label, is_active)
         SELECT name, (SELECT min(id) FROM vehicle_types), 'A to B', active
         FROM (VALUES ('Zztest Line', true), ('Zztest Old Line', false)) AS v (name, active) RETURNING id)
       INSERT INTO route_stops (route_id, stop_id, stop_order) SELECT id, $1, n FROM r, generate_series(1, 2) n`,
      [stop.id],
    );
    ({ stop } = (await change(stop.id, input({ isActive: false, updatedAt: stop.updatedAt }))).body);
    expect(stop).toMatchObject({ isActive: false, routeCount: 1 });
    expect(await publicNames("zztest")).toEqual([]);
    expect((await get(`/${stop.id}`)).status).toBe(200);
    await change(stop.id, input({ updatedAt: stop.updatedAt }));
    expect(await publicNames("zztest")).toEqual(["Zztest Chowk"]);
  });

  it("refuses demo stops, unknown stops and a missing version", async () => {
    const { rows } = await pool.query(
      "INSERT INTO stops (name, verification_status) VALUES ('Zztest Demo', 'demo') RETURNING id, updated_at",
    );
    const edit = input({ updatedAt: rows[0].updated_at });
    expect(answer(await change(rows[0].id, edit))).toEqual([409, "DEMO_STOP"]);
    expect(answer(await change("999999999", edit))).toEqual([404, "STOP_NOT_FOUND"]);
    expect(answer(await change(rows[0].id, input()))).toEqual([400, "VALIDATION_ERROR"]);
    expect(answer(await get("/999999999"))).toEqual([404, "STOP_NOT_FOUND"]);
  });
});

it("lists stops by name, with search, filters and pages", async () => {
  await add(input({ name: "Zztest b" }));
  await add(input({ name: "Zztest A", verificationStatus: "verified", aliases: [] }));
  await add(input({ name: "Zztest C%", isActive: false, aliases: [] }));
  const names = async (query: object) =>
    (await get("", query)).body.stops.map((s: { name: string }) => s.name.replace("Zztest ", "")).join();
  expect(await names({ q: "zztest" })).toBe("A,b,C%");
  expect(await names({ q: "ZZTEST  chok" })).toBe("b");
  expect(await names({ q: "%" })).toBe("C%");
  expect(await names({ q: "zztest", status: "verified" })).toBe("A");
  expect(await names({ q: "zztest", active: "false" })).toBe("C%");
  expect(await names({ q: "zztest", active: "true" })).toBe("A,b");
  expect((await get("", { q: "zztest", limit: 1, offset: 1 })).body).toMatchObject({
    total: 3, limit: 1, offset: 1, stops: [{ name: "Zztest b" }],
  });
  expect((await get()).headers["cache-control"]).toBe("no-store");
});
