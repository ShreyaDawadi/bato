import { query, stopId, value } from "./database.js";
import { expect, test } from "./fixtures.js";

test("a route on the map", async ({ page, ui }) => {
  const tiles = ui.count("GET", /tile\.openstreetmap\.org/);
  const route = await value("SELECT id FROM routes WHERE direction_label = 'A to E' AND verification_status = 'demo'");
  await page.goto(`/routes/${route}`);
  const map = ui.main.getByRole("region", { name: "Map of Demo Line 1" });
  await expect(map.locator(".map-label")).toHaveText(["End", "Start"]);
  // The route runs from west to east.
  const [end, start] = await map.locator(".map-label").evaluateAll((all) => all.map((one) => one.getBoundingClientRect().x));
  expect(start!).toBeLessThan(end!);
  expect(tiles.total).toBeGreaterThan(0);

  const middle = map.locator("path.stroke-secondary.fill-surface").nth(2);
  await middle.hover();
  await expect(map.getByRole("tooltip")).toHaveText("Demo Stop C");
  await expect(ui.link("OpenStreetMap contributors")).toBeVisible();

  const circular = await value("SELECT id FROM routes WHERE route_name = 'Demo Circular'");
  await page.goto(`/routes/${circular}`);
  await expect(ui.all(".map-label")).toHaveText(["Start and end"]);
});

test("a journey on the map, only when asked", async ({ page, ui }) => {
  const tiles = ui.count("GET", /tile\.openstreetmap\.org/);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(`/journeys?from=${await stopId("Demo Stop B")}&to=${await stopId("Demo Stop G")}`);
  await expect(ui.button("Show on a map")).toHaveAttribute("aria-expanded", "false");
  expect(tiles.total).toBe(0);
  await ui.button("Show on a map").click();
  const map = ui.main.getByRole("region", { name: "Map from Demo Stop B to Demo Stop G" });
  await expect(map.locator(".map-label")).toHaveCount(2);
  await expect(map.locator("path.stroke-accent").first()).toBeVisible(); // the change of bus
  await ui.expectNoSidewaysScroll();
  await ui.button("Hide map").click();
  await expect(map).toHaveCount(0);
});

test("unknown positions, and a name that looks like HTML", async ({ page, ui, browserName }) => {
  const prefix = `E2E Map ${browserName}`;
  const clean = async () => {
    await query("DELETE FROM routes WHERE route_name = $1", [prefix]);
    await query("DELETE FROM stops WHERE name LIKE $1", [`${prefix}%`]);
  };
  await clean();
  const route = await value(
    "INSERT INTO routes (route_name, vehicle_type_id, direction_label) VALUES ($1, 1, 'There') RETURNING id",
    [prefix],
  );
  const name = `${prefix} <b>bold</b>`;
  const stops = [
    await value("INSERT INTO stops (name, location) VALUES ($1, ST_MakePoint(85.15, 27.52)::geography) RETURNING id", [name]),
    await value("INSERT INTO stops (name) VALUES ($1) RETURNING id", [`${prefix} lost`]),
  ];
  for (const [index, stop] of stops.entries()) {
    await query("INSERT INTO route_stops (route_id, stop_id, stop_order) VALUES ($1, $2, $3)", [route, stop, index + 1]);
  }
  await page.goto(`/routes/${route}`);
  await expect(ui.all(".map-label")).toHaveText(["Start"]);
  await expect(ui.text("1 stop is missing")).toBeVisible();
  await ui.all("path.stroke-primary").hover();
  await expect(page.getByRole("tooltip")).toHaveText(name);

  await query("UPDATE stops SET location = NULL WHERE id = $1", [stops[0]]);
  await page.reload();
  await expect(ui.text("The positions of these stops are not known yet.")).toBeVisible();
  await expect(ui.all(".map-label")).toHaveCount(0);
  await clean();
});
