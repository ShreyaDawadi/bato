import { expect, test } from "./fixtures.js";

test("all four parts of Bato work together", async ({ page, ui }) => {
  const health = await (await page.request.get("/api/v1/health")).json();
  expect(health).toMatchObject({
    status: "ok",
    services: { database: { status: "ok", postgisVersion: expect.any(String) }, aiService: { status: "ok" } },
  });
  await page.goto("/status");
  await expect(ui.heading("Status")).toBeVisible();
  await expect(ui.text("AI service (FastAPI)")).toBeVisible();
});

test("an unknown API path gets a plain 404", async ({ page }) => {
  const answer = await page.request.get("/api/v1/nothing-here");
  expect(answer.status()).toBe(404);
  expect((await answer.json()).error.code).toBe("NOT_FOUND");
});
