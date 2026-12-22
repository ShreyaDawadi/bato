/** HTTP tests for favorite places. Test data is called "Zzplace …" and is removed. */
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";

const app = createApp();
const ORIGIN = "http://localhost:3000";
const PATH = "/api/v1/places";
const removeStops = () => pool.query("DELETE FROM stops WHERE name LIKE 'Zzplace%'");
const removeAccounts = () => pool.query("DELETE FROM users WHERE email LIKE '%@place.test'");
let ram: string;
let sita: string;
let [a, b, c] = ["", "", ""];

async function signUp(name: string): Promise<string> {
  const res = await request(app).post("/api/v1/auth/register").set("Origin", ORIGIN).send({
    email: `${name}@place.test`, password: "correct horse battery", displayName: name,
  });
  return res.get("Set-Cookie")![0]!.split(";")[0]!;
}
const put = (stop: string, body: object, as = ram, origin = ORIGIN) =>
  request(app).put(`${PATH}/${stop}`).set("Origin", origin).set("Cookie", as).send(body);
const remove = (stop: string, as = ram, origin = ORIGIN) =>
  request(app).delete(`${PATH}/${stop}`).set("Origin", origin).set("Cookie", as);
const list = async (as = ram) =>
  (await request(app).get(PATH).set("Cookie", as)).body.places.map(
    (p: { stop: { id: string }; kind: string; label: string | null }) => [p.stop.id, p.kind, p.label],
  );
const answer = (res: request.Response) => [res.status, res.body.error?.code];

beforeAll(async () => {
  await runMigrations(() => {});
  await removeAccounts();
  ram = await signUp("ram");
  sita = await signUp("sita");
});
beforeEach(async () => {
  await removeStops();
  await pool.query("DELETE FROM favorite_places WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@place.test')");
  const { rows } = await pool.query(
    "INSERT INTO stops (name, name_ne) VALUES ('Zzplace A', 'क'), ('Zzplace B', NULL), ('Zzplace C', NULL) RETURNING id",
  );
  [a, b, c] = rows.map((row) => row.id);
});
afterAll(async () => {
  await removeStops();
  await removeAccounts();
  await pool.end();
});

it("saves home, work and named places, in that order", async () => {
  const res = await put(c, { kind: "other", label: "  Grandmother's   house " });
  expect(res.status).toBe(200);
  expect(res.headers["cache-control"]).toBe("no-store");
  expect(res.body.place).toEqual({
    stop: {
      id: c, name: "Zzplace C", nameNe: null, area: null, municipality: null, landmark: null,
      verificationStatus: "unverified",
    },
    kind: "other", label: "Grandmother's house",
    isAvailable: true, createdAt: expect.any(String),
  });
  await put(b, { kind: "work" });
  await put(a, { kind: "home" });
  expect(await list()).toEqual([[a, "home", null], [b, "work", null], [c, "other", "Grandmother's house"]]);
});

it("keeps one home: a new one replaces the old, and a place can change", async () => {
  await put(a, { kind: "home" });
  await put(b, { kind: "home" });
  expect(await list()).toEqual([[b, "home", null]]);
  // The same stop again changes its kind and name, and is still one place.
  await put(b, { kind: "other", label: "School" });
  await put(b, { kind: "other", label: "College" });
  expect(await list()).toEqual([[b, "other", "College"]]);
  // Two new homes at once still leave one.
  await Promise.all([put(a, { kind: "home" }), put(c, { kind: "home" })]);
  expect((await list()).filter(([, kind]: string[]) => kind === "home")).toHaveLength(1);
});

it("keeps users apart and removes only the chosen place", async () => {
  await put(a, { kind: "home" });
  await put(b, { kind: "work" });
  await put(a, { kind: "home" }, sita);
  expect((await remove(a)).status).toBe(204);
  expect((await remove(a)).status).toBe(204);
  expect(await list()).toEqual([[b, "work", null]]);
  expect(await list(sita)).toEqual([[a, "home", null]]);
});

it("refuses guests, other websites, wrong input and wrong stops", async () => {
  expect(answer(await request(app).get(PATH))).toEqual([401, "LOGIN_REQUIRED"]);
  expect(answer(await put(a, { kind: "home" }, ""))).toEqual([401, "LOGIN_REQUIRED"]);
  expect(answer(await put(a, { kind: "home" }, ram, "https://evil.example"))).toEqual([403, "CSRF_REJECTED"]);
  expect(answer(await remove(a, ram, "https://evil.example"))).toEqual([403, "CSRF_REJECTED"]);
  for (const body of [
    {}, { kind: "school" }, { kind: "other" }, { kind: "other", label: " " }, { kind: "other", label: "x".repeat(41) },
    { kind: "home", label: "My home" }, { kind: "other", label: "Bell\u0007" },
  ]) {
    expect(answer(await put(a, body)), JSON.stringify(body)).toEqual([400, "VALIDATION_ERROR"]);
  }
  expect(answer(await put("abc", { kind: "home" }))).toEqual([400, "VALIDATION_ERROR"]);
  expect(answer(await put("999999999", { kind: "home" }))).toEqual([404, "STOP_NOT_FOUND"]);
  await pool.query("UPDATE stops SET is_active = false WHERE id = $1", [b]);
  expect(answer(await put(b, { kind: "home" }))).toEqual([404, "STOP_NOT_FOUND"]);
  expect(await list()).toEqual([]);
});

it("marks a place whose stop was hidden, and forgets one whose stop was deleted", async () => {
  await put(b, { kind: "work" });
  await pool.query("UPDATE stops SET is_active = false WHERE id = $1", [b]);
  expect((await request(app).get(PATH).set("Cookie", ram)).body.places).toMatchObject([{ isAvailable: false }]);
  await pool.query("DELETE FROM stops WHERE id = $1", [b]);
  expect(await list()).toEqual([]);
});

it("stops at exactly 20 places, even with two saves at once, but a known one can still change", async () => {
  await pool.query(
    `WITH s AS (INSERT INTO stops (name) SELECT 'Zzplace ' || n FROM generate_series(1, 19) n RETURNING id)
     INSERT INTO favorite_places (user_id, stop_id, kind, label)
     SELECT (SELECT id FROM users WHERE email = 'ram@place.test'), id, 'other', 'Place' FROM s`,
  );
  const results = await Promise.all([put(a, { kind: "home" }), put(b, { kind: "work" })]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(results.find((r) => r.status === 409)!.body.error.code).toBe("TOO_MANY_PLACES");
  expect(await list()).toHaveLength(20);
  const saved = results.find((r) => r.status === 200)!.body.place.stop.id;
  expect((await put(saved, { kind: "other", label: "Renamed" })).status).toBe(200);
});
