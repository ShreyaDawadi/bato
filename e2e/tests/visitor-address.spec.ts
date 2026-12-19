import { expect, test } from "./fixtures.js";

// Nothing stands in front of the website here, so a test can play the part of
// the host, which sets x-forwarded-for, and be several visitors.
test("one visitor's wrong passwords do not lock out another", async ({ request, baseURL, browserName }) => {
  const email = `nobody-${browserName}-${Date.now()}@e2e.test`;
  const login = async (address: string, extra: Record<string, string> = {}) =>
    (
      await request.post("/api/v1/auth/login", {
        headers: { origin: baseURL!, "x-forwarded-for": address, ...extra },
        data: { email, password: "wrong password" },
      })
    ).status();
  for (let i = 0; i < 10; i++) expect(await login("203.0.113.10")).toBe(401);
  expect(await login("203.0.113.10")).toBe(429);
  // The visitor cannot pass as somebody else with the website's own header.
  expect(await login("203.0.113.10", { "x-bato-visitor-address": "203.0.113.12" })).toBe(429);
  expect(await login("203.0.113.11")).toBe(401);
});
