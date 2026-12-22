import { query, value } from "./database.js";
import { expect, test } from "./fixtures.js";

/** Its own stops and routes, so that no other test finds them. */
test("a journey with two changes", async ({ page, ui, browserName }) => {
  const prefix = `E2E Chain ${browserName}`;
  const clean = async () => {
    await query("DELETE FROM routes WHERE route_name = $1", [prefix]);
    await query("DELETE FROM stops WHERE name LIKE $1", [`${prefix}%`]);
  };
  await clean();
  const stops: string[] = [];
  for (const letter of "WXYZ") {
    stops.push((await value("INSERT INTO stops (name) VALUES ($1) RETURNING id", [`${prefix} ${letter}`]))!);
  }
  for (const [index, code] of ["C1", "C2", "C3"].entries()) {
    const route = await value(
      "INSERT INTO routes (route_name, route_code, vehicle_type_id, direction_label) VALUES ($1, $2, 1, 'Onward') RETURNING id",
      [prefix, code],
    );
    for (const [order, stop] of [stops[index], stops[index + 1]].entries()) {
      await query("INSERT INTO route_stops (route_id, stop_id, stop_order) VALUES ($1, $2, $3)", [route, stop, order + 1]);
    }
  }

  await page.goto(`/journeys?from=${stops[0]}&to=${stops[3]}`);
  await expect(ui.text("1 journey found")).toBeVisible();
  await expect(ui.main).toContainText("2 changes");
  await expect(ui.main).toContainText(new RegExp(`Change buses at\\s*${prefix} X`));
  await expect(ui.main).toContainText(new RegExp(`Change buses at\\s*${prefix} Y`));
  await clean();
});
