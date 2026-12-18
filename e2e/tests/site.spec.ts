import { expect, test } from "./fixtures.js";

test("an unknown address gets a helpful page", async ({ page, ui }) => {
  const response = await page.goto("/nothing-here");
  expect(response!.status()).toBe(404);
  await expect(page).toHaveTitle("Page not found · Bato");
  await ui.link("See all routes").click();
  await expect(ui.heading("Routes")).toBeVisible();
});

test("a page that crashes can be tried again", async ({ browser, baseURL }) => {
  // Its own page, because a crash is meant to be reported in the console.
  const page = await browser.newPage({ baseURL });
  let broken = true;
  await page.route("**/api/v1/routes/1", (route) => {
    const details = {
      id: "1", routeName: "Repaired", routeCode: null, directionLabel: "A to B", reverseRouteId: null,
      verificationStatus: "verified", lastVerifiedAt: null, vehicleType: { code: "bus", nameEn: "Bus", nameNe: "बस" }, stops: [],
    };
    return route.fulfill({ json: { route: broken ? { id: "1" } : details, ...(broken ? { id: "1" } : details) } });
  });
  await page.goto("/routes/1");
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  broken = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Repaired" })).toBeVisible();
  await page.close();
});

test("every page credits OpenStreetMap, as its license asks", async ({ page }) => {
  await page.goto("/routes");
  await expect(page.getByRole("link", { name: "OpenStreetMap contributors" })).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
});

test("icons and the link preview exist", async ({ page }) => {
  await page.goto("/");
  const address = async (selector: string, attribute: string) =>
    new URL((await page.locator(selector).first().getAttribute(attribute))!, page.url());
  const manifest = await address("link[rel=manifest]", "href");
  const { icons } = await (await page.request.get(manifest.pathname)).json();
  expect(icons).toHaveLength(3);
  const images = [
    await address("link[rel=icon]", "href"),
    await address("link[rel=apple-touch-icon]", "href"),
    await address("meta[property='og:image']", "content"),
    ...icons.map((icon: { src: string }) => new URL(icon.src, page.url())),
  ];
  for (const { pathname, search } of images) {
    const response = await page.request.get(pathname + search);
    expect(response.status(), pathname).toBe(200);
    expect(response.headers()["content-type"], pathname).toMatch(/^image\//);
  }
});
