import { query, value } from "./database.js";
import { expect, test } from "./fixtures.js";

test("a walk to the bus, between buses and to the destination", async ({ page, ui, browserName }) => {
  // Far from the demo stops, so that no other test finds these.
  const prefix = `E2E Walk ${browserName}`;
  await query("DELETE FROM routes WHERE route_name LIKE $1", [`${prefix}%`]);
  await query("DELETE FROM stops WHERE name LIKE $1", [`${prefix}%`]);
  const stop = (name: string, longitude: number) =>
    value(
      `INSERT INTO stops (name, location)
       VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography) RETURNING id`,
      [`${prefix} ${name}`, longitude, browserName === "webkit" ? 27.55 : 27.56],
    );
  const bus = async (name: string, stops: unknown[]) => {
    const id = await value(
      `INSERT INTO routes (route_name, vehicle_type_id, direction_label) VALUES ($1, 1, 'There') RETURNING id`,
      [`${prefix} ${name}`],
    );
    for (const [index, stopId] of stops.entries()) {
      await query("INSERT INTO route_stops (route_id, stop_id, stop_order) VALUES ($1, $2, $3)", [id, stopId, index + 1]);
    }
  };
  // 0.003 degrees are about 296 m here.
  const home = await stop("Home", 85.2);
  const one = [await stop("One", 85.203), await stop("Two", 85.22)];
  const other = [await stop("Three", 85.223), await stop("Four", 85.24)];
  const work = await stop("Work", 85.243);
  await bus("First", one);
  await bus("Second", other);

  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(`/journeys?from=${home}&to=${work}`);
  const card = ui.main.getByRole("article");
  await expect(card).toHaveCount(1);
  await expect(card.getByRole("heading")).toHaveText(/^1 change2 stops · 890 m on foot$/);
  await expect(card).toContainText(
    new RegExp(
      ["Start at", "Home", "Walk 300 m", "Get on at", "One", "First", "Get off at", "Two", "Walk 300 m",
        "Get on the next bus at", "Three", "Second", "Get off at", "Four", "Walk 300 m", "Arrive at", "Work"].join("[^]*"),
    ),
  );
  await expect(ui.text("does not know the footpaths")).toBeVisible();
  await ui.expectNoSidewaysScroll();

  await page.goto(`/journeys?from=${home}&to=${one[0]}`);
  await expect(card).toHaveCount(1);
  await expect(card.getByRole("heading")).toHaveText("Walk300 m on foot");
  await query("DELETE FROM routes WHERE route_name LIKE $1", [`${prefix}%`]);
  await query("DELETE FROM stops WHERE name LIKE $1", [`${prefix}%`]);
});
