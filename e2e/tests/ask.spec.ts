/** "Ask Bato", from the homepage to the real AI service and back. */
import type { Page } from "@playwright/test";
import { query } from "./database.js";
import { expect, test, type Ui } from "./fixtures.js";

const QUESTION = "Where do you want to go?";

async function ask(page: Page, ui: Ui, question: string) {
  await page.goto("/");
  await ui.field(QUESTION).fill(question);
  await ui.button("Ask").click();
}

test("a clear question opens the journeys, in English and in Nepali", async ({ page, ui }) => {
  const sent = page.waitForRequest(/\/api\/v1\/ask/);
  await ask(page, ui, "How do I get from Demo Stop B to demo stop g?");
  // In the body, because web addresses end up in the logs of servers.
  expect(new URL((await sent).url()).search).toBe("");
  await expect(ui.heading("Demo Stop B to Demo Stop G")).toBeVisible();

  await ask(page, ui, "demo stop b bata demo stop g jane bus");
  await expect(ui.heading("Demo Stop B to Demo Stop G")).toBeVisible();

  await page.goto("/ne");
  await ui.field("कहाँ जान चाहनुहुन्छ?").fill("डेमो स्टप B बाट डेमो स्टप G जाने बस");
  await ui.button("सोध्नुहोस्").click();
  await expect(ui.heading("डेमो स्टप B देखि डेमो स्टप G सम्म")).toBeVisible();
  await expect(page).toHaveURL(/\/ne\/journeys/);
});

test("asks where you start, and lets you change the answer", async ({ page, ui }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await ask(page, ui, "which bus goes to Demo Stop G?");
  const answer = ui.main.getByRole("region", { name: "What Bato understood" });
  await expect(answer.getByText("Where do you start?")).toBeVisible();
  await expect(answer.getByText("Demo Stop G")).toBeVisible();
  await ui.expectNoSidewaysScroll();
  await answer.getByLabel("From", { exact: true }).fill("Demo Stop G");
  await ui.option(/Demo Stop G/).click();
  await expect(ui.text("Start and destination are the same stop")).toBeVisible();
  await answer.getByLabel("To", { exact: true }).fill("Demo Stop E");
  await ui.option(/Demo Stop E/).click();
  await expect(ui.heading("Demo Stop G to Demo Stop E")).toBeVisible();
});

test("asks which stop you mean when several have the name", async ({ page, ui }) => {
  // Next to stops with a bus that are more than a kilometre apart.
  const add = (neighbor: string) =>
    query(
      `INSERT INTO stops (name, location)
       SELECT 'E2E Same Name', ST_Project(location, 50, 0) FROM stops WHERE name = $1`,
      [neighbor],
    );
  await add("Demo Stop A");
  await add("Demo Stop E");
  try {
    await ask(page, ui, "e2e same name to Demo Stop G");
    await expect(ui.text("Which stop do you mean by “e2e same name”?")).toBeVisible();
    await ui.main.getByRole("button", { name: /E2E Same Name.*near Demo Stop A/ }).click();
    await expect(ui.heading("E2E Same Name to Demo Stop G")).toBeVisible();
  } finally {
    await query("DELETE FROM stops WHERE name = 'E2E Same Name'");
  }
});

test("says what it does not know, and when it cannot answer", async ({ page, ui }) => {
  await page.goto("/");
  await ui.button("Ask").click();
  await expect(ui.text("Write where you want to go")).toBeVisible();
  await expect(ui.field(QUESTION)).toBeFocused();

  await ask(page, ui, "Pokhara to Demo Stop G");
  await expect(ui.text("Bato knows no stop called “Pokhara”")).toBeVisible();

  await ask(page, ui, "which bus?");
  await expect(ui.text("Bato found no place in your question")).toBeVisible();

  await page.route("**/api/v1/ask", (route) =>
    route.fulfill({ status: 503, json: { error: { code: "ASK_UNAVAILABLE", message: "" } } }),
  );
  await ui.button("Ask").click();
  await expect(ui.text("Ask Bato is taking a break")).toBeVisible();
  // The search with two fields does not need it.
  await ui.choose("From", "Demo Stop B");
  await ui.choose("To", "Demo Stop G");
  await ui.button("Find journeys").click();
  await expect(ui.heading("Demo Stop B to Demo Stop G")).toBeVisible();
});

test("a question about one stop opens its routes", async ({ page, ui }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await ask(page, ui, "which buses stop at Demo Stop G?");
  await expect(ui.heading("Buses at Demo Stop G")).toBeVisible();
  await expect(ui.main.getByRole("link", { name: /Demo Line 2/ })).toBeVisible();
  await expect(ui.main.getByRole("link", { name: /Demo Line 1/ })).toHaveCount(0);
  await ui.expectNoSidewaysScroll();
  await ui.main.getByRole("link", { name: "All routes" }).click();
  await expect(ui.main.getByRole("link", { name: /Demo Line 1/ }).first()).toBeVisible();

  await page.goto("/ne");
  await ui.field("कहाँ जान चाहनुहुन्छ?").fill("डेमो स्टप G मा कुन बस आउँछ?");
  await ui.button("सोध्नुहोस्").click();
  await expect(ui.heading("डेमो स्टप G मा आउने बस")).toBeVisible();

  await ask(page, ui, "which buses stop at Pokhara?");
  await expect(ui.text("Bato knows no stop called “Pokhara”")).toBeVisible();

  await page.goto("/routes?stop=99999999");
  await expect(ui.text("This stop does not exist, or it was closed.")).toBeVisible();
});

test("a question about a route opens it, or asks which one", async ({ page, ui }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await ask(page, ui, "which stops does Demo Line 2 have?");
  await expect(ui.heading("Demo Line 2")).toBeVisible();
  await expect(page).toHaveURL(/\/routes\/\d+$/);

  await page.goto("/ne");
  await ui.field("कहाँ जान चाहनुहुन्छ?").fill("Demo Line 2 कहाँ कहाँ रोकिन्छ?");
  await ui.button("सोध्नुहोस्").click();
  await expect(ui.heading("Demo Line 2")).toBeVisible();
  await expect(page).toHaveURL(/\/ne\/routes\/\d+$/);

  // Two routes with one name, but not the same vehicle.
  await query(
    `INSERT INTO routes (route_name, vehicle_type_id, direction_label)
     SELECT 'E2E Twin Route', id, 'One to Two' FROM vehicle_types WHERE code IN ('bus', 'microbus')`,
  );
  try {
    await ask(page, ui, "where does the e2e twin route go?");
    await expect(ui.text("Which route do you mean?")).toBeVisible();
    await expect(ui.main.getByRole("link", { name: /E2E Twin Route/ })).toHaveCount(2);
    await ui.expectNoSidewaysScroll();
    await ui.main.getByRole("link", { name: /E2E Twin Route.*Microbus/ }).click();
    await expect(ui.heading("E2E Twin Route")).toBeVisible();
  } finally {
    await query("DELETE FROM routes WHERE route_name = 'E2E Twin Route'");
  }
});
