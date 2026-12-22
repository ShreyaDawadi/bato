/** HTTP tests for accounts and sessions. Test accounts use @auth.test and are removed. */
import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";

const app = createApp();
const ORIGIN = "http://localhost:3000";
const PASSWORD = "correct horse battery";
const removeAccounts = () => pool.query("DELETE FROM users WHERE email LIKE '%@auth.test'");

beforeAll(async () => {
  await runMigrations(() => {});
});
beforeEach(removeAccounts);
afterAll(async () => {
  await removeAccounts();
  await pool.end();
});

const post = (path: string, body: object = {}, cookie?: string) => {
  const req = request(app).post(`/api/v1/auth/${path}`).set("Origin", ORIGIN);
  return (cookie ? req.set("Cookie", cookie) : req).send(body);
};
const me = async (cookie: string) =>
  (await request(app).get("/api/v1/auth/me").set("Cookie", cookie)).body.user;
const setCookie = (res: request.Response) => res.get("Set-Cookie")?.[0] ?? "";
const cookieOf = (res: request.Response) => setCookie(res).split(";")[0]!;
const signUp = (email = "ram@auth.test") =>
  post("register", { email, password: PASSWORD, displayName: "Ram" });

describe("register", () => {
  it("creates an account and logs in", async () => {
    const res = await post("register", {
      email: "  Ram@Auth.Test ", password: PASSWORD, displayName: " राम ", role: "admin",
    });
    expect(res.status).toBe(201);
    // Asking to be an admin is ignored, and no hash is returned.
    expect(res.body).toEqual({
      user: {
        id: expect.any(String), email: "ram@auth.test", displayName: "राम", role: "user", emailVerified: false,
        language: "en", maxWalkMeters: 500,
      },
    });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(await me(cookieOf(res))).toEqual(res.body.user);
  });

  it("sets a cookie that scripts and other sites cannot use", async () => {
    const cookie = setCookie(await signUp());
    expect(cookie).toMatch(/^bato_session=[\w-]{43};/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Max-Age=2592000/);
  });

  it("stores only hashes of the password and the token", async () => {
    const token = cookieOf(await signUp()).split("=")[1]!;
    const { rows } = await pool.query(
      `SELECT u.password_hash, s.token_hash FROM users u JOIN sessions s ON s.user_id = u.id
       WHERE u.email = 'ram@auth.test'`,
    );
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(rows[0].token_hash).toEqual(createHash("sha256").update(token).digest());
  });

  it("refuses a second account with the same email, also at the same moment", async () => {
    const results = await Promise.all([signUp(), signUp("RAM@auth.test")]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe("EMAIL_TAKEN");
  });

  it.each([
    ["bad email", { email: "nope" }],
    ["short password", { password: "short-pw1" }],
    ["long password", { password: "x".repeat(129) }],
    ["empty name", { displayName: "  " }],
    ["control character in name", { displayName: "a\0b" }],
    ["password of the wrong type", { password: { $ne: 1 } }],
  ])("rejects a %s without repeating the password", async (_label, change) => {
    const body = { email: "ram@auth.test", password: PASSWORD, displayName: "Ram", ...change };
    const res = await post("register", body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.text).not.toContain(String(body.password));
  });
});

describe("preferences", () => {
  const patch = (body: object, cookie: string, origin = ORIGIN) =>
    request(app).patch("/api/v1/auth/me").set("Origin", origin).set("Cookie", cookie).send(body);

  it("start with the language of the sign-up page, and change one at a time", async () => {
    const res = await post("register", { email: "sita@auth.test", password: PASSWORD, displayName: "Sita", language: "ne" });
    const cookie = cookieOf(res);
    expect(res.body.user).toMatchObject({ language: "ne", maxWalkMeters: 500 });
    const changed = await patch({ maxWalkMeters: 200 }, cookie);
    expect(changed.status).toBe(200);
    expect(changed.headers["cache-control"]).toBe("no-store");
    expect(changed.body.user).toMatchObject({ language: "ne", maxWalkMeters: 200 });
    expect((await patch({ language: "en" }, cookie)).body.user).toMatchObject({ language: "en", maxWalkMeters: 200 });
    expect(await me(cookie)).toMatchObject({ language: "en", maxWalkMeters: 200 });
  });

  it("refuse guests, other websites and wrong values", async () => {
    const cookie = cookieOf(await signUp());
    const code = (res: request.Response) => [res.status, res.body.error?.code];
    expect(code(await patch({ language: "ne" }, ""))).toEqual([401, "LOGIN_REQUIRED"]);
    expect(code(await patch({ language: "ne" }, cookie, "https://evil.example"))).toEqual([403, "CSRF_REJECTED"]);
    for (const body of [
      {}, { language: "fr" }, { maxWalkMeters: -1 }, { maxWalkMeters: 501 }, { maxWalkMeters: 2.5 },
      { maxWalkMeters: "200" }, { role: "admin" }, { language: "ne", displayName: "Other" },
    ]) {
      expect(code(await patch(body, cookie)), JSON.stringify(body)).toEqual([400, "VALIDATION_ERROR"]);
    }
    expect(code(await post("register", { email: "x@auth.test", password: PASSWORD, displayName: "X", language: "fr" })))
      .toEqual([400, "VALIDATION_ERROR"]);
    expect(await me(cookie)).toMatchObject({ role: "user", language: "en", maxWalkMeters: 500 });
  });
});

describe("login", () => {
  it("accepts the right password, whatever the case of the email", async () => {
    await signUp();
    const res = await post("login", { email: "RAM@auth.test", password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user).not.toHaveProperty("passwordHash");
    expect(await me(cookieOf(res))).toMatchObject({ email: "ram@auth.test" });
  });

  it("answers the same for a wrong password, unknown email and inactive account", async () => {
    await signUp();
    await signUp("off@auth.test");
    await pool.query("UPDATE users SET is_active = false WHERE email = 'off@auth.test'");
    const results = [
      await post("login", { email: "ram@auth.test", password: "wrong password" }),
      await post("login", { email: "nobody@auth.test", password: PASSWORD }),
      await post("login", { email: "off@auth.test", password: PASSWORD }),
    ];
    for (const res of results) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual(results[0]!.body);
      expect(setCookie(res)).toBe("");
    }
  });

  it("replaces the browser's previous session", async () => {
    const first = cookieOf(await signUp());
    const second = cookieOf(await post("login", { email: "ram@auth.test", password: PASSWORD }, first));
    expect(await me(first)).toBeNull();
    expect(await me(second)).not.toBeNull();
  });

  it("blocks an account after 10 wrong passwords, but not other accounts", async () => {
    await signUp("target@auth.test");
    await signUp("other@auth.test");
    for (let i = 0; i < 10; i++) {
      const res = await post("login", { email: "target@auth.test", password: "wrong password" });
      expect(res.status).toBe(401);
    }
    const blocked = await post("login", { email: "Target@auth.test", password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
    expect((await post("login", { email: "other@auth.test", password: PASSWORD })).status).toBe(200);
  });
});

describe("sessions", () => {
  it("treats a guest or an invented token as not logged in", async () => {
    const guest = await request(app).get("/api/v1/auth/me");
    expect(guest.status).toBe(200);
    expect(guest.body).toEqual({ user: null });
    expect(await me("bato_session=invented")).toBeNull();
  });

  it("stops working when expired or when the account is deactivated", async () => {
    const a = cookieOf(await signUp());
    const b = cookieOf(await signUp("sita@auth.test"));
    await pool.query(
      `UPDATE sessions SET created_at = now() - interval '2 days', expires_at = now() - interval '1 day'
       WHERE user_id = (SELECT id FROM users WHERE email = 'ram@auth.test')`,
    );
    await pool.query("UPDATE users SET is_active = false WHERE email = 'sita@auth.test'");
    expect(await me(a)).toBeNull();
    expect(await me(b)).toBeNull();
  });

  it("logout ends this session on the server, and only this one", async () => {
    const phone = cookieOf(await signUp());
    const laptop = cookieOf(await post("login", { email: "ram@auth.test", password: PASSWORD }));
    const res = await post("logout", {}, phone);
    expect(res.status).toBe(204);
    expect(setCookie(res)).toMatch(/^bato_session=;.*1970/);
    expect(await me(phone)).toBeNull();
    expect(await me(laptop)).not.toBeNull();
  });

  it("logout without a session succeeds", async () => {
    expect((await post("logout")).status).toBe(204);
  });
});

describe("CSRF protection", () => {
  it.each(["https://evil.example", "null"])("rejects a POST from origin %s", async (origin) => {
    const cookie = cookieOf(await signUp());
    const res = await request(app).post("/api/v1/auth/logout").set("Origin", origin).set("Cookie", cookie);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CSRF_REJECTED");
    expect(await me(cookie)).not.toBeNull(); // still logged in
  });

  it("rejects a POST with a login cookie but no origin", async () => {
    const cookie = cookieOf(await signUp());
    const res = await request(app).post("/api/v1/auth/logout").set("Cookie", cookie);
    expect(res.status).toBe(403);
  });
});
