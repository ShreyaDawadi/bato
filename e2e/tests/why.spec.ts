/** The reasons in the list of journeys. The numbers are changed on the way to the browser. */
import type { Page } from "@playwright/test";
import { stopId } from "./database.js";
import { expect, test } from "./fixtures.js";

type Facts = { transfers: number; stopCount: number; walkToEndMeters: number };

/** Opens the journeys from B to G as if the search had found these. */
async function open(page: Page, path: string, facts: Facts[], onFoot = false) {
  await page.route("**/api/v1/journeys?*", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const [journey] = body.journeys;
    const legs = journey.legs.map((leg: object) => ({ ...leg, walkMeters: 0 }));
    body.journeys = facts.map((fact, index) => ({
      ...fact,
      // The page tells journeys apart by their routes.
      legs: onFoot && index === 0 ? [] : legs.map((leg: { routeId: string }) => ({ ...leg, routeId: `${leg.routeId}${index}` })),
    }));
    await route.fulfill({ response, json: body });
  });
  await page.goto(`${path}?from=${await stopId("Demo Stop B")}&to=${await stopId("Demo Stop G")}`);
}

test("says why a journey is first, and how the others differ", async ({ page, ui }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const facts = [
    { transfers: 0, stopCount: 12, walkToEndMeters: 100 },
    { transfers: 1, stopCount: 8, walkToEndMeters: 400 },
    { transfers: 2, stopCount: 13, walkToEndMeters: 0 },
    // Less than 50 m is no difference.
    { transfers: 0, stopCount: 12, walkToEndMeters: 140 },
  ];
  await open(page, "/journeys", facts);
  const card = ui.main.getByRole("article");
  await expect(ui.text("Fewest changes first, then few stops and little walking.")).toBeVisible();
  await expect(card.nth(0)).toContainText("Listed first: fewest changes");
  await expect(card.nth(0)).not.toContainText("fewest stops");
  await expect(card.nth(0)).not.toContainText("least walking");
  await expect(card.nth(1)).toContainText("Compared with the first: 1 more change · 4 fewer stops · 300 m more on foot");
  await expect(card.nth(2)).toContainText("Compared with the first: 2 more changes · 1 more stop · 100 m less on foot");
  await expect(card.nth(3)).not.toContainText("Compared with");
  await ui.expectNoSidewaysScroll();

  await page.unrouteAll();
  await open(page, "/ne/journeys", facts);
  await expect(card.nth(1)).toContainText("पहिलो यात्राको तुलनामा: १ पटक बढी फेर्ने · ४ स्टप कम");
  await ui.expectNoSidewaysScroll();
});

test("says nothing when there is nothing to compare", async ({ page, ui }) => {
  const same = { transfers: 1, stopCount: 5, walkToEndMeters: 0 };
  const card = ui.main.getByRole("article");
  for (const [facts, onFoot] of [
    [[same], false],
    [[same, same], false],
    [[{ transfers: 0, stopCount: 0, walkToEndMeters: 300 }, same], true],
  ] as const) {
    await page.unrouteAll();
    await open(page, "/journeys", [...facts], onFoot);
    await expect(card).toHaveCount(facts.length);
    await expect(ui.main).not.toContainText(/Listed first|Compared with/);
  }
});
