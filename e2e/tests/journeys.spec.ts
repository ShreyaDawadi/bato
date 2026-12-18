import { stopId } from "./database.js";
import { expect, test } from "./fixtures.js";

const PHONE = { width: 375, height: 740 };

test("search with the mouse, swap and go back", async ({ page, ui }) => {
  await page.goto("/");
  const searches = ui.count("GET", /\/api\/v1\/stops/);
  await ui.field("From").pressSequentially("demo stop b", { delay: 30 });
  await expect(ui.option(/Demo Stop B/)).toBeVisible();
  expect(searches.total, "requests while typing").toBeLessThanOrEqual(2);
  await ui.option(/Demo Stop B/).click();
  await expect(ui.field("From")).toHaveValue("Demo Stop B");
  await ui.choose("To", "Demo Stop G");
  await ui.button("Find journeys").click();

  await expect(page).toHaveURL(/\/journeys\?from=\d+&to=\d+$/);
  await expect(page).toHaveTitle("Journeys · Bato");
  await expect(ui.heading("Demo Stop B to Demo Stop G")).toBeVisible();
  await expect(ui.main).toContainText(/Change buses at\s*Demo Stop C/);
  await expect(ui.text("Demonstration data.")).toBeVisible();
  await expect(ui.field("From")).toHaveValue("Demo Stop B");
  await expect(ui.field("To")).toHaveValue("Demo Stop G");

  await ui.button("Swap stops").click();
  await ui.button("Find journeys").click();
  await expect(ui.heading("Demo Stop G to Demo Stop B")).toBeVisible();
  await page.goBack();
  await expect(ui.heading("Demo Stop B to Demo Stop G")).toBeVisible();
  await expect(ui.field("From")).toHaveValue("Demo Stop B");
});

test("search with the keyboard, also in Nepali", async ({ page, ui }) => {
  await page.goto("/");
  const from = ui.field("From");
  const active = page.locator('[role=option][aria-selected="true"]').filter({ visible: true });
  await from.focus();
  await page.keyboard.type("demo stop");
  await expect(active).toContainText("Demo Stop A");
  await page.keyboard.press("ArrowDown");
  await expect(active).toContainText("Demo Stop B");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(active).toContainText("Demo Stop H");
  const id = await active.getAttribute("id");
  await expect(from).toHaveAttribute("aria-activedescendant", id!);

  await page.keyboard.press("Escape");
  await expect(active).toHaveCount(0);
  await expect(from).toHaveValue("demo stop");
  await page.keyboard.press("ArrowDown");
  await expect(active).toContainText("Demo Stop A");
  await page.keyboard.press("Enter");
  await expect(from).toHaveValue("Demo Stop A");
  await expect(page).toHaveURL(/\/$/); // Enter chose a stop and did not search yet

  await page.keyboard.press("Tab");
  await page.keyboard.insertText("चोक");
  await expect(active).toContainText("Also called डेमो चोक");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(ui.heading("Demo Stop A to Demo Stop C")).toBeVisible();
  const onTheWay = ui.all("details").first();
  await onTheWay.locator("summary").click();
  await expect(onTheWay.getByText("Demo Stop B").first()).toBeVisible();
});

test("mistakes in the search form are explained", async ({ page, ui }) => {
  await page.goto("/");
  await ui.button("Find journeys").click();
  await expect(ui.text("Choose a start stop from the list.")).toBeVisible();
  await expect(ui.text("Choose a destination from the list.")).toBeVisible();
  await expect(ui.field("From")).toBeFocused();

  await ui.choose("From", "Demo Stop A");
  await ui.choose("To", "Demo Stop A");
  await ui.button("Find journeys").click();
  await expect(ui.text("Choose a destination other than the start.")).toBeVisible();

  await ui.field("To").fill("demo stop zzz");
  // The message covers the button, and a click puts it away.
  await ui.all("p").filter({ hasText: "No stop found." }).first().click();
  await ui.button("Find journeys").click();
  await expect(ui.text("Choose a destination from the list.")).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("no journey, and links that do not work", async ({ page, ui }) => {
  const [a, h] = [await stopId("Demo Stop A"), await stopId("Demo Stop H")];
  await page.goto(`/journeys?from=${a}&to=${h}`);
  await expect(ui.text("No journey found")).toBeVisible();
  for (const [query, message] of [
    [`from=${a}&to=99999999`, "does not exist any more"],
    ["from=abc&to=%3Cscript%3E", "does not exist any more"],
    [`from=${a}&to=${a}`, "are the same stop"],
  ] as const) {
    await page.goto(`/journeys?${query}`);
    await expect(ui.text(message)).toBeVisible();
    await expect(ui.field("From")).toBeVisible();
  }
  await page.goto("/journeys");
  await expect(ui.field("From")).toBeVisible();
});

test("a failed search can be repeated, with direct journeys first", async ({ page, ui }) => {
  await page.route("**/api/v1/journeys?*", (route) => route.fulfill({ status: 500, body: "Error" }));
  await page.goto(`/journeys?from=${await stopId("Demo Stop A")}&to=${await stopId("Demo Stop G")}`);
  await expect(ui.text("Journeys could not be loaded")).toBeVisible();
  await page.unroute("**/api/v1/journeys?*");
  await ui.button("Try again").click();
  await expect(ui.text("2 journeys found")).toBeVisible();
  await expect(ui.all("h3").first()).toHaveText(/^Direct/);

  await page.route("**/api/v1/stops?*", (route) => route.abort());
  await ui.field("From").fill("x");
  await expect(ui.text("The stops could not be loaded")).toBeVisible();
});

test("the search fits on a phone", async ({ page, ui }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await ui.field("From").fill("chowk");
  await expect(ui.option()).toBeVisible();
  await ui.expectNoSidewaysScroll();
  await ui.option().click();
  await ui.choose("To", "Demo Stop F");
  await ui.button("Find journeys").click();
  await expect(ui.heading("Demo Stop C to Demo Stop F")).toBeVisible();
  await ui.expectNoSidewaysScroll();
  await page.getByRole("link", { name: "System status" }).click();
  await expect(ui.heading("Status")).toBeVisible();
  await ui.expectNoSidewaysScroll();
  await ui.nav("Journeys").click();
  await expect(ui.field("From")).toBeVisible();
  await expect(ui.nav("Journeys")).toHaveAttribute("aria-current", "page");
});
