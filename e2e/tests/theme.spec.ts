import AxeBuilder from "@axe-core/playwright";
import { stopId } from "./database.js";
import { expect, test } from "./fixtures.js";

const theme = (page: import("@playwright/test").Page) =>
  page.evaluate(() => [document.documentElement.dataset.theme ?? "device", getComputedStyle(document.body).backgroundColor]);
const DARK = "rgb(20, 16, 28)";
const LIGHT = "rgb(251, 246, 234)";

test("colors follow the device, or the choice in the footer", async ({ page, ui }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  expect(await theme(page)).toEqual(["device", DARK]);
  const colors = ui.field("Colors");
  await expect(colors).toHaveValue("device");

  await colors.selectOption("light");
  expect(await theme(page)).toEqual(["light", LIGHT]);
  // Kept after a reload, and set before the page is drawn.
  await page.addInitScript(() => {
    (window as unknown as { early: string }).early = "";
    document.addEventListener("readystatechange", () => {
      (window as unknown as { early: string }).early ||= document.documentElement.dataset.theme ?? "none";
    });
  });
  await page.reload();
  expect(await page.evaluate(() => (window as unknown as { early: string }).early)).toBe("light");
  await expect(colors).toHaveValue("light");

  await page.emulateMedia({ colorScheme: "light" });
  await colors.selectOption("dark");
  expect(await theme(page)).toEqual(["dark", DARK]);
  await colors.selectOption("device");
  expect(await theme(page)).toEqual(["device", LIGHT]);
});

test("dark colors are easy to read", async ({ page, ui }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 375, height: 740 });
  const [b, g] = [await stopId("Demo Stop B"), await stopId("Demo Stop G")];
  for (const [path, shows] of [
    ["/", "Your smarter way"],
    [`/journeys?from=${b}&to=${g}`, "Get off at"],
    ["/routes?q=demo", "Demo Circular"],
    ["/login", "No account yet?"],
    ["/status", "Running"],
  ]) {
    await page.goto(path!);
    await expect(ui.main.getByText(shows!).first()).toBeVisible();
    if (path!.startsWith("/journeys")) await ui.button("Show on a map").first().click();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2aa", "wcag21aa"]).analyze();
    expect.soft(violations.flatMap(({ id, nodes }) => nodes.map((n) => `${id}: ${n.target.join(" ")}`)), path).toEqual([]);
  }
});
