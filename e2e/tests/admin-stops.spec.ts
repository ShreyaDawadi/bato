import { query, stopId, value } from "./database.js";
import { expect, test } from "./fixtures.js";

const stopRow = async (name: string) =>
  (
    await query(
      `SELECT name_ne AS "nameNe", area, landmark, verification_status AS status, is_active AS "isActive",
              ST_Y(location::geometry) AS latitude, ST_X(location::geometry) AS longitude,
              (SELECT string_agg(alias || ' ' || language, ',') FROM stop_aliases a WHERE a.stop_id = s.id) AS aliases
       FROM stops s WHERE name = $1`,
      [name],
    )
  )[0];

test.beforeEach(async () => {
  await query("DELETE FROM routes WHERE route_name = 'E2E Stop Test Line'");
  await query("DELETE FROM stops WHERE name ILIKE 'e2e chowk%'");
});

test("add a stop", async ({ page, ui, signIn }) => {
  await signIn("admin");
  await page.goto("/admin");
  await ui.link("Stops").click();
  await expect(ui.link("Stops")).toHaveAttribute("aria-current", "page");
  await ui.link("Add a stop").click();
  await ui.button("Add stop").click();
  await expect(ui.text("Write the name of the stop.")).toBeVisible();
  await expect(ui.field("Name")).toBeFocused();

  await ui.field("Name").fill("E2E Chowk");
  await ui.field("Nepali name").fill("परीक्षण चोक");
  await ui.field("Area").fill("Test Area");
  for (const wrong of ["85.3, 27.7", "here", "27.7"]) {
    await ui.field("Location").fill(wrong);
    await ui.button("Add stop").click();
    await expect(ui.text("Write two numbers inside Kathmandu Valley")).toBeVisible();
  }
  await ui.field("Location").fill("27.70123, 85.31543");
  await expect(ui.link("Check this place on a map")).toHaveAttribute("href", /mlat=27\.70123&mlon=85\.31543/);

  await ui.button("Add another name").click();
  await ui.field("Other name 1").fill("E2E Chok");
  await ui.field("Language of other name 1").selectOption("ne-Latn");
  await ui.button("Add another name").click();
  await ui.field("Other name 2").fill("Wrong");
  await ui.button("Add another name").click(); // stays empty and is ignored
  await ui.button("Remove other name 2").click();
  await expect(ui.button("Add another name")).toBeFocused();

  const saves = ui.count("POST", /\/admin\/stops$/);
  await ui.doubleClick(ui.button("Add stop"));
  await expect(ui.text("or add another stop below")).toBeVisible();
  expect(saves.total).toBe(1);
  expect(await stopRow("E2E Chowk")).toEqual({
    nameNe: "परीक्षण चोक", area: "Test Area", landmark: null, status: "unverified", isActive: true,
    latitude: 27.70123, longitude: 85.31543, aliases: "E2E Chok ne-Latn",
  });
  await expect(ui.field("Name")).toHaveValue("");
  await expect(ui.field("Location")).toHaveValue("");
  await expect(ui.field("Name")).toBeFocused();

  // The same name is a question, not an error.
  await ui.field("Name").fill("e2e chowk");
  await ui.button("Add stop").click();
  await expect(ui.text("Another stop already has this name.")).toBeVisible();
  expect(await stopRow("e2e chowk")).toBeUndefined();
  await ui.button("It is a different place, save it").click();
  await expect(ui.field("Name")).toHaveValue("");
  expect(await stopRow("e2e chowk")).toBeDefined();
});

test("change and hide a stop", async ({ page, ui, signIn }) => {
  await signIn("admin");
  const [stop] = await query<{ id: string }>(
    `INSERT INTO stops (name, name_ne, location)
     VALUES ('E2E Chowk', 'परीक्षण चोक', ST_SetSRID(ST_MakePoint(85.31543, 27.70123), 4326)) RETURNING id`,
  );
  await query("INSERT INTO stop_aliases (stop_id, alias, language) VALUES ($1, 'E2E Chok', 'ne-Latn')", [stop!.id]);
  await query(
    `WITH line AS (
       INSERT INTO routes (route_name, vehicle_type_id, direction_label)
       VALUES ('E2E Stop Test Line', 1, 'A to B') RETURNING id)
     INSERT INTO route_stops (route_id, stop_id, stop_order) SELECT id, $1, 1 FROM line`,
    [stop!.id],
  );
  await page.goto("/admin/stops");
  await ui.field("Stop name").fill("e2e chok");
  await expect(ui.text(/^1 stop$/)).toBeVisible();
  await ui.link("E2E Chowk").click();
  await expect(ui.field("Location")).toHaveValue("27.70123, 85.31543");
  await expect(ui.field("Nepali name")).toHaveValue("परीक्षण चोक");
  await expect(ui.field("Other name 1")).toHaveValue("E2E Chok");

  await ui.field("Area").fill("New Area");
  await ui.field("How sure are we?").selectOption("verified");
  await ui.button("Save changes").click();
  await expect(ui.text("Saved.")).toBeVisible();
  expect(await stopRow("E2E Chowk")).toMatchObject({ area: "New Area", status: "verified", isActive: true });
  expect(await value("SELECT last_verified_at > now() - interval '5 minutes' FROM stops WHERE id = $1", [stop!.id])).toBe("true");

  await ui.field("Show this stop to the public").uncheck();
  await expect(ui.text("1 route uses this stop.")).toBeVisible();
  await ui.button("Save changes").click();
  await expect(ui.text("Saved.")).toBeVisible();
  expect(await stopRow("E2E Chowk")).toMatchObject({ isActive: false });

  // Another admin saves something in the meantime.
  await query("UPDATE stops SET landmark = 'Other admin' WHERE id = $1", [stop!.id]);
  await ui.field("Area").fill("Late change");
  await ui.button("Save changes").click();
  await expect(ui.text("Someone else changed this stop")).toBeVisible();
  await expect(ui.field("Area")).toHaveValue("Late change");
  expect(await stopRow("E2E Chowk")).toMatchObject({ area: "New Area", landmark: "Other admin" });
  await ui.button("Discard my changes and load the new version").click();
  await expect(ui.field("Landmark")).toHaveValue("Other admin");
  await expect(ui.field("Area")).toHaveValue("New Area");

  await page.route("**/admin/stops/*", (route) =>
    route.request().method() === "PUT" ? route.fulfill({ status: 500, body: "Error" }) : route.continue(),
  );
  await ui.field("Area").fill("Keep me");
  await ui.button("Save changes").click();
  await expect(ui.text("The stop could not be saved.")).toBeVisible();
  await expect(ui.field("Area")).toHaveValue("Keep me");
  await page.unroute("**/admin/stops/*");

  await ui.link("Stops").click();
  await ui.field("Show").selectOption("hidden");
  await ui.field("Stop name").fill("e2e chowk");
  await expect(ui.text(/^1 stop$/)).toBeVisible();
  await expect(ui.link("E2E Chowk")).toContainText("Hidden");
  await ui.field("Show").selectOption("community");
  await expect(ui.text("No stop found.")).toBeVisible();
});

test("demo stops, unknown stops, failures and phones", async ({ page, ui, signIn }) => {
  await signIn("admin");
  await page.goto(`/admin/stops/${await stopId("Demo Stop A")}`);
  await expect(ui.text("cannot be edited")).toBeVisible();
  await expect(ui.all("form")).toHaveCount(0);
  for (const id of ["99999999", "abc"]) {
    await page.goto(`/admin/stops/${id}`);
    await expect(ui.text("This stop does not exist.")).toBeVisible();
  }
  await page.route("**/api/v1/admin/stops?*", (route) => route.fulfill({ status: 500, body: "Error" }));
  await page.goto("/admin/stops");
  await expect(ui.text("The stops could not be loaded.")).toBeVisible();
  await page.unroute("**/api/v1/admin/stops?*");
  await ui.button("Try again").click();
  await expect(ui.link("Demo Stop A")).toBeVisible();

  const [stop] = await query<{ id: string }>("INSERT INTO stops (name) VALUES ('E2E Chowk') RETURNING id");
  await query("INSERT INTO stop_aliases (stop_id, alias, language) VALUES ($1, 'E2E Chok', 'ne-Latn')", [stop!.id]);
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/admin/stops");
    await expect(ui.link("Demo Stop A")).toBeVisible();
    await ui.expectNoSidewaysScroll();
    await page.goto(`/admin/stops/${stop!.id}`);
    await expect(ui.button("Save changes")).toBeVisible();
    await ui.expectNoSidewaysScroll();
  }
});
