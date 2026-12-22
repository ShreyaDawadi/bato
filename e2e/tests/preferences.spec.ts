/** The account page as a dashboard: preferences for emails and walking. */
import AxeBuilder from "@axe-core/playwright";
import { query, value } from "./database.js";
import { expect, newEmail, PASSWORD, test } from "./fixtures.js";
import { linkIn } from "./mailbox.js";

test("a shorter longest walk changes the journeys, also after a reload", async ({ page, ui, signIn, browserName }) => {
  // Far from the demo stops, so that no other test finds these. 0.003 degrees are about 296 m here.
  const prefix = `E2E Prefer ${browserName}`;
  await query("DELETE FROM routes WHERE route_name LIKE $1", [`${prefix}%`]);
  await query("DELETE FROM stops WHERE name LIKE $1", [`${prefix}%`]);
  const stop = (name: string, longitude: number) =>
    value(
      `INSERT INTO stops (name, location) VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography) RETURNING id`,
      [`${prefix} ${name}`, longitude, browserName === "webkit" ? 27.53 : 27.54],
    );
  const home = await stop("Home", 85.2);
  const [on, off] = [await stop("On", 85.203), await stop("Off", 85.22)];
  const route = await value(
    `INSERT INTO routes (route_name, vehicle_type_id, direction_label) VALUES ($1, 1, 'There') RETURNING id`,
    [`${prefix} Bus`],
  );
  await query("INSERT INTO route_stops (route_id, stop_id, stop_order) VALUES ($1, $2, 1), ($1, $3, 2)", [route, on, off]);

  await signIn();
  await page.goto("/account");
  for (const heading of ["Your account", "Preferences", "Your places", "Your activity"]) {
    await expect(ui.heading(heading)).toBeVisible();
  }
  await expect(ui.field("Longest walk")).toHaveValue("500");
  await page.goto(`/journeys?from=${home}&to=${off}`);
  await expect(ui.main.getByRole("article")).toHaveCount(1);
  await expect(ui.text(/as in your preferences/)).toHaveCount(0);

  await page.goto("/account");
  await ui.field("Longest walk").selectOption("200");
  await expect(ui.text("Saved.")).toBeVisible();
  await page.goto(`/journeys?from=${home}&to=${off}`);
  await expect(ui.text("No journey found")).toBeVisible();
  await expect(ui.text("Walks of at most 200 m, as in your preferences.")).toBeVisible();
  // Kept in this browser too, so the first search after a reload already uses it.
  const searches: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/v1/journeys")) searches.push(new URL(request.url()).search);
  });
  await page.reload();
  await expect(ui.text("No journey found")).toBeVisible();
  expect(searches).toEqual([`?from=${home}&to=${off}&maxWalk=200`]);

  await ui.link("Change").click();
  await ui.field("Longest walk").selectOption("500");
  await expect(ui.text("Saved.")).toBeVisible();
  await page.goto(`/journeys?from=${home}&to=${off}`);
  await expect(ui.main.getByRole("article")).toHaveCount(1);
});

test("emails come in the language of the sign-up page, or the one chosen", async ({ page, ui }) => {
  const email = newEmail();
  await page.goto("/ne/register");
  await ui.field("नाम").fill("Sita");
  await ui.field("इमेल").fill(email);
  await ui.field("पासवर्ड").fill(PASSWORD);
  await ui.button("खाता बनाउनुहोस्").click();
  await expect(page).toHaveURL(/\/ne$/);
  const link = await linkIn(email, /^बाटोका लागि आफ्नो इमेल पुष्टि गर्नुहोस्$/);
  expect(new URL(link).pathname).toBe("/ne/verify-email");

  await page.goto("/ne/account");
  await expect(ui.field("इमेलको भाषा")).toHaveValue("ne");
  await ui.field("इमेलको भाषा").selectOption("en");
  await expect(ui.text("सुरक्षित भयो।")).toBeVisible();
  expect(await value("SELECT language FROM users WHERE email = $1", [email])).toBe("en");
  await ui.field("सबैभन्दा लामो पैदल दूरी").selectOption("0");
  await expect(ui.field("सबैभन्दा लामो पैदल दूरी")).toHaveValue("0");
  await expect(ui.text("सुरक्षित भयो।")).toBeVisible();
});

test("the dashboard is accessible, fits a phone and explains a failed change", async ({ page, ui, signIn }) => {
  await signIn();
  await page.setViewportSize({ width: 375, height: 740 });
  for (const path of ["/account", "/ne/account"]) {
    await page.goto(path);
    await expect(ui.main.locator("select")).toHaveCount(3);
    await ui.expectNoSidewaysScroll();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect.soft(violations.flatMap(({ id, nodes }) => nodes.map((n) => `${id}: ${n.target.join(" ")}`)), path).toEqual([]);
  }
  await page.goto("/account");
  await page.route("**/api/v1/auth/me", (route) =>
    route.request().method() === "PATCH" ? route.fulfill({ status: 500, json: {} }) : route.fallback(),
  );
  await ui.field("Language of emails").selectOption("ne");
  await expect(ui.text("That did not work. Please try again.")).toBeVisible();
  await expect(ui.field("Language of emails")).toHaveValue("en");
});
