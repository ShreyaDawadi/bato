/** HTTP tests for suggestions. Test accounts use @suggest.test; all data is removed. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";
import { runSeeds } from "../../src/db/seed.js";

const app = createApp();
const ORIGIN = "http://localhost:3000";
const MESSAGE = "The bus no longer stops here.";
const removeAccounts = () => pool.query("DELETE FROM users WHERE email LIKE '%@suggest.test'");
let cookie: string;
let stopId: string;
let routeId: string;

async function signUp(name: string): Promise<string> {
  const res = await request(app).post("/api/v1/auth/register").set("Origin", ORIGIN).send({
    email: `${name}@suggest.test`, password: "correct horse battery", displayName: name,
  });
  await pool.query("UPDATE users SET email_verified_at = now() WHERE email = $1", [`${name}@suggest.test`]);
  return res.get("Set-Cookie")![0]!.split(";")[0]!;
}
const send = (body: object, as = cookie) =>
  request(app).post("/api/v1/suggestions").set("Origin", ORIGIN).set("Cookie", as).send(body);
const mine = (as = cookie, query = {}) =>
  request(app).get("/api/v1/suggestions").set("Cookie", as).query(query);

beforeAll(async () => {
  await runMigrations(() => {});
});
beforeEach(async () => {
  await removeAccounts();
  const client = await pool.connect();
  try {
    await runSeeds(client);
  } finally {
    client.release();
  }
  stopId = (await pool.query("SELECT id FROM stops WHERE name = 'Demo Stop A'")).rows[0].id;
  routeId = (await pool.query("SELECT id FROM routes WHERE route_code = 'DEMO-2'")).rows[0].id;
  cookie = await signUp("ram");
});
afterAll(async () => {
  await removeAccounts();
  await pool.query("DELETE FROM routes WHERE verification_status = 'demo'");
  await pool.query("DELETE FROM stops WHERE verification_status = 'demo'");
  await pool.end();
});

describe("POST /api/v1/suggestions", () => {
  it("saves a stop correction as pending and leaves the stop unchanged", async () => {
    const before = (await pool.query("SELECT * FROM stops WHERE id = $1", [stopId])).rows;
    const res = await send({ type: "wrong_stop", stopId, message: `  ${MESSAGE} ` });
    expect(res.status).toBe(201);
    expect(res.body.suggestion).toEqual({
      id: expect.any(String), type: "wrong_stop", message: MESSAGE, status: "pending",
      stop: { id: stopId, name: "Demo Stop A" }, route: null,
      reviewerNote: null, createdAt: expect.any(String), reviewedAt: null,
    });
    expect((await pool.query("SELECT * FROM stops WHERE id = $1", [stopId])).rows).toEqual(before);
  });

  it("saves a route correction, and Nepali text with line breaks", async () => {
    const message = "यो बस अब यहाँ रोकिँदैन।\nकृपया जाँच गर्नुहोस्।";
    const res = await send({ type: "wrong_route", routeId, message });
    expect(res.status).toBe(201);
    expect(res.body.suggestion).toMatchObject({
      message, stop: null, route: { id: routeId, routeName: "Demo Line 2", directionLabel: "F to G" },
    });
  });

  it.each(["missing_stop", "missing_route", "other"])("accepts type %s without an id", async (type) => {
    expect((await send({ type, message: MESSAGE })).status).toBe(201);
  });

  it("refuses extra fields such as status, or an id that does not fit the type", async () => {
    for (const extra of [{ status: "approved" }, { userId: "1" }, { stopId }]) {
      const res = await send({ type: "other", message: MESSAGE, ...extra });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it.each([
    [{}], [{ type: "nonsense", message: MESSAGE }], [{ type: "other", message: "short" }],
    [{ type: "other", message: " ".repeat(20) }], [{ type: "other", message: "x".repeat(2001) }],
    [{ type: "other", message: "has a NUL \0 inside" }],
    [{ type: "wrong_stop", message: MESSAGE }], [{ type: "wrong_route", message: MESSAGE, routeId: "abc" }],
  ])("rejects invalid input %#", async (body) => {
    const res = await send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 404 when the stop or route does not exist", async () => {
    const stop = await send({ type: "wrong_stop", stopId: "999999999", message: MESSAGE });
    expect([stop.status, stop.body.error.code]).toEqual([404, "STOP_NOT_FOUND"]);
    const route = await send({ type: "wrong_route", routeId: "999999999", message: MESSAGE });
    expect([route.status, route.body.error.code]).toEqual([404, "ROUTE_NOT_FOUND"]);
  });

  it("allows 10 a day per user, not counting refused ones", async () => {
    const sita = await signUp("sita");
    await send({ type: "other", message: "short" });
    for (let i = 0; i < 10; i++) {
      expect((await send({ type: "other", message: MESSAGE })).status).toBe(201);
    }
    expect((await send({ type: "other", message: MESSAGE })).status).toBe(429);
    expect((await send({ type: "other", message: MESSAGE }, sita)).status).toBe(201);
  });
});

describe("GET /api/v1/suggestions", () => {
  it("lists only the user's own suggestions, newest first, in pages", async () => {
    const sita = await signUp("sita");
    await send({ type: "other", message: "First suggestion" });
    await send({ type: "other", message: "Second suggestion" });
    await send({ type: "other", message: "Sita's suggestion" }, sita);
    const res = await mine();
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body.total).toBe(2);
    expect(res.body.suggestions.map((s: { message: string }) => s.message)).toEqual([
      "Second suggestion", "First suggestion",
    ]);
    const page = await mine(cookie, { limit: 1, offset: 1 });
    expect(page.body).toMatchObject({ total: 2, suggestions: [{ message: "First suggestion" }] });
    expect((await mine(sita)).body.total).toBe(1);
  });

  it("shows the review result, and keeps the report when the stop is deleted", async () => {
    await pool.query("INSERT INTO stops (name, verification_status) VALUES ('Demo Extra', 'demo')");
    const extra = (await pool.query("SELECT id FROM stops WHERE name = 'Demo Extra'")).rows[0].id;
    const { body } = await send({ type: "wrong_stop", stopId: extra, message: MESSAGE });
    await pool.query(
      "UPDATE suggestions SET status = 'approved', reviewed_at = now(), reviewer_note = 'Thanks' WHERE id = $1",
      [body.suggestion.id],
    );
    await pool.query("DELETE FROM stops WHERE id = $1", [extra]);
    expect((await mine()).body.suggestions[0]).toMatchObject({
      status: "approved", reviewerNote: "Thanks", stop: null, message: MESSAGE,
    });
  });
});

describe("guests", () => {
  it("cannot send or list suggestions", async () => {
    const results = [
      await request(app).get("/api/v1/suggestions"),
      await request(app).post("/api/v1/suggestions").set("Origin", ORIGIN).send({ type: "other", message: MESSAGE }),
      await mine("bato_session=invented"),
    ];
    for (const res of results) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("LOGIN_REQUIRED");
    }
  });
});

describe("someone who has not confirmed their email", () => {
  it("can read but not send suggestions", async () => {
    await pool.query("UPDATE users SET email_verified_at = NULL WHERE email = 'ram@suggest.test'");
    const refused = await send({ type: "other", message: MESSAGE });
    expect([refused.status, refused.body.error.code]).toEqual([403, "EMAIL_NOT_VERIFIED"]);
    expect((await mine()).body).toMatchObject({ total: 0, suggestions: [] });
  });
});

describe("database rules", () => {
  it("refuses a review without a date and an id that does not fit the type", async () => {
    await send({ type: "other", message: MESSAGE });
    const own = "WHERE user_id = (SELECT id FROM users WHERE email = 'ram@suggest.test')";
    await expect(pool.query(`UPDATE suggestions SET status = 'approved' ${own}`))
      .rejects.toThrow(/suggestions_review_has_date/);
    await expect(pool.query(`UPDATE suggestions SET stop_id = $1 ${own}`, [stopId]))
      .rejects.toThrow(/suggestions_stop_matches_type/);
  });
});
