import { query, stopId } from "./database.js";
import { expect, test } from "./fixtures.js";

// Only here: the other tests intercept requests, which a service worker would answer.
test.use({
  serviceWorkers: "allow",
  // Offline, Next.js cannot fetch the next page in the background and loads it
  // normally instead; the service worker then answers. WebKit also cannot open a
  // connection ahead of time.
  expectedConsole: new RegExp(
    [
      String.raw`^Failed to fetch RSC payload [^]* Falling back to browser navigation`,
      String.raw`^Failed to preconnect to http://localhost:3100/\. Error: WebKit encountered an internal error$`,
    ].join("|"),
  ),
});

const stored = (page: import("@playwright/test").Page) =>
  page.evaluate(async () => {
    const names = await caches.keys();
    if (!names.includes("bato-data")) return null;
    return (await (await caches.open("bato-data")).keys()).map((request) => new URL(request.url).pathname);
  });

test("saved journeys work without a connection, until you log out", async ({ page, context, ui, signIn }) => {
  const { id } = await signIn();
  const [b, g] = [await stopId("Demo Stop B"), await stopId("Demo Stop G")];
  await query("INSERT INTO saved_journeys (user_id, from_stop_id, to_stop_id) VALUES ($1, $2, $3)", [id, b, g]);

  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now the service worker answers, and keeps the saved journeys
  await expect(ui.link("Demo Stop B to Demo Stop G")).toBeVisible();
  await expect.poll(() => stored(page)).toEqual(expect.arrayContaining(["/api/v1/saved-journeys", "/api/v1/journeys"]));

  await context.setOffline(true);
  await page.reload();
  await expect(ui.text(/^You are offline\./)).toBeVisible();
  await expect(ui.text(/^Offline copy from/)).toBeVisible();
  // Never opened online: the results were kept in the background.
  await ui.link("Demo Stop B to Demo Stop G").click();
  await expect(ui.main).toContainText("Get off at");
  await expect(ui.main.getByText(/^Offline copy from/)).toBeVisible();

  // A page that is not on this device.
  await page.goto("/suggestions");
  await expect(ui.heading("You are offline")).toBeVisible();

  await context.setOffline(false);
  await page.goto("/account");
  await ui.button("Log out").click();
  await expect(ui.link("Log in").first()).toBeVisible();
  expect(await stored(page)).toBeNull();
});
