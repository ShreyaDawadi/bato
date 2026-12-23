/** Checks every page with axe, which finds common problems for people who use assistive technology. */
import AxeBuilder from "@axe-core/playwright";
import { query, stopId, value } from "./database.js";
import { expect, test, type Ui } from "./fixtures.js";

async function expectAccessible(ui: Ui, name: string) {
  const { violations } = await new AxeBuilder({ page: ui.page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const problems = violations.flatMap(({ id, nodes }) =>
    nodes.map((node) => `${id}: ${node.target.join(" ")} ${node.failureSummary}`),
  );
  expect.soft(problems, name).toEqual([]);
}

/** Things to tap are 44 px high. Links inside a sentence are the exception. */
async function expectEasyToTap(ui: Ui, name: string) {
  const small = await ui.page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("a, button, input, select, textarea, summary")]
      .filter((element) => element.checkVisibility() && !element.closest("p, [role=alert], .sr-only"))
      .filter((element) => !element.matches(".sr-only, [type=checkbox]"))
      .filter((element) => !element.parentElement?.matches(".leading-relaxed"))
      .map((element) => `${element.innerText || element.id}: ${Math.round(element.getBoundingClientRect().height)} px`)
      .filter((text) => Number(text.match(/(\d+) px$/)![1]) < 44),
  );
  expect.soft(small, name).toEqual([]);
}

test.beforeEach(({ page }) => page.setViewportSize({ width: 375, height: 740 }));

const demoRoute = () =>
  value("SELECT id FROM routes WHERE direction_label = 'A to E' AND verification_status = 'demo'");

async function check(ui: Ui, pages: [path: string, shows: string | RegExp][]) {
  for (const [path, shows] of pages) {
    await ui.page.goto(path);
    await expect(ui.main.getByText(shows).filter({ visible: true }).first(), path).toBeVisible();
    await expectAccessible(ui, path);
    await expectEasyToTap(ui, path);
  }
}

test("pages for everyone", async ({ ui }) => {
  const [a, b, g, h] = [await stopId("Demo Stop A"), await stopId("Demo Stop B"), await stopId("Demo Stop G"), await stopId("Demo Stop H")];
  const route = await demoRoute();
  await check(ui, [
    ["/", "Your smarter way"],
    [`/journeys?from=${b}&to=${g}`, "Get off at"],
    [`/journeys?from=${a}&to=${h}`, "No journey found"],
    ["/routes?q=demo", "Demo Circular"],
    [`/routes/${route}`, "Stops in travel order"],
    ["/routes/99999999", "Route not found"],
    ["/login", "No account yet?"],
    ["/register", "Already have an account?"],
    ["/forgot-password", "We send you a link"],
    [`/reset-password#${"a".repeat(43)}`, "At least 10 characters."],
    [`/verify-email#${"a".repeat(43)}`, "Press the button"],
    ["/verify-email", "not complete"],
    ["/suggestions", "You need an account"],
    ["/status", "Running"],
    ["/nothing-here", "Page not found"],
  ]);
});

test("maps", async ({ ui, page }) => {
  const [b, g, route] = [await stopId("Demo Stop B"), await stopId("Demo Stop G"), await demoRoute()];
  for (const [path, button] of [[`/routes/${route}`], [`/journeys?from=${b}&to=${g}`, "Show on a map"]] as const) {
    await page.goto(path);
    if (button) await ui.button(button).click();
    await expect(ui.all(".map-label")).toHaveCount(2);
    await expectAccessible(ui, `map on ${path}`);
    await expectEasyToTap(ui, `map on ${path}`);
  }
});

// These have colors and names of their own.
test("open lists and messages", async ({ ui, page }) => {
  await page.goto("/");
  await ui.field("From").fill("demo");
  await expect(ui.option()).toBeVisible();
  await expectAccessible(ui, "open list of stops");
  await ui.field("From").fill("");
  await ui.button("Find journeys").click();
  await expect(ui.text("Choose a start stop")).toBeVisible();
  await expectAccessible(ui, "errors in the search form");
  await ui.field("Where do you want to go?").fill("Pokhara to demo");
  await ui.button("Ask").click();
  await expect(ui.text("Bato knows no stop called")).toBeVisible();
  await expectAccessible(ui, "questions about a question");
  await expectEasyToTap(ui, "questions about a question");
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 27.702, longitude: 85.3201 });
  await ui.button("Find stops near me").click();
  await expect(ui.text("Choose where to start")).toBeVisible();
  await expectAccessible(ui, "stops near you");
  await expectEasyToTap(ui, "stops near you");
  await page.route("**/api/v1/health", (request) => request.abort());
  await page.goto("/status");
  await expect(ui.text("cannot be reached")).toBeVisible();
  await expectAccessible(ui, "failed status page");
});

test("pages for users", async ({ ui, signIn }) => {
  const { id } = await signIn("admin");
  await query("INSERT INTO saved_journeys (user_id, from_stop_id, to_stop_id) VALUES ($1, $2, $3)", [
    id, await stopId("Demo Stop A"), await stopId("Demo Stop G"),
  ]);
  await query(
    `INSERT INTO suggestions (user_id, type, message, status, reviewed_at, reviewer_note)
     VALUES ($1, 'other', 'An accepted message', 'approved', now(), 'Thanks'),
            ($1, 'missing_stop', 'A waiting message', 'pending', NULL, NULL)`,
    [id],
  );
  await check(ui, [
    ["/", "Demo Stop A to Demo Stop G"],
    ["/account", "Review suggestions"],
    ["/suggestions", "Thanks"],
  ]);
  await query("UPDATE users SET email_verified_at = NULL WHERE id = $1", [id]);
  await check(ui, [
    ["/account", "Please confirm your email"],
    ["/suggestions", "Please confirm your email"],
  ]);
});

test("pages for admins", async ({ ui, signIn }) => {
  await signIn("admin");
  await query("DELETE FROM routes WHERE route_name = 'E2E Accessible'");
  await query("DELETE FROM stops WHERE name LIKE 'E2E Accessible%'");
  const stop = await value("INSERT INTO stops (name, name_ne) VALUES ('E2E Accessible', 'एक') RETURNING id");
  const route = await value(
    `INSERT INTO routes (route_name, vehicle_type_id, direction_label) VALUES ('E2E Accessible', 1, 'A to B') RETURNING id`,
  );
  await query("INSERT INTO route_stops (route_id, stop_id, stop_order) VALUES ($1, $2, 1)", [route, stop]);
  await check(ui, [
    ["/admin", "Do not accept"],
    ["/admin/stops", "Demo Stop A"],
    [`/admin/stops/${stop}`, "Save changes"],
    ["/admin/stops/new", "Add stop"],
    ["/admin/routes", "Demo Circular"],
    [`/admin/routes/${route}`, "Save changes"],
    ["/admin/routes/new", "Add route"],
    ["/admin/changes", "Everything"],
  ]);
});

test("the keyboard shows where you are and can skip the menu", async ({ page, ui, browserName }) => {
  test.skip(browserName === "webkit", "Safari reaches links with Tab only when a setting is on");
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await expect(ui.nav("Log in")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Tab");
  const home = page.getByRole("link", { name: /^Bato.*home$/ });
  await expect(home).toBeFocused();
  await expect(home).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(ui.field("Where do you want to go?")).toBeFocused();
});
