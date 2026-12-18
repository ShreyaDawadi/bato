/** HTTP tests for saved journeys. Test data is called "Zzsaved …" and is removed. */
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";

const app = createApp();
const ORIGIN = "http://localhost:3000";
const PATH = "/api/v1/saved-journeys";
const removeStops = () => pool.query("DELETE FROM stops WHERE name LIKE 'Zzsaved%'");
const removeAccounts = () => pool.query("DELETE FROM users WHERE email LIKE '%@saved.test'");
let ram: string;
let sita: string;
let [a, b, c] = ["", "", ""];

async function signUp(name: string): Promise<string> {
  const res = await request(app).post("/api/v1/auth/register").set("Origin", ORIGIN).send({
    email: `${name}@saved.test`, password: "correct horse battery", displayName: name,
  });
  return res.get("Set-Cookie")![0]!.split(";")[0]!;
}
const change = (method: "put" | "delete", from: string, to: string, as = ram, origin = ORIGIN) =>
  request(app)[method](`${PATH}/${from}/${to}`).set("Origin", origin).set("Cookie", as);
const list = async (as = ram) =>
  (await request(app).get(PATH).set("Cookie", as)).body.savedJourneys.map(
    (j: { from: { id: string }; to: { id: string } }) => [j.from.id, j.to.id],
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
  const { rows } = await pool.query(
    "INSERT INTO stops (name, name_ne) VALUES ('Zzsaved A', 'क'), ('Zzsaved B', NULL), ('Zzsaved C', NULL) RETURNING id",
  );
  [a, b, c] = rows.map((row) => row.id);
});
afterAll(async () => {
  await removeStops();
  await removeAccounts();
  await pool.end();
});

it("saves a journey once, newest first, and the way back separately", async () => {
  const res = await change("put", a, b);
  expect(res.status).toBe(200);
  expect(res.headers["cache-control"]).toBe("no-store");
  expect(res.body.savedJourney).toEqual({
    from: { id: a, name: "Zzsaved A", nameNe: "क" }, to: { id: b, name: "Zzsaved B", nameNe: null },
    isAvailable: true, createdAt: expect.any(String),
  });
  await change("put", b, a);
  expect((await change("put", a, b)).body).toEqual(res.body);
  expect(await list()).toEqual([[b, a], [a, b]]);
});

it("keeps users apart and removes only the chosen journey", async () => {
  await change("put", a, b);
  await change("put", a, c);
  await change("put", a, b, sita);
  expect((await change("delete", a, b)).status).toBe(204);
  expect((await change("delete", a, b)).status).toBe(204);
  expect(await list()).toEqual([[a, c]]);
  expect(await list(sita)).toEqual([[a, b]]);
});

it("refuses guests, other websites and wrong stops", async () => {
  expect(answer(await request(app).get(PATH))).toEqual([401, "LOGIN_REQUIRED"]);
  for (const method of ["put", "delete"] as const) {
    expect(answer(await change(method, a, b, ""))).toEqual([401, "LOGIN_REQUIRED"]);
    expect(answer(await change(method, a, b, ram, "https://evil.example"))).toEqual([403, "CSRF_REJECTED"]);
    expect(answer(await change(method, "abc", b))).toEqual([400, "VALIDATION_ERROR"]);
  }
  expect(answer(await change("put", a, a))).toEqual([400, "SAME_STOP"]);
  expect(answer(await change("put", a, "999999999"))).toEqual([404, "STOP_NOT_FOUND"]);
  await pool.query("UPDATE stops SET is_active = false WHERE id = $1", [b]);
  expect(answer(await change("put", a, b))).toEqual([404, "STOP_NOT_FOUND"]);
  expect(await list()).toEqual([]);
});

it("marks a journey whose stop was hidden, and forgets one whose stop was deleted", async () => {
  await change("put", a, b);
  await pool.query("UPDATE stops SET is_active = false WHERE id = $1", [b]);
  const res = await request(app).get(PATH).set("Cookie", ram);
  expect(res.body.savedJourneys).toMatchObject([{ isAvailable: false }]);
  await pool.query("DELETE FROM stops WHERE id = $1", [b]);
  expect(await list()).toEqual([]);
});

it("stops at exactly 50 journeys, even with two saves at once", async () => {
  await pool.query(
    `WITH s AS (INSERT INTO stops (name) SELECT 'Zzsaved ' || n FROM generate_series(1, 49) n RETURNING id)
     INSERT INTO saved_journeys SELECT (SELECT id FROM users WHERE email = 'ram@saved.test'), $1, id FROM s`,
    [a],
  );
  const results = await Promise.all([change("put", a, b), change("put", a, c)]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(results.find((r) => r.status === 409)!.body.error.code).toBe("TOO_MANY_SAVED");
  expect(await list()).toHaveLength(50);
});
