/** Who a request counts for in the limits per address. */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { loginAccountLimit } from "../../src/middleware/authRateLimits.js";

const app = createApp();
const SECRET = env.PROXY_SECRET!;
const EMAIL = "nobody@visitor.test";
const login = (headers: Record<string, string>) =>
  request(app).post("/api/v1/auth/login").set("Origin", "http://localhost:3000").set(headers)
    .send({ email: EMAIL, password: "wrong password" });
const visitor = (address: string, secret = SECRET) => ({
  "x-bato-visitor-address": address, "x-bato-proxy-secret": secret,
});
/** Uses up the 10 wrong passwords. */
const exhaust = async (headers: Record<string, string>) => {
  for (let i = 0; i < 10; i++) expect((await login(headers)).status).toBe(401);
  expect((await login(headers)).status).toBe(429);
};

beforeEach(() => {
  for (const key of ["203.0.113.1", "203.0.113.2", "127.0.0.1", "2001:db8:1::/56", "2001:db8:2::/56"]) {
    loginAccountLimit.resetKey(`${key}|${EMAIL}`);
  }
});
afterAll(() => pool.end());

describe("limits per address", () => {
  it("count each visitor of the website separately", async () => {
    await exhaust(visitor("203.0.113.1"));
    expect((await login(visitor("203.0.113.2"))).status).toBe(401);
  });

  it("cannot be avoided by inventing addresses without the secret", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let i = 1; i <= 10; i++) await login(visitor(`198.51.100.${i}`, i % 2 ? "" : "a wrong secret, long enough"));
    expect((await login(visitor("198.51.100.99", ""))).status).toBe(429);
    expect((await login({ "x-forwarded-for": "198.51.100.98" })).status).toBe(429);
    expect(console.warn).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
    // The visitors who really come through the website are not affected.
    expect((await login(visitor("203.0.113.1"))).status).toBe(401);
  });

  it("ignore something that is not an address", async () => {
    for (let i = 0; i < 10; i++) await login(visitor(`made-up-${i}`));
    expect((await login(visitor("made-up-again"))).status).toBe(429);
  });

  it("treat one IPv6 connection as one visitor", async () => {
    await exhaust(visitor("2001:db8:1::1"));
    expect((await login(visitor("2001:db8:1::ffff"))).status).toBe(429);
    expect((await login(visitor("2001:db8:2::1"))).status).toBe(401);
  });
});
