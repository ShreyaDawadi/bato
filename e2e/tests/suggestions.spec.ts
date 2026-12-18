import { query, value } from "./database.js";
import { expect, test } from "./fixtures.js";

const MESSAGE = "What should we know?";

test("a guest reports a route and is asked to log in first", async ({ page, ui, signIn }) => {
  await page.goto("/");
  await ui.choose("From", "Demo Stop B");
  await ui.choose("To", "Demo Stop G");
  await ui.button("Find journeys").click();
  await ui.link("Report a mistake on Demo Line 1").click();
  await expect(ui.text("You need an account")).toBeVisible();
  await expect(ui.link("Log in")).toHaveAttribute("href", /^\/login\?next=/);
  await signIn();
  await page.reload();
  await expect(ui.field("What is it about?")).toHaveValue("wrong_route");
  await expect(ui.field("Which route?")).toHaveValue(/^Demo Line 1 \(/);
  await expect(ui.text("You have not sent any")).toBeVisible();
});

test("send suggestions about a route and a stop", async ({ page, ui, signIn }) => {
  const user = await signIn();
  const route = await value("SELECT id FROM routes WHERE direction_label = 'A to E' AND verification_status = 'demo'");
  await page.goto(`/suggestions?type=wrong_route&route=${route}`);
  await expect(ui.field("Which route?")).toHaveValue("Demo Line 1 (A to E)");
  await ui.button("Send suggestion").click();
  await expect(ui.text("Write at least 10 characters.")).toBeVisible();
  await expect(ui.field(MESSAGE)).toBeFocused();

  await ui.field(MESSAGE).fill("यो बस अब यहाँ रोकिँदैन।\n<b>दोस्रो</b> लाइन");
  const sent = ui.count("POST", /\/suggestions$/);
  await ui.doubleClick(ui.button("Send suggestion"));
  await expect(ui.text("Thank you.")).toBeVisible();
  const first = ui.all("section li").first();
  await expect(first).toContainText("<b>दोस्रो</b>"); // shown as text, not as HTML
  await expect(first.locator("b")).toHaveCount(0);
  await expect(ui.field(MESSAGE)).toHaveValue("");
  expect(sent.total).toBe(1);
  expect(await query("SELECT type, route_id AS route FROM suggestions WHERE user_id = $1", [user.id])).toEqual([
    { type: "wrong_route", route },
  ]);

  await ui.field(MESSAGE).fill("Another message here");
  await ui.button("Send suggestion").click();
  await expect(ui.text("Choose a route from the list.")).toBeVisible();
  await ui.field("Which route?").fill("demo circ");
  await expect(ui.option()).toContainText("Loop from A");
  await ui.field("Which route?").press("Enter");
  await expect(ui.field("Which route?")).toHaveValue("Demo Circular (Loop from A)");

  await ui.field("What is it about?").selectOption("wrong_stop");
  await ui.button("Send suggestion").click();
  await expect(ui.text("Choose a stop from the list.")).toBeVisible();
  await ui.field("Which stop?").fill("demo chowk");
  await ui.option().click();
  await ui.button("Send suggestion").click();
  await expect(ui.heading(/A stop is wrong: Demo Stop C/)).toBeVisible();

  await ui.field("What is it about?").selectOption("missing_stop");
  await ui.field(MESSAGE).fill("x".repeat(2001));
  await ui.button("Send suggestion").click();
  await expect(ui.text("You have 2001.")).toBeVisible();
});

test("a failure is explained and keeps the text", async ({ page, ui, signIn }) => {
  await signIn();
  await page.goto("/suggestions?type=nonsense&route=99999999");
  await expect(ui.field("What is it about?")).toHaveValue("missing_stop");
  await ui.field(MESSAGE).fill("Keep this text please");
  for (const [status, code, message] of [
    [429, "RATE_LIMITED", "10 suggestions a day"],
    [401, "LOGIN_REQUIRED", "Your login has ended."],
    [500, "X", "could not be sent"],
  ] as const) {
    await page.route("**/api/v1/suggestions", (route) =>
      route.request().method() === "POST" ? route.fulfill({ status, json: { error: { code } } }) : route.continue(),
    );
    await ui.button("Send suggestion").click();
    await expect(ui.text(message)).toBeVisible();
    await expect(ui.field(MESSAGE)).toHaveValue("Keep this text please");
    await page.unroute("**/api/v1/suggestions");
  }
});

test("see the answer and older suggestions, also on a phone", async ({ page, ui, signIn }) => {
  const { id } = await signIn();
  await query(
    `INSERT INTO suggestions (user_id, type, message, status, reviewed_at, reviewer_note)
     VALUES ($1, 'other', 'The newest message', 'approved', now(), 'Fixed, thanks')`,
    [id],
  );
  await query(
    `INSERT INTO suggestions (user_id, type, message, created_at)
     SELECT $1, 'other', 'Older suggestion ' || n, now() - n * interval '1 day' FROM generate_series(1, 21) n`,
    [id],
  );
  await page.goto("/suggestions");
  await expect(ui.text("Accepted")).toBeVisible();
  await expect(ui.text("Fixed, thanks")).toBeVisible();
  await expect(ui.all("section li")).toHaveCount(20);
  await ui.button("Show more").click();
  await expect(ui.all("section li")).toHaveCount(22);
  await expect(ui.button("Show more")).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 740 });
  await ui.field("What is it about?").selectOption("wrong_route");
  await ui.expectNoSidewaysScroll();
});
