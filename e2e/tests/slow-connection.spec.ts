import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.js";

/** Opens a page whose scripts do not arrive until the returned function is called. */
async function openSlowly(page: Page, path: string): Promise<() => void> {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await arrived;
    await route.continue();
  });
  await page.goto(path, { waitUntil: "commit" });
  return arrive;
}

test("a stop typed before the page is ready is still searched", async ({ page, ui }) => {
  const arrive = await openSlowly(page, "/");
  await ui.field("From").fill("demo stop b");
  arrive();
  await expect(ui.option(/Demo Stop B/)).toBeVisible();
  await expect(ui.field("From")).toHaveValue("demo stop b");
  await ui.option(/Demo Stop B/).click();
  await ui.choose("To", "Demo Stop G");
  await ui.button("Find journeys").click();
  await expect(ui.heading("Demo Stop B to Demo Stop G")).toBeVisible();
});

test("a question typed before the page is ready is still answered", async ({ page, ui }) => {
  const arrive = await openSlowly(page, "/");
  await ui.field("Where do you want to go?").fill("Demo Stop B to Demo Stop G");
  arrive();
  // The header shows this once the scripts run.
  await expect(ui.nav("Log in")).toBeVisible();
  await ui.button("Ask").click();
  await expect(ui.heading("Demo Stop B to Demo Stop G")).toBeVisible();
});
