import { query, value } from "./database.js";
import { expect, test, type Ui } from "./fixtures.js";

const ROWS = "fieldset ol > li";
const expectOrder = (ui: Ui, letters: string) =>
  expect(ui.all(ROWS).locator("span.flex-1")).toHaveText([...letters].map((letter) => new RegExp(`^E2E Halt ${letter}`)));
const addStop = (ui: Ui, letter: string) => ui.choose("Add a stop", `E2E Halt ${letter}`);
const routeRow = async (direction: string) =>
  (
    await query(
      `SELECT (SELECT string_agg(right(s.name, 1), '' ORDER BY rs.stop_order)
               FROM route_stops rs JOIN stops s ON s.id = rs.stop_id WHERE rs.route_id = r.id) AS stops,
              r.is_active AS "isActive", r.verification_status AS status, back.direction_label AS reverse
       FROM routes r LEFT JOIN routes back ON back.id = r.reverse_route_id
       WHERE r.route_name = 'E2E Line' AND r.direction_label = $1`,
      [direction],
    )
  )[0];
const countRoutes = () => value("SELECT count(*) FROM routes WHERE route_name ILIKE 'e2e line%'");

/** A saved route. Returns its id. */
async function insertRoute(direction: string, letters: string): Promise<string> {
  const id = await value(
    `INSERT INTO routes (route_name, route_code, vehicle_type_id, direction_label)
     SELECT 'E2E Line', 'E1', id, $1 FROM vehicle_types WHERE code = 'microbus' RETURNING id`,
    [direction],
  );
  await query(
    `INSERT INTO route_stops (route_id, stop_id, stop_order)
     SELECT $1, s.id, position FROM unnest($2::text[]) WITH ORDINALITY AS l (letter, position)
     JOIN stops s ON s.name = 'E2E Halt ' || letter`,
    [id, [...letters]],
  );
  return id!;
}

test.beforeEach(async ({ signIn }) => {
  await query("DELETE FROM routes WHERE route_name ILIKE 'e2e line%'");
  await query("DELETE FROM stops WHERE name LIKE 'E2E Halt%'");
  await query("INSERT INTO stops (name) SELECT 'E2E Halt ' || letter FROM unnest('{A,B,C,D}'::text[]) letter");
  await signIn("admin");
});

test("add a route and put its stops in order", async ({ page, ui }) => {
  await page.goto("/admin");
  await ui.link("Routes").click();
  await expect(ui.link("Demo Inactive Line")).toContainText("Hidden");
  await expect(ui.link("Demo Circular")).toContainText("No return route");
  await ui.link("Add a route").click();
  await ui.button("Add route").click();
  for (const message of ["Write the name of the route.", "Write where this bus goes.", "Add at least two stops"]) {
    await expect(ui.text(message)).toBeVisible();
  }
  await expect(ui.field("Route name")).toBeFocused();
  await ui.field("Route name").fill("E2E Line");
  await ui.field("Route number").fill("E1");
  await ui.field("Direction").fill("A to D");
  await ui.field("Vehicle").selectOption("microbus");

  await ui.choose("Add a stop", "Demo Stop A");
  await expect(ui.text("Demonstration stops are invented")).toBeVisible();
  await expect(ui.all(ROWS)).toHaveCount(0);

  await addStop(ui, "A");
  await addStop(ui, "D");
  await expectOrder(ui, "AD");
  await expect(ui.field("Add a stop")).toHaveValue("");
  await ui.field("Where?").selectOption({ label: "After 1. E2E Halt A" });
  await addStop(ui, "B");
  await addStop(ui, "C"); // goes after the one just added
  await expectOrder(ui, "ABCD");

  // Moving keeps the focus on the same button, so Enter moves it again.
  await ui.button("Move E2E Halt C up").click();
  await expectOrder(ui, "ACBD");
  await expect(ui.button("Move E2E Halt C up")).toBeFocused();
  await page.keyboard.press("Enter");
  await expectOrder(ui, "CABD");
  await expect(ui.button("Move E2E Halt C up")).toBeFocused();
  await page.keyboard.press("Enter"); // already first, so nothing happens
  await expectOrder(ui, "CABD");
  await ui.button("Move E2E Halt C down").click();
  await ui.button("Move E2E Halt C down").click();
  await ui.button("Remove E2E Halt B").click();
  await expectOrder(ui, "ACD");

  await ui.field("Where?").selectOption("start");
  await addStop(ui, "A");
  await ui.button("Add route").click();
  await expect(ui.text("E2E Halt A is listed twice in a row.")).toBeVisible();
  await ui.button("Remove E2E Halt A").click();
  await ui.field("Add a stop").fill("e2e ha");
  await ui.button("Add route").click();
  await expect(ui.text("Choose a stop from the list, or empty")).toBeVisible();
  await ui.field("Add a stop").fill("");
  await ui.field("Where?").selectOption({ label: "After 1. E2E Halt A" });
  await addStop(ui, "B");

  const saves = ui.count("POST", /\/admin\/routes$/);
  await ui.doubleClick(ui.button("Add route"));
  await expect(ui.link("add its return route")).toBeVisible();
  expect(saves.total).toBe(1);
  expect(await routeRow("A to D")).toEqual({ stops: "ABCD", isActive: true, status: "unverified", reverse: null });
  await expect(ui.field("Route name")).toHaveValue("");
  await expect(ui.all(ROWS)).toHaveCount(0);

  await page.goto("/");
  await ui.choose("From", "E2E Halt A");
  await ui.choose("To", "E2E Halt C");
  await ui.button("Find journeys").click();
  await expect(ui.link(/^E2E Line$/)).toBeVisible();
});

test("add the return route", async ({ page, ui }) => {
  const id = await insertRoute("A to D", "ABCD");
  await page.goto(`/admin/routes/${id}`);
  await ui.link("Add the return route").click();
  await expect(ui.text("in the opposite order")).toBeVisible();
  await expectOrder(ui, "DCBA");
  await expect(ui.field("Direction")).toHaveValue("E2E Halt D to E2E Halt A");
  await expect(ui.field("Route number")).toHaveValue("E1");
  await expect(ui.field("Vehicle")).toHaveValue("microbus");
  await expect(ui.field("Return route (optional)")).toHaveValue("E2E Line (A to D)");
  await ui.field("Direction").fill("D to A");
  await ui.button("Add route").click();
  await expect(page).toHaveURL("/admin/routes/new");
  await expect(ui.text("E2E Line (D to A)")).toBeVisible();
  await expect(ui.field("Route name")).toHaveValue("");
  await expect(ui.link("add its return route")).toHaveCount(0);
  expect(await routeRow("D to A")).toMatchObject({ stops: "DCBA", reverse: "A to D" });
  expect(await routeRow("A to D")).toMatchObject({ stops: "ABCD", reverse: "D to A" });

  // A route that is already someone's return route.
  await ui.field("Route name").fill("E2E Line 3");
  await ui.field("Direction").fill("X to Y");
  await addStop(ui, "A");
  await addStop(ui, "B");
  await ui.field("Return route (optional)").fill("e2e line");
  await ui.option(/D to A/).click();
  await ui.button("Add route").click();
  await expect(ui.text("already belongs to another route")).toBeVisible();
  expect(await countRoutes()).toBe("2");
});

test("the same route twice is a question", async ({ page, ui }) => {
  await insertRoute("A to D", "ABCD");
  await page.goto("/admin/routes/new");
  await ui.field("Route name").fill("e2e line");
  await ui.field("Direction").fill("a to d");
  await ui.field("Vehicle").selectOption("microbus");
  await addStop(ui, "A");
  await addStop(ui, "B");
  await ui.button("Add route").click();
  await expect(ui.text("Another route already has this name")).toBeVisible();
  expect(await countRoutes()).toBe("1");
  await ui.button("It is a different route, save it").click();
  await expect(ui.link("add its return route")).toBeVisible();
  expect(await countRoutes()).toBe("2");
});

test("change and hide a route", async ({ page, ui }) => {
  const [out, back] = [await insertRoute("A to D", "ABCD"), await insertRoute("D to A", "DCBA")];
  await query("UPDATE routes SET reverse_route_id = CASE id WHEN $1 THEN $2::bigint ELSE $1::bigint END WHERE id IN ($1, $2)", [out, back]);
  await page.goto("/admin/routes");
  await ui.field("Route name or number").fill("e2e line");
  await expect(ui.text(/^2 routes$/)).toBeVisible();
  await ui.link("Direction: A to D").click();
  await expectOrder(ui, "ABCD");
  await expect(ui.field("Return route (optional)")).toHaveValue("E2E Line (D to A)");

  await ui.button("Remove E2E Halt B").click();
  await ui.field("How sure are we?").selectOption("verified");
  await ui.button("Save changes").click();
  await expect(ui.text("Saved.")).toBeVisible();
  expect(await routeRow("A to D")).toEqual({ stops: "ACD", isActive: true, status: "verified", reverse: "D to A" });
  await expect(ui.link("See the public page")).toBeVisible();
  await ui.field("Show this route to the public").uncheck();
  await ui.button("Save changes").click();
  await expect(ui.text("Saved.")).toBeVisible();
  expect(await routeRow("A to D")).toMatchObject({ isActive: false });
  await expect(ui.link("See the public page")).toHaveCount(0);

  // Another admin saves something in the meantime.
  await query("UPDATE routes SET route_code = 'OTHER' WHERE id = $1", [out]);
  await ui.field("Direction").fill("Late");
  await ui.button("Save changes").click();
  await expect(ui.text("Someone else changed this route")).toBeVisible();
  await expect(ui.field("Direction")).toHaveValue("Late");
  expect(await routeRow("Late")).toBeUndefined();
  await ui.button("Discard my changes and load the new version").click();
  await expect(ui.field("Route number")).toHaveValue("OTHER");
  await expect(ui.field("Direction")).toHaveValue("A to D");

  await page.route("**/admin/routes/*", (route) =>
    route.request().method() === "PUT" ? route.fulfill({ status: 500, body: "Error" }) : route.continue(),
  );
  await ui.button("Remove E2E Halt C").click();
  await ui.button("Save changes").click();
  await expect(ui.text("The route could not be saved.")).toBeVisible();
  await expectOrder(ui, "AD");
  await page.unroute("**/admin/routes/*");

  await ui.field("Return route (optional)").fill("");
  await ui.button("Save changes").click();
  await expect(ui.text("Saved.")).toBeVisible();
  expect(await routeRow("A to D")).toMatchObject({ stops: "AD", reverse: null });
  expect(await routeRow("D to A")).toMatchObject({ reverse: null });
  await expect(ui.link("Add the return route")).toBeVisible();
});

test("demo routes, unknown routes and phones", async ({ page, ui }) => {
  const demo = await value("SELECT id FROM routes WHERE route_code = 'DEMO-3'");
  await page.goto(`/admin/routes/${demo}`);
  await expect(ui.text("cannot be edited")).toBeVisible();
  await expect(ui.all("form")).toHaveCount(0);
  for (const path of ["99999999", "abc", "new?return=99999999"]) {
    await page.goto(`/admin/routes/${path}`);
    await expect(ui.text("This route does not exist.")).toBeVisible();
  }
  const id = await insertRoute("A to D", "ABCD");
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/admin/routes");
    await expect(ui.link("Demo Circular")).toBeVisible();
    await ui.expectNoSidewaysScroll();
    await page.goto(`/admin/routes/${id}`);
    await expect(ui.button("Save changes")).toBeVisible();
    await ui.expectNoSidewaysScroll();
  }
});
