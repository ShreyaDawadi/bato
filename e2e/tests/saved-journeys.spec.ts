import { stopId, value } from "./database.js";
import { expect, newEmail, PASSWORD, test, type Ui } from "./fixtures.js";

const RECENT = "section[aria-labelledby=recent-searches] a";
const SAVED = "section[aria-labelledby=saved-journeys] li";
const demo = (letter: string) => stopId(`Demo Stop ${letter}`);
const savedInDatabase = (userId: string) =>
  value("SELECT string_agg(from_stop_id || '-' || to_stop_id, ',') FROM saved_journeys WHERE user_id = $1", [userId]);

async function search(ui: Ui, from: string, to: string) {
  await ui.page.goto(`/journeys?from=${await demo(from)}&to=${await demo(to)}`);
  await expect(ui.heading(`Demo Stop ${from} to Demo Stop ${to}`)).toBeVisible();
}

test("recent searches stay in this browser, also for guests", async ({ page, ui }) => {
  const recent = ui.all(RECENT);
  await page.goto("/");
  await expect(ui.field("From")).toBeVisible();
  await expect(recent).toHaveCount(0);
  await ui.choose("From", "Demo Stop B");
  await ui.choose("To", "Demo Stop G");
  await ui.button("Find journeys").click();
  await expect(ui.heading("Demo Stop B to Demo Stop G")).toBeVisible();
  await page.getByRole("link", { name: /^Bato.*home$/ }).click();
  await expect(recent).toHaveText(["Demo Stop B to Demo Stop G"]);

  for (const letter of ["A", "C", "D", "E", "F", "A"]) await search(ui, letter, "G");
  await page.goto(`/journeys?from=${await demo("A")}&to=99999999`);
  await expect(ui.text("does not exist any more")).toBeVisible();
  await page.goto("/");
  // Five, newest first, without repeats and without the failed one.
  await expect(recent).toHaveText(["A", "F", "E", "D", "C"].map((letter) => `Demo Stop ${letter} to Demo Stop G`));

  await ui.button("Clear").click();
  await expect(recent).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("bato.recentSearches"))).toBeNull();
  await page.evaluate(() => localStorage.setItem("bato.recentSearches", '[{"from":1},null,"x"]'));
  await page.reload();
  await expect(ui.button("Find journeys")).toBeVisible();
  await expect(recent).toHaveCount(0);
});

test("a guest who wants to save comes back to the same journey", async ({ page, ui }) => {
  await search(ui, "B", "G");
  const url = page.url();
  await ui.link("Log in to save this journey").click();
  await ui.link("Create one").click();
  await ui.field("Name").fill("Sita");
  await ui.field("Email").fill(newEmail());
  await ui.field("Password").fill(PASSWORD);
  await ui.button("Create account").click();
  await expect(ui.button("Save journey")).toBeVisible();
  await expect(page).toHaveURL(url);
});

test("save, open and remove journeys", async ({ page, ui, signIn }) => {
  const user = await signIn();
  const [a, b, g] = [await demo("A"), await demo("B"), await demo("G")];
  await search(ui, "B", "G");
  const saves = ui.count("PUT", /\/saved-journeys\//);
  await ui.doubleClick(ui.button("Save journey"));
  await expect(ui.text("Saved. You find it on the homepage.")).toBeVisible();
  expect(saves.total).toBe(1);
  expect(await savedInDatabase(user.id)).toBe(`${b}-${g}`);
  await page.reload();
  await expect(ui.button("Remove from saved")).toBeVisible();

  await search(ui, "G", "B"); // the way back is another journey
  await expect(ui.button("Save journey")).toBeVisible();
  await search(ui, "A", "G");
  await ui.button("Save journey").click();
  await expect(ui.button("Remove from saved")).toBeVisible();
  await page.getByRole("link", { name: /^Bato.*home$/ }).click();
  await expect(ui.all(SAVED)).toHaveText([/Demo Stop A to Demo Stop G/, /Demo Stop B to Demo Stop G/]);

  await ui.all(SAVED).getByRole("link", { name: "Demo Stop B to Demo Stop G" }).click();
  await ui.button("Remove from saved").click();
  await expect(ui.button("Save journey")).toBeVisible();
  expect(await savedInDatabase(user.id)).toBe(`${a}-${g}`);
  await page.getByRole("link", { name: /^Bato.*home$/ }).click();
  await expect(ui.all(SAVED)).toHaveCount(1);

  await page.route("**/saved-journeys/**", (route) => route.fulfill({ status: 500, body: "Error" }));
  await ui.button("Remove Demo Stop A to Demo Stop G").click();
  await expect(ui.text("The journey could not be removed.")).toBeVisible();
  await expect(ui.all(SAVED)).toHaveCount(1);
  await page.unroute("**/saved-journeys/**");
  await ui.button("Remove Demo Stop A to Demo Stop G").click();
  await expect(ui.text("None yet.")).toBeVisible();
  await expect(ui.heading("Saved journeys")).toBeFocused();
  expect(await savedInDatabase(user.id)).toBeNull();

  await ui.nav("Account").click();
  await ui.button("Log out").click();
  await expect(ui.nav("Log in")).toBeVisible();
  await page.getByRole("link", { name: /^Bato.*home$/ }).click();
  await expect(ui.button("Find journeys")).toBeVisible();
  await expect(ui.heading("Saved journeys")).toHaveCount(0);
});

test("loading can be repeated, and the pages fit on phones", async ({ page, ui, signIn }) => {
  const user = await signIn();
  await page.route("**/saved-journeys", (route) => route.fulfill({ status: 500, body: "Error" }));
  await page.goto("/");
  await expect(ui.text("Your saved journeys could not be loaded.")).toBeVisible();
  await page.unroute("**/saved-journeys");
  await ui.button("Try again").click();
  await expect(ui.text("None yet.")).toBeVisible();

  await value("INSERT INTO saved_journeys (user_id, from_stop_id, to_stop_id) VALUES ($1, $2, $3)", [
    user.id, await demo("A"), await demo("G"),
  ]);
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/");
    await expect(ui.all(SAVED)).toHaveCount(1);
    await ui.expectNoSidewaysScroll();
    await search(ui, "A", "G");
    await expect(ui.button("Remove from saved")).toBeVisible();
    await ui.expectNoSidewaysScroll();
  }
});
