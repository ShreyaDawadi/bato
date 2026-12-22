/** HTTP tests for confirming an email and resetting a password. Accounts use @links.test. */
import { ipKeyGenerator } from "express-rate-limit";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";
import { linkLimit, resetEmailLimit } from "../../src/middleware/authRateLimits.js";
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
const removeAccounts = () => pool.query("DELETE FROM users WHERE email LIKE '%@links.test'");

const post = (path: string, body: object = {}, cookie = "") =>
  request(app).post(`/api/v1/auth/${path}`).set("Origin", ORIGIN).set("Cookie", cookie).send(body);
const cookieOf = (res: request.Response) => res.get("Set-Cookie")![0]!.split(";")[0]!;
const me = async (cookie: string) => (await request(app).get("/api/v1/auth/me").set("Cookie", cookie)).body.user;
const sentTo = (email: string): Email[] => mailer.mock.calls.map(([sent]) => sent).filter(({ to }) => to === email);
const tokenIn = (email: Email) => email.link!.path.split("#")[1]!;
const login = (email: string, password: string) => post("login", { email, password });

/** Waits for the next email, because most are sent after the answer. */
async function nextEmail(email: string, count: number): Promise<Email> {
  await vi.waitFor(() => expect(sentTo(email)).toHaveLength(count));
  return sentTo(email)[count - 1]!;
}
async function signUp(email = "ram@links.test") {
  const cookie = cookieOf(await post("register", { email, password: PASSWORD, displayName: "Buy at evil.example" }));
  return { cookie, token: tokenIn(await nextEmail(email, 1)) };
}
async function askReset(email = "ram@links.test"): Promise<string> {
  const before = sentTo(email).length;
  expect((await post("forgot-password", { email })).status).toBe(204);
  return tokenIn(await nextEmail(email, before + 1));
}
const age = (interval: string) =>
  pool.query(
    `UPDATE account_tokens SET created_at = created_at - $1::interval, expires_at = expires_at - $1::interval
     WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@links.test')`,
    [interval],
  );

beforeAll(async () => {
  await runMigrations(() => {});
});
beforeEach(async () => {
  await removeAccounts();
  mailer.mockReset().mockResolvedValue();
  // All tests share one address, so start counting again for each.
  for (const ip of ["127.0.0.1", "::ffff:127.0.0.1", "::1"]) linkLimit.resetKey(ipKeyGenerator(ip));
  resetEmailLimit.resetKey("ram@links.test");
});
afterAll(async () => {
  await removeAccounts();
  await pool.end();
});

describe("confirming an email", () => {
  it("sends a link after sign-up that works once, without a login", async () => {
    const { cookie, token } = await signUp();
    const [email] = sentTo("ram@links.test");
    expect(email!.link!.path).toMatch(/^\/verify-email#[\w-]{43}$/);
    // Names are chosen by whoever signs up, so they must not be sent to an address.
    expect(JSON.stringify(email)).not.toContain("evil.example");
    expect((await me(cookie)).emailVerified).toBe(false);

    const answers = await Promise.all([post("verify-email", { token }), post("verify-email", { token })]);
    expect(answers.map((res) => res.status).sort()).toEqual([204, 400]);
    expect(answers.find((res) => res.status === 400)!.body.error.code).toBe("LINK_INVALID");
    expect((await me(cookie)).emailVerified).toBe(true);
  });

  it("stores only the hash of the token", async () => {
    const { token } = await signUp();
    const { rows } = await pool.query("SELECT t::text AS row FROM account_tokens t");
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(JSON.stringify(rows)).not.toContain(Buffer.from(token, "base64url").toString("hex"));
  });

  it("refuses a link after 24 hours, and one made for a password", async () => {
    const { token } = await signUp();
    const reset = await askReset();
    expect((await post("verify-email", { token: reset })).status).toBe(400);
    await age("24 hours");
    expect((await post("verify-email", { token })).body.error.code).toBe("LINK_INVALID");
  });

  it("sends it again, at most 5 times an hour, and not once confirmed", async () => {
    const { cookie, token } = await signUp();
    expect((await post("verify-email/resend")).status).toBe(401);
    for (let i = 0; i < 5; i++) expect((await post("verify-email/resend", {}, cookie)).status).toBe(204);
    expect((await post("verify-email/resend", {}, cookie)).status).toBe(429);
    expect(sentTo("ram@links.test")).toHaveLength(6);
    // An older email still works, and then all of them are used up.
    expect((await post("verify-email", { token })).status).toBe(204);
    expect((await post("verify-email", { token: tokenIn(sentTo("ram@links.test")[3]!) })).status).toBe(400);

    const sita = await signUp("sita@links.test");
    await post("verify-email", { token: sita.token });
    expect((await post("verify-email/resend", {}, sita.cookie)).status).toBe(204);
    expect(sentTo("sita@links.test")).toHaveLength(1);
  });

  it("creates the account even when the email cannot be sent, and says so when asked again", async () => {
    mailer.mockRejectedValue(new Error("mail server down"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post("register", { email: "ram@links.test", password: PASSWORD, displayName: "Ram" });
    expect(res.status).toBe(201);
    const again = await post("verify-email/resend", {}, cookieOf(res));
    expect([again.status, again.body.error.code]).toEqual([503, "EMAIL_UNAVAILABLE"]);
    quiet.mockRestore();
  });
});

describe("emails in the user's language", () => {
  it("are in Nepali, with links to Nepali pages, for someone who signed up on one", async () => {
    const email = "sita@links.test";
    await post("register", { email, password: PASSWORD, displayName: "Sita", language: "ne" });
    const confirm = await nextEmail(email, 1);
    expect(confirm).toMatchObject({ language: "ne", subject: "बाटोका लागि आफ्नो इमेल पुष्टि गर्नुहोस्" });
    expect(confirm.link!.path).toMatch(/^\/ne\/verify-email#[\w-]{43}$/);

    const token = await askReset(email);
    const reset = sentTo(email)[1]!;
    expect(reset).toMatchObject({ language: "ne", subject: "बाटोका लागि नयाँ पासवर्ड छान्नुहोस्" });
    expect(reset.link!.path).toBe(`/ne/reset-password#${token}`);
    expect((await post("reset-password", { token, password: NEW_PASSWORD })).status).toBe(204);
    expect(await nextEmail(email, 3)).toMatchObject({ language: "ne", link: { path: "/ne/forgot-password" } });
  });

  it("follow a change of the preference, and are in English by default", async () => {
    const { cookie } = await signUp();
    expect(sentTo("ram@links.test")[0]).toMatchObject({ language: "en", subject: "Confirm your email for Bato" });
    await request(app).patch("/api/v1/auth/me").set("Origin", ORIGIN).set("Cookie", cookie).send({ language: "ne" });
    await askReset();
    expect(sentTo("ram@links.test")[1]!.link!.path).toMatch(/^\/ne\/reset-password#/);
  });
});

describe("choosing a new password", () => {
  it("answers the same for an unknown email and an inactive account, and sends nothing", async () => {
    await signUp();
    await signUp("off@links.test");
    await pool.query("UPDATE users SET is_active = false WHERE email = 'off@links.test'");
    const answers = [];
    for (const email of ["nobody@links.test", "off@links.test", " RAM@links.test "]) {
      answers.push(await post("forgot-password", { email }));
    }
    for (const res of answers) expect([res.status, res.text]).toEqual([204, ""]);
    // Sent last, so the other two would have arrived by now.
    await nextEmail("ram@links.test", 2);
    expect(sentTo("nobody@links.test")).toHaveLength(0);
    expect(sentTo("off@links.test")).toHaveLength(1); // only the one from sign-up
  });

  it("changes the password, logs out every device, confirms the email and sends a warning", async () => {
    const { cookie } = await signUp();
    const laptop = cookieOf(await login("ram@links.test", PASSWORD));
    const other = await signUp("sita@links.test");
    const [token, unused] = [await askReset(), await askReset()];
    const res = await post("reset-password", { token, password: NEW_PASSWORD });
    expect(res.status).toBe(204);
    expect(await me(cookie)).toBeNull();
    expect(await me(laptop)).toBeNull();
    expect(await me(other.cookie)).not.toBeNull();
    expect((await login("ram@links.test", PASSWORD)).status).toBe(401);
    const back = await login("ram@links.test", NEW_PASSWORD);
    expect(back.body.user.emailVerified).toBe(true);
    expect((await nextEmail("ram@links.test", 4)).subject).toMatch(/was changed/);

    for (const used of [token, unused]) {
      const again = await post("reset-password", { token: used, password: PASSWORD });
      expect([again.status, again.body.error.code]).toEqual([400, "LINK_INVALID"]);
    }
  });

  it("lets only one of two simultaneous requests through", async () => {
    await signUp();
    const token = await askReset();
    const answers = await Promise.all(
      [PASSWORD, NEW_PASSWORD].map((password) => post("reset-password", { token, password })),
    );
    expect(answers.map((res) => res.status).sort()).toEqual([204, 400]);
  });

  it("refuses an old link, an invented one, one for confirming, and an inactive account", async () => {
    const { token: confirming } = await signUp();
    const reset = (token: string) => post("reset-password", { token, password: NEW_PASSWORD });
    const token = await askReset();
    await age("1 hour");
    expect((await reset(token)).status).toBe(400);
    expect((await reset("x".repeat(43))).status).toBe(400);
    expect((await reset(confirming)).status).toBe(400);
    const fresh = await askReset();
    await pool.query("UPDATE users SET is_active = false WHERE email = 'ram@links.test'");
    expect((await reset(fresh)).status).toBe(400);
  });

  it("keeps the link when the new password is too short", async () => {
    await signUp();
    const token = await askReset();
    const short = await post("reset-password", { token, password: "short" });
    expect(short.body.error.code).toBe("VALIDATION_ERROR");
    expect(short.text).not.toContain(token);
    expect((await post("reset-password", { token, password: NEW_PASSWORD })).status).toBe(204);
  });

  it("lets someone in who guessed wrong too often before", async () => {
    await signUp();
    for (let i = 0; i < 10; i++) await login("ram@links.test", "wrong password");
    expect((await login("ram@links.test", PASSWORD)).status).toBe(429);
    await post("reset-password", { token: await askReset(), password: NEW_PASSWORD });
    expect((await login("ram@links.test", NEW_PASSWORD)).status).toBe(200);
  });

  it("sends at most 5 emails an hour to one address", async () => {
    for (let i = 0; i < 5; i++) expect((await post("forgot-password", { email: "flood@links.test" })).status).toBe(204);
    expect((await post("forgot-password", { email: "FLOOD@links.test" })).status).toBe(429);
  });
});
