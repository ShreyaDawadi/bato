/** HTTP tests for reviewing suggestions. Test accounts use @admin.test and are removed. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";

const app = createApp();
const ORIGIN = "http://localhost:3000";
async function removeAccounts() {
  // Changes of deleted admins would stay in the record without a name to find them by.
  await pool.query("DELETE FROM admin_changes WHERE admin_id IN (SELECT id FROM users WHERE email LIKE '%@admin.test')");
  await pool.query("DELETE FROM users WHERE email LIKE '%@admin.test'");
}
let admin: string;
let sender: string;

async function signUp(name: string): Promise<string> {
  const res = await request(app).post("/api/v1/auth/register").set("Origin", ORIGIN).send({
    email: `${name}@admin.test`, password: "correct horse battery", displayName: name,
  });
  await pool.query("UPDATE users SET email_verified_at = now() WHERE email = $1", [`${name}@admin.test`]);
  return res.get("Set-Cookie")![0]!.split(";")[0]!;
}
const setRole = (name: string, role: string) =>
  pool.query("UPDATE users SET role = $2 WHERE email = $1", [`${name}@admin.test`, role]);
async function suggest(message: string): Promise<string> {
  const res = await request(app).post("/api/v1/suggestions").set("Origin", ORIGIN).set("Cookie", sender)
    .send({ type: "other", message });
  return res.body.suggestion.id;
}
const list = (query = {}, as = admin) =>
  request(app).get("/api/v1/admin/suggestions").set("Cookie", as).query(query);
const review = (id: string, body: object, as = admin) =>
  request(app).post(`/api/v1/admin/suggestions/${id}/review`).set("Origin", ORIGIN).set("Cookie", as).send(body);
const messages = (res: request.Response) => res.body.suggestions.map((s: { message: string }) => s.message);

beforeAll(async () => {
  await runMigrations(() => {});
});
beforeEach(async () => {
  await removeAccounts();
  admin = await signUp("boss");
  sender = await signUp("ram");
  await setRole("boss", "admin");
});
afterAll(async () => {
  await removeAccounts();
  await pool.end();
});

describe("who may use the admin endpoints", () => {
  it("refuses guests and normal users, and changes nothing", async () => {
    const id = await suggest("Please check this one");
    for (const [cookie, status, code] of [["", 401, "LOGIN_REQUIRED"], [sender, 403, "ADMIN_ONLY"]] as const) {
      for (const res of [await list({}, cookie), await review(id, { decision: "approved" }, cookie)]) {
        // Without any cookie the list and the review are both stopped by the login check.
        expect([res.status, res.body.error.code]).toEqual([status, code]);
      }
    }
    expect((await list()).body.suggestions[0]).toMatchObject({ id, status: "pending" });
  });

  it("stops an admin as soon as the role is taken away", async () => {
    expect((await list()).status).toBe(200);
    await setRole("boss", "user");
    expect((await list()).status).toBe(403);
  });

  it("refuses a review sent from another website", async () => {
    const id = await suggest("Please check this one");
    const res = await request(app).post(`/api/v1/admin/suggestions/${id}/review`)
      .set("Origin", "https://evil.example").set("Cookie", admin).send({ decision: "approved" });
    expect([res.status, res.body.error.code]).toEqual([403, "CSRF_REJECTED"]);
  });
});

describe("GET /api/v1/admin/suggestions", () => {
  it("lists waiting suggestions oldest first, with the sender's name but no email", async () => {
    await suggest("First suggestion");
    await suggest("Second suggestion");
    const res = await list();
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(messages(res)).toEqual(["First suggestion", "Second suggestion"]);
    expect(res.body.suggestions[0].senderName).toBe("ram");
    expect(res.text).not.toContain("@admin.test");
    expect((await list({ limit: 1, offset: 1 })).body).toMatchObject({
      total: 2, suggestions: [{ message: "Second suggestion" }],
    });
  });

  it("filters by status, latest decision first", async () => {
    const first = await suggest("First suggestion");
    const second = await suggest("Second suggestion");
    await suggest("Third suggestion");
    await review(second, { decision: "approved" });
    await review(first, { decision: "approved" });
    expect(messages(await list())).toEqual(["Third suggestion"]);
    expect(messages(await list({ status: "approved" }))).toEqual(["First suggestion", "Second suggestion"]);
    expect((await list({ status: "rejected" })).body).toMatchObject({ total: 0, suggestions: [] });
    expect((await list({ status: "all" })).status).toBe(400);
  });
});

describe("POST /api/v1/admin/suggestions/:id/review", () => {
  it("records the decision, the reply and who decided, and shows them to the sender", async () => {
    const id = await suggest("Please check this one");
    const res = await review(id, { decision: "rejected", note: " यो स्टप सही छ।\nThank you " });
    expect(res.status).toBe(200);
    expect(res.body.suggestion).toMatchObject({
      id, status: "rejected", reviewerNote: "यो स्टप सही छ।\nThank you", reviewedAt: expect.any(String),
    });
    const { rows } = await pool.query(
      "SELECT u.email FROM suggestions g JOIN users u ON u.id = g.reviewed_by WHERE g.id = $1", [id],
    );
    expect(rows).toEqual([{ email: "boss@admin.test" }]);
    const own = await request(app).get("/api/v1/suggestions").set("Cookie", sender);
    expect(own.body.suggestions[0]).toMatchObject({ status: "rejected", reviewerNote: "यो स्टप सही छ।\nThank you" });
  });

  it("stores an empty reply as no reply", async () => {
    const res = await review(await suggest("Please check this one"), { decision: "approved", note: "  " });
    expect(res.body.suggestion.reviewerNote).toBeNull();
  });

  it("lets only one of two decisions at the same moment win", async () => {
    const id = await suggest("Please check this one");
    const results = await Promise.all([
      review(id, { decision: "approved", note: "yes" }), review(id, { decision: "rejected", note: "no" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = results.find((r) => r.status === 200)!.body.suggestion;
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe("ALREADY_REVIEWED");
    const { rows } = await pool.query("SELECT status, reviewer_note FROM suggestions WHERE id = $1", [id]);
    expect(rows[0]).toEqual({ status: winner.status, reviewer_note: winner.reviewerNote });
  });

  it("returns 404 for an unknown suggestion", async () => {
    const res = await review("999999999", { decision: "approved" });
    expect([res.status, res.body.error.code]).toEqual([404, "SUGGESTION_NOT_FOUND"]);
  });

  it("rejects invalid input", async () => {
    const id = await suggest("Please check this one");
    const bad = [
      {}, { decision: "pending" }, { decision: "approved", note: "x".repeat(1001) },
      { decision: "approved", note: "a\0b" }, { decision: "approved", reviewedBy: "1" },
    ];
    for (const body of bad) expect((await review(id, body)).status).toBe(400);
    expect((await review("abc", { decision: "approved" })).status).toBe(400);
    expect((await list()).body.total).toBe(1);
  });
});
