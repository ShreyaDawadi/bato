/** Favorite places: kept on the account page, one tap away in the journey search. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures.js";

const placeNames = (ui: import("./fixtures.js").Ui) =>
  ui.all("section[aria-labelledby=places] li p.font-semibold").allInnerTexts();

test("save places, use them in the search, and change them", async ({ page, ui, signIn }) => {
  await page.goto("/");
  await expect(ui.text("Your places")).toHaveCount(0); // guests have none
  await signIn();

  await page.goto("/account");
  await expect(ui.text("No places yet.")).toBeVisible();
  await ui.button("Save place").click();
  await expect(ui.text("Choose a stop from the list.")).toBeVisible();
  await ui.choose("Which stop?", "Demo Stop B");
  await ui.button("Save place").click();
  await expect(ui.text("Home is saved.")).toBeVisible();

  await ui.field("What is it?").selectOption("other");
  await ui.choose("Which stop?", "Demo Stop G");
  await ui.button("Save place").click();
  await expect(ui.text("Enter a name.")).toBeVisible();
  await expect(ui.field("Name")).toBeFocused();
  await ui.field("Name").fill("  Grandmother's   house ");
  await ui.button("Save place").click();
  await expect(ui.text("Grandmother's house is saved.")).toBeVisible();
  await expect.poll(() => placeNames(ui)).toEqual(["Home", "Grandmother's house"]);

  // The first tap fills the start, the next one the destination.
  await page.goto("/");
  await ui.button("Home Demo Stop B").click();
  await expect(ui.field("From")).toHaveValue("Demo Stop B");
  await expect(page.getByRole("status").filter({ hasText: "Home is the start." })).toBeAttached();
  await ui.button("Grandmother's house Demo Stop G").click();
  await expect(ui.field("To")).toHaveValue("Demo Stop G");
  await ui.button("Find journeys").click();
  await expect(ui.heading("Demo Stop B to Demo Stop G")).toBeVisible();
  // Also on the results page, in Nepali.
  await page.goto("/ne");
  await expect(ui.button("घर डेमो स्टप B")).toBeVisible();

  // A new home replaces the old one; a place can be removed.
  await page.goto("/account");
  await ui.choose("Which stop?", "Demo Stop C");
  await ui.button("Save place").click();
  await expect(ui.text("Home is saved.")).toBeVisible();
  await expect.poll(() => placeNames(ui)).toEqual(["Home", "Grandmother's house"]);
  await expect(ui.all("section[aria-labelledby=places] li").first()).toContainText("Demo Stop C");
  await ui.button("Remove Grandmother's house").click();
  await expect.poll(() => placeNames(ui)).toEqual(["Home"]);
  await expect(ui.heading("Your places")).toBeFocused();
});

test("places are explained when saving fails, and fit on a phone", async ({ page, ui, signIn }) => {
  await signIn();
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/account");
  await page.route("**/api/v1/places/*", (route) =>
    route.fulfill({ status: 409, json: { error: { code: "TOO_MANY_PLACES", message: "Too many" } } }),
  );
  await ui.choose("Which stop?", "Demo Stop B");
  await ui.button("Save place").click();
  await expect(ui.text("You have 20 places. Remove one first.")).toBeVisible();
  await page.unroute("**/api/v1/places/*");
  await ui.field("What is it?").selectOption("other");
  await ui.expectNoSidewaysScroll();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations.flatMap(({ id, nodes }) => nodes.map((n) => `${id}: ${n.target.join(" ")}`))).toEqual([]);

  await page.route("**/api/v1/places", (route) => route.fulfill({ status: 500, json: {} }));
  await page.reload();
  await expect(ui.text("Your places could not be loaded.")).toBeVisible();
  await page.unroute("**/api/v1/places");
  await ui.button("Try again").click();
  await expect(ui.text("No places yet.")).toBeVisible();
});
