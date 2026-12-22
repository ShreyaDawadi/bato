/** The record of admin changes, and the command that makes admins. Test data is called "Zzlog …" and removed. */
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";
import { setRole } from "../../src/db/setRole.js";

const app = createApp();
const ORIGIN = "http://localhost:3000";
let admin: string;
let user: string;

async function removeTestData() {
  await pool.query(
    `DELETE FROM admin_changes
     WHERE admin_id IN (SELECT id FROM users WHERE email LIKE '%@adminlog.test')
        OR (subject = 'user' AND after->>'email' LIKE '%@adminlog.test')`,
  );
  await pool.query("DELETE FROM routes WHERE route_name LIKE 'Zzlog%'");
  await pool.query("DELETE FROM stops WHERE name LIKE 'Zzlog%'");
  await pool.query("DELETE FROM suggestions WHERE message LIKE 'Zzlog%'");
}
async function removeAccounts() {
  // Changes of deleted admins would stay in the record without a name to find them by.
  await pool.query("DELETE FROM admin_changes WHERE admin_id IN (SELECT id FROM users WHERE email LIKE '%@adminlog.test')");
  await pool.query("DELETE FROM users WHERE email LIKE '%@adminlog.test'");
}

async function signUp(name: string, displayName = name): Promise<string> {
  const res = await request(app).post("/api/v1/auth/register").set("Origin", ORIGIN).send({
    email: `${name}@adminlog.test`, password: "correct horse battery", displayName,
  });
  return res.get("Set-Cookie")![0]!.split(";")[0]!;
}

const send = (method: "post" | "put", path: string, body: object, as = admin) =>
  request(app)[method](`/api/v1${path}`).set("Origin", ORIGIN).set("Cookie", as).send(body);
const changes = (query: object = {}, as = admin) =>
  request(app).get("/api/v1/admin/changes").set("Cookie", as).query(query);

const stopInput = (changes: object = {}) => ({
  name: "Zzlog Chowk", nameNe: null, area: null, municipality: null, landmark: null,
  location: { latitude: 27.7, longitude: 85.3 }, aliases: [], isActive: true, verificationStatus: "unverified",
  ...changes,
});
const routeInput = (stopIds: string[], changes: object = {}) => ({
  routeName: "Zzlog Line", routeCode: null, vehicleType: "bus", directionLabel: "Out", reverseRouteId: null,
  stopIds, isActive: true, verificationStatus: "unverified", ...changes,
});

beforeAll(async () => {
  await runMigrations(() => {});
  await removeTestData();
  await removeAccounts();
  admin = await signUp("boss", "Boss Admin");
  user = await signUp("ram");
  await pool.query("UPDATE users SET role = 'admin' WHERE email = 'boss@adminlog.test'");
});
beforeEach(removeTestData);
afterAll(async () => {
  await removeTestData();
  await removeAccounts();
  await pool.end();
});

it("records who added and changed a stop, and what changed", async () => {
  const made = (await send("post", "/admin/stops", stopInput())).body.stop;
  const changed = await send("put", `/admin/stops/${made.id}`, stopInput({
    name: "Zzlog Chowk Two", isActive: false, updatedAt: made.updatedAt,
  }));
  // Saving the same details again is not a change.
  await send("put", `/admin/stops/${made.id}`, stopInput({
    name: "Zzlog Chowk Two", isActive: false, updatedAt: changed.body.stop.updatedAt,
  }));

  const res = await changes({ subject: "stop", subjectId: made.id });
  expect(res.status).toBe(200);
  expect(res.body.total).toBe(2);
  const [edit, add] = res.body.changes;
  expect(edit).toMatchObject({
    subject: "stop", subjectId: made.id, action: "changed", name: "Zzlog Chowk Two",
    admin: { name: "Boss Admin" }, fields: ["name", "isActive"],
    before: { name: "Zzlog Chowk", isActive: true }, after: { name: "Zzlog Chowk Two", isActive: false },
  });
  expect(edit.admin.id).toEqual(expect.any(String));
  expect(add).toMatchObject({ action: "created", before: null, after: { name: "Zzlog Chowk" } });
  expect(add.fields).toContain("location");
});

it("records nothing when a save is refused", async () => {
  const made = (await send("post", "/admin/stops", stopInput())).body.stop;
  const stale = await send("put", `/admin/stops/${made.id}`, stopInput({
    name: "Zzlog Late", updatedAt: "2000-01-01T00:00:00.000Z",
  }));
  expect(stale.status).toBe(409);
  const twin = await send("post", "/admin/stops", stopInput());
  expect(twin.status).toBe(409);
  expect((await changes({ subject: "stop", subjectId: made.id })).body.total).toBe(1);
});

it("also records the other route when a return link changes", async () => {
  const a = (await send("post", "/admin/stops", stopInput({ name: "Zzlog A" }))).body.stop;
  const b = (await send("post", "/admin/stops", stopInput({ name: "Zzlog B" }))).body.stop;
  const out = (await send("post", "/admin/routes", routeInput([a.id, b.id]))).body.route;
  const back = await send("post", "/admin/routes", routeInput([b.id, a.id], {
    directionLabel: "Back", reverseRouteId: out.id,
  }));
  expect(back.status).toBe(201);

  const outHistory = (await changes({ subject: "route", subjectId: out.id })).body.changes;
  expect(outHistory.map((c: { action: string }) => c.action)).toEqual(["changed", "created"]);
  expect(outHistory[0]).toMatchObject({
    name: "Zzlog Line (Out)", fields: ["reverseRoute"], before: { reverseRoute: null },
    after: { reverseRoute: { id: back.body.route.id, directionLabel: "Back" } },
  });
  const created = (await changes({ subject: "route", subjectId: back.body.route.id })).body.changes[0];
  expect(created.after.stops).toEqual([{ id: b.id, name: "Zzlog B" }, { id: a.id, name: "Zzlog A" }]);
});

it("records reviews of suggestions", async () => {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO suggestions (user_id, type, message)
     SELECT id, 'other', 'Zzlog please add a stop here' FROM users WHERE email = 'ram@adminlog.test'
     RETURNING id::text`,
  );
  const id = rows[0]!.id;
  expect((await send("post", `/admin/suggestions/${id}/review`, { decision: "rejected", note: "No" })).status).toBe(200);
  const [review] = (await changes({ subject: "suggestion", subjectId: id })).body.changes;
  expect(review).toMatchObject({
    action: "rejected", name: "Zzlog please add a stop here", fields: ["status", "reviewerNote"],
    before: { status: "pending", reviewerNote: null }, after: { status: "rejected", reviewerNote: "No" },
  });
  // A second decision is refused and not recorded.
  expect((await send("post", `/admin/suggestions/${id}/review`, { decision: "approved" })).status).toBe(409);
  expect((await changes({ subject: "suggestion", subjectId: id })).body.total).toBe(1);
});

it("makes and removes admins from the command line, and records it", async () => {
  const cookie = await signUp("sita");
  expect(await setRole(" SITA@adminlog.test ", "admin")).toBe("changed");
  expect((await changes({}, cookie)).status).toBe(200);
  expect(await setRole("sita@adminlog.test", "admin")).toBe("unchanged");
  expect(await setRole("nobody@adminlog.test", "admin")).toBe("not_found");
  expect(await setRole("sita@adminlog.test", "user")).toBe("changed");
  // The role is read on every request, so the change counts at once.
  expect((await changes({}, cookie)).body.error.code).toBe("ADMIN_ONLY");

  const history = (await changes({ subject: "user" })).body.changes.filter(
    (c: { name: string }) => c.name === "sita@adminlog.test",
  );
  expect(history).toMatchObject([
    { action: "removed_admin", admin: { id: null, name: "Command line" }, fields: ["role"] },
    { action: "made_admin", before: { role: "user" }, after: { role: "admin" } },
  ]);
});

it("keeps the admin's name after they delete their account", async () => {
  const other = await signUp("hari", "Hari Admin");
  await pool.query("UPDATE users SET role = 'admin' WHERE email = 'hari@adminlog.test'");
  const made = (await send("post", "/admin/stops", stopInput(), other)).body.stop;
  const gone = await send("post", "/auth/delete-account", { password: "correct horse battery" }, other);
  expect(gone.status).toBe(204);
  const [add] = (await changes({ subject: "stop", subjectId: made.id })).body.changes;
  expect(add.admin).toEqual({ id: null, name: "Hari Admin" });
  await pool.query("DELETE FROM admin_changes WHERE subject = 'stop' AND subject_id = $1", [made.id]);
});

it("lists latest first in pages, and only for admins", async () => {
  for (const name of ["Zzlog One", "Zzlog Two", "Zzlog Three"]) await send("post", "/admin/stops", stopInput({ name }));
  const page = await changes({ subject: "stop", limit: 2 });
  expect(page.body).toMatchObject({ limit: 2, offset: 0 });
  expect(page.body.changes.map((c: { name: string }) => c.name)).toEqual(["Zzlog Three", "Zzlog Two"]);
  const next = await changes({ subject: "stop", limit: 2, offset: 2 });
  expect(next.body.changes[0].name).toBe("Zzlog One");

  expect((await changes({ subjectId: "1" })).status).toBe(400);
  expect((await changes({ subject: "bus" })).status).toBe(400);
  expect((await changes({}, user)).body.error.code).toBe("ADMIN_ONLY");
  expect((await changes({}, "")).body.error.code).toBe("LOGIN_REQUIRED");
});
