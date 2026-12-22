/**
 * HTTP tests for changing a password or email, logging out other devices and
 * deleting an account. Accounts use @security.test.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";
import { sendEmail, type Email } from "../../src/services/emailService.js";

// Keep the emails instead of sending them.
vi.mock("../../src/services/emailService.js", async (original) => ({
  ...(await original<typeof import("../../src/services/emailService.js")>()),
  sendEmail: vi.fn(),
}));
const mailer = vi.mocked(sendEmail);

const app = createApp();
const ORIGIN = "http://localhost:3000";
const PASSWORD = "correct horse battery";
const NEW_PASSWORD = "another horse battery";
const removeAccounts = () => pool.query("DELETE FROM users WHERE email LIKE '%@security.test'");

const send = (method: "post" | "put", path: string, body: object = {}, cookie = "") =>
  request(app)[method](`/api/v1/auth/${path}`).set("Origin", ORIGIN).set("Cookie", cookie).send(body);
const post = (path: string, body: object = {}, cookie = "") => send("post", path, body, cookie);
const cookieOf = (res: request.Response) => res.get("Set-Cookie")![0]!.split(";")[0]!;
const me = async (cookie: string) => (await request(app).get("/api/v1/auth/me").set("Cookie", cookie)).body.user;
const login = async (email = "ram@security.test", password = PASSWORD) =>
  cookieOf(await post("login", { email, password }));
const sentTo = (email: string): Email[] => mailer.mock.calls.map(([sent]) => sent).filter(({ to }) => to === email);
const waitForEmail = (email: string, subject: RegExp) =>
  vi.waitFor(() => {
    const found = sentTo(email).find((sent) => subject.test(sent.subject));
    expect(found).toBeDefined();
    return found!;
  });

/** A new account, logged in on a phone and a laptop. */
async function twoDevices(email = "ram@security.test") {
  const phone = cookieOf(await post("register", { email, password: PASSWORD, displayName: "Ram" }));
  return { phone, laptop: await login(email) };
}

beforeAll(async () => {
  await runMigrations(() => {});
});
beforeEach(async () => {
  await removeAccounts();
  mailer.mockClear();
  mailer.mockResolvedValue();
});
afterAll(async () => {
  await removeAccounts();
  await pool.end();
});

describe("change password", () => {
  it("needs the current password, keeps this device and logs out the others", async () => {
    const { phone, laptop } = await twoDevices();
    const wrong = await post("password", { currentPassword: "not it at all", newPassword: NEW_PASSWORD }, phone);
    expect([wrong.status, wrong.body.error.code]).toEqual([403, "PASSWORD_INCORRECT"]);

    const res = await post("password", { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }, phone);
    expect(res.status).toBe(204);
    expect(await me(phone)).toMatchObject({ email: "ram@security.test" });
    expect(await me(laptop)).toBeNull();
    expect((await post("login", { email: "ram@security.test", password: PASSWORD })).status).toBe(401);
    expect(await me(await login("ram@security.test", NEW_PASSWORD))).not.toBeNull();
    const email = await waitForEmail("ram@security.test", /password was changed/);
    expect(email.link!.path).toBe("/forgot-password");
  });

  it("makes reset links sent earlier useless", async () => {
    const { phone } = await twoDevices();
    await post("forgot-password", { email: "ram@security.test" });
    const reset = await waitForEmail("ram@security.test", /new password/);
    await post("password", { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }, phone);
    const token = reset.link!.path.split("#")[1];
    expect((await post("reset-password", { token, password: "a third long password" })).status).toBe(400);
  });

  it("stops guessing after 10 wrong passwords", async () => {
    const { phone } = await twoDevices();
    for (let i = 0; i < 10; i++) {
      expect((await post("password", { currentPassword: `guess ${i}`, newPassword: NEW_PASSWORD }, phone)).status).toBe(403);
    }
    const res = await post("password", { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }, phone);
    expect([res.status, res.body.error.code]).toEqual([429, "RATE_LIMITED"]);
  });
});

describe("log out other devices", () => {
  it("ends every other login of this account only", async () => {
    const { phone, laptop } = await twoDevices();
    const someoneElse = (await twoDevices("sita@security.test")).phone;
    const res = await post("logout-others", {}, phone);
    expect(res.body).toEqual({ loggedOut: 1 });
    expect(await me(phone)).not.toBeNull();
    expect(await me(laptop)).toBeNull();
    expect(await me(someoneElse)).not.toBeNull();
    expect((await post("logout-others", {}, phone)).body).toEqual({ loggedOut: 0 });
  });
});

describe("change email", () => {
  it("moves the account, asks to confirm the new address and tells the old one", async () => {
    const { phone } = await twoDevices();
    await pool.query("UPDATE users SET email_verified_at = now() WHERE email = 'ram@security.test'");
    await post("forgot-password", { email: "ram@security.test" });
    const reset = await waitForEmail("ram@security.test", /new password/);

    const res = await send("put", "email", { password: PASSWORD, email: " Hari@Security.Test " }, phone);
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: "hari@security.test", emailVerified: false });
    const confirm = await waitForEmail("hari@security.test", /Confirm your new email/);
    const notice = await waitForEmail("ram@security.test", /email of your Bato account was changed/);
    expect(notice.link).toBeUndefined();
    // The reset link went to the old address, which must not get the account back.
    const token = reset.link!.path.split("#")[1];
    expect((await post("reset-password", { token, password: NEW_PASSWORD })).status).toBe(400);
    expect((await post("verify-email", { token: confirm.link!.path.split("#")[1] })).status).toBe(204);
    expect(await me(phone)).toMatchObject({ email: "hari@security.test", emailVerified: true });
    expect((await post("login", { email: "ram@security.test", password: PASSWORD })).status).toBe(401);
  });

  it("refuses an address in use and a wrong password", async () => {
    const { phone } = await twoDevices();
    await twoDevices("sita@security.test");
    const taken = await send("put", "email", { password: PASSWORD, email: "sita@security.test" }, phone);
    expect([taken.status, taken.body.error.code]).toEqual([409, "EMAIL_TAKEN"]);
    const wrong = await send("put", "email", { password: "not it at all", email: "new@security.test" }, phone);
    expect([wrong.status, wrong.body.error.code]).toEqual([403, "PASSWORD_INCORRECT"]);
    const odd = await send("put", "email", { password: PASSWORD, email: "new@security.test", role: "admin" }, phone);
    expect(odd.status).toBe(400);
    expect(await me(phone)).toMatchObject({ email: "ram@security.test" });
  });
});

describe("delete account", () => {
  it("needs the password, then removes the account and everything of it", async () => {
    const { phone, laptop } = await twoDevices();
    const { rows } = await pool.query<{ id: string }>("SELECT id FROM users WHERE email = 'ram@security.test'");
    const userId = rows[0]!.id;
    await pool.query("DELETE FROM stops WHERE name = 'Security Test Stop'");
    const stop = (await pool.query<{ id: string }>("INSERT INTO stops (name) VALUES ('Security Test Stop') RETURNING id"))
      .rows[0]!.id;
    await pool.query("INSERT INTO favorite_places (user_id, stop_id, kind) VALUES ($1, $2, 'home')", [userId, stop]);
    await pool.query("INSERT INTO suggestions (user_id, type, message) VALUES ($1, 'other', 'A long message here')", [userId]);

    expect((await post("delete-account", { password: "not it at all" }, phone)).status).toBe(403);
    const res = await post("delete-account", { password: PASSWORD }, phone);
    expect(res.status).toBe(204);
    expect(res.get("Set-Cookie")![0]).toMatch(/^bato_session=;/);
    expect(await me(laptop)).toBeNull();
    for (const table of ["users WHERE id = $1", "sessions WHERE user_id = $1", "favorite_places WHERE user_id = $1",
      "suggestions WHERE user_id = $1"]) {
      expect((await pool.query(`SELECT 1 FROM ${table}`, [userId])).rowCount, table).toBe(0);
    }
    await waitForEmail("ram@security.test", /account was deleted/);
    await pool.query("DELETE FROM stops WHERE id = $1", [stop]);
    // The address is free again.
    expect((await post("register", { email: "ram@security.test", password: PASSWORD, displayName: "Ram" })).status).toBe(201);
  });
});
