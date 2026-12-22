import { value } from "./database.js";
import { expect, test, type Ui } from "./fixtures.js";

// Other tests add routes at the same time, so these look only at "demo" ones.
const cards = (ui: Ui) => ui.all("main a[href^='/routes/']");
const expectStops = (ui: Ui, letters: string) =>
  expect(ui.all("ol > li p.font-medium")).toHaveText([...letters].map((letter) => new RegExp(`^Demo Stop ${letter}`)));

test("find routes by name and vehicle", async ({ page, ui }) => {
  await page.goto("/");
  await ui.nav("Routes").click();
  const requests = ui.count("GET", /\/api\/v1\/routes\?/);
  const name = ui.field("Route name or number");
  await name.pressSequentially("demo", { delay: 40 });
  await expect(ui.text("4 routes.")).toBeVisible();
  expect(requests.total, "requests while typing").toBeLessThanOrEqual(3);
  await expect(page).toHaveURL("/routes?q=demo");
  await expect(name).toBeFocused();
  await expect(cards(ui)).toHaveCount(4);
  await expect(cards(ui).first()).toContainText("Demo Stop A to Demo Stop A · 4 stops");
  await expect(ui.text("DEMO-4")).toHaveCount(0); // inactive

  await name.fill("demo line 1");
  await expect(ui.text("2 routes.")).toBeVisible();
  await ui.field("Vehicle").selectOption("tempo");
  await expect(ui.text("No route found.")).toBeVisible();
  await name.fill("demo");
  await expect(ui.text("1 route.")).toBeVisible();
  await expect(cards(ui).first()).toContainText("Safa Tempo");
  await page.reload();
  await expect(ui.text("1 route.")).toBeVisible();
  await expect(ui.field("Vehicle")).toHaveValue("tempo");
  await cards(ui).first().click();
  await expect(ui.heading("Demo Circular")).toBeVisible();
  await page.goBack();
  await expect(ui.text("1 route.")).toBeVisible();
  await expect(page).toHaveURL("/routes?q=demo&vehicle=tempo");

  await page.goto("/routes?vehicle=spaceship&q=%25");
  await expect(ui.text("No route found.")).toBeVisible();
  await expect(ui.field("Vehicle")).toHaveValue("");
  await expect(name).toHaveValue("%");
});

test("one route, its return route and a circular one", async ({ page, ui }) => {
  await page.goto("/routes?q=demo-1");
  await cards(ui).filter({ hasText: "Direction: A to E" }).click();
  await expect(ui.heading("Demo Line 1")).toBeVisible();
  await expectStops(ui, "ABCDE");
  await expect(ui.text("Demonstration data.")).toBeVisible();
  await expect(ui.nav("Routes")).toHaveAttribute("aria-current", "page");

  await ui.link("See the return route").click();
  await expect(ui.text("Direction: E to A")).toBeVisible();
  await expectStops(ui, "EDCBA");
  const id = page.url().split("/").pop();
  await expect(ui.link("Report a mistake")).toHaveAttribute("href", `/suggestions?type=wrong_route&route=${id}`);
  await ui.link("All routes").click();
  await expect(page).toHaveURL("/routes");

  await cards(ui).filter({ hasText: "Demo Circular" }).click();
  await expect(ui.heading("Demo Circular")).toBeVisible();
  await expectStops(ui, "AFGA");
  await expect(ui.link("See the return route")).toHaveCount(0);
});

test("journey results lead to the route", async ({ page, ui }) => {
  await page.goto("/");
  await ui.choose("From", "Demo Stop B");
  await ui.choose("To", "Demo Stop G");
  await ui.button("Find journeys").click();
  await ui.link(/^Demo Line 2$/).click();
  await expect(page).toHaveURL(/\/routes\/\d+$/);
  await expect(ui.heading("Demo Line 2")).toBeVisible();
  await expectStops(ui, "FCG");
});

test("unknown routes and failed requests", async ({ page, ui }) => {
  for (const id of ["99999999", "abc", "..%2Fauth%2Fme"]) {
    await page.goto(`/routes/${id}`);
    await expect(ui.heading("Route not found")).toBeVisible();
  }
  const id = await value("SELECT id FROM routes WHERE direction_label = 'E to A' AND verification_status = 'demo'");
  await page.route("**/api/v1/routes/*", (route) => route.fulfill({ status: 500, body: "Error" }));
  await page.goto(`/routes/${id}`);
  await expect(ui.text("This route could not be loaded.")).toBeVisible();
  await page.unroute("**/api/v1/routes/*");
  await ui.button("Try again").click();
  await expect(ui.text("Direction: E to A")).toBeVisible();

  await page.route("**/api/v1/routes?*", (route) => route.fulfill({ status: 500, body: "Error" }));
  await page.goto("/routes?q=demo");
  await expect(ui.text("The routes could not be loaded.")).toBeVisible();
  await page.unroute("**/api/v1/routes?*");
  await ui.button("Try again").click();
  await expect(ui.text("4 routes.")).toBeVisible();
});

test("a long list is shown in parts", async ({ page, ui }) => {
  await page.route("**/api/v1/routes?*", (route) => {
    const offset = Number(new URL(route.request().url()).searchParams.get("offset"));
    const routes = Array.from({ length: Math.min(20, 45 - offset) }, (_, index) => {
      const number = offset + index + 1;
      const end = number === 1 ? null : "S";
      return {
        id: String(number), routeName: `Long ${number}`, routeCode: null, directionLabel: "X to Y",
        verificationStatus: "verified", vehicleType: { code: "bus", nameEn: "Bus", nameNe: "बस" },
        totalStops: end ? 1 : 0, firstStop: end, lastStop: end, firstStopNe: null, lastStopNe: null,
      };
    });
    return route.fulfill({ json: { total: 45, limit: 20, offset, routes } });
  });
  await page.goto("/routes");
  await expect(cards(ui).first()).toContainText("No stops recorded yet");
  await ui.button("Show more").click();
  await expect(cards(ui)).toHaveCount(40);
  await ui.button("Show more").click();
  await expect(cards(ui)).toHaveCount(45);
  await expect(ui.button("Show more")).toHaveCount(0);
});

test("header and pages fit on small phones", async ({ page, ui }) => {
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    for (const path of ["/routes", "/", "/login"]) {
      await page.goto(path);
      await expect(ui.nav("Log in")).toBeVisible();
      await ui.expectNoSidewaysScroll();
    }
    if (width === 375) {
      const header = await page.locator("header").boundingBox();
      expect(header!.height, "header on one line").toBeLessThan(80);
    }
  }
});
