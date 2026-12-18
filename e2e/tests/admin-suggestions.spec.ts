import { query, stopId, value } from "./database.js";
import { expect, test, type Ui } from "./fixtures.js";

const card = (ui: Ui, text: string | RegExp) => ui.all("article").filter({ hasText: text });
const inDatabase = async (message: string) =>
  (await query("SELECT status, reviewer_note AS note FROM suggestions WHERE message = $1", [message]))[0];
const waitingCount = async (ui: Ui) => Number((await ui.heading(/^Waiting \(/).innerText()).match(/\d+/)![0]);

test("only admins get in", async ({ page, ui, signIn }) => {
  await page.goto("/admin");
  await expect(ui.text("This page is for admins.")).toBeVisible();
  await expect(ui.link("Log in")).toHaveAttribute("href", "/login?next=/admin");
  const user = await signIn();
  for (const path of ["/admin", "/admin/stops", "/admin/routes"]) {
    await page.goto(path);
    await expect(ui.text("This page is for admins only.")).toBeVisible();
  }
  await page.goto("/account");
  await expect(ui.button("Log out")).toBeVisible();
  await expect(ui.link("Review suggestions")).toHaveCount(0);
  await query("UPDATE users SET role = 'admin' WHERE id = $1", [user.id]);
  await page.reload();
  await ui.link("Review suggestions").click();
  await expect(ui.heading("Review suggestions")).toBeVisible();
  await expect(ui.button("Waiting")).toHaveAttribute("aria-pressed", "true");
});

test("review suggestions", async ({ page, ui, signIn }) => {
  const sender = await signIn("user", "गीता <i>Sender</i>");
  const admin = await signIn("admin"); // replaces the sender's login
  // Very old dates put these first, whatever other tests send.
  await query(
    `INSERT INTO suggestions (user_id, type, message, created_at)
     SELECT $1, 'other', 'Review ' || n || ' please', timestamptz '2001-01-01' + n * interval '1 day'
     FROM generate_series(101, 123) n`,
    [sender.id],
  );
  await page.goto("/admin");
  await expect(ui.all("article").first()).toContainText("Review 101 please");
  await expect(card(ui, "Review 101")).toContainText("गीता <i>Sender</i>");
  await expect(ui.main).not.toContainText("@"); // no email addresses

  const before = await waitingCount(ui);
  await card(ui, "Review 102").getByLabel("Reply").fill("Draft stays");
  await card(ui, "Review 101").getByLabel("Reply").fill("धन्यवाद");
  const reviews = ui.count("POST", /\/review$/);
  await ui.doubleClick(card(ui, "Review 101").getByRole("button", { name: "Accept", exact: true }));
  await expect(ui.text("Accepted. The sender can see")).toBeVisible();
  await expect(card(ui, "Review 101")).toHaveCount(0);
  expect(reviews.total).toBe(1);
  expect(await inDatabase("Review 101 please")).toEqual({ status: "approved", note: "धन्यवाद" });
  expect(await waitingCount(ui)).toBe(before - 1);

  const second = card(ui, "Review 102");
  const reject = second.getByRole("button", { name: "Do not accept" });
  await expect(second.getByLabel("Reply")).toHaveValue("Draft stays");
  await second.getByLabel("Reply").fill("x".repeat(1001));
  await reject.click();
  await expect(ui.text("You have 1001.")).toBeVisible();
  await second.getByLabel("Reply").fill("Not right");
  await page.route("**/review", (route) => route.fulfill({ status: 500, body: "Error" }));
  await reject.click();
  await expect(ui.text("could not be saved")).toBeVisible();
  await expect(second.getByLabel("Reply")).toHaveValue("Not right");
  expect(await inDatabase("Review 102 please")).toEqual({ status: "pending", note: null });
  await page.unroute("**/review");
  await reject.click();
  await expect(ui.text("Not accepted. The sender")).toBeVisible();
  expect(await inDatabase("Review 102 please")).toEqual({ status: "rejected", note: "Not right" });

  // Another admin was faster.
  await query("UPDATE suggestions SET status = 'approved', reviewed_at = now() WHERE message = 'Review 103 please'");
  await card(ui, "Review 103").getByRole("button", { name: "Do not accept" }).click();
  await expect(ui.text("already reviewed or removed")).toBeVisible();
  expect(await inDatabase("Review 103 please")).toEqual({ status: "approved", note: null });

  await ui.button("Show more").click();
  await expect(card(ui, /Review \d+ please/)).toHaveCount(20); // nobody is skipped

  await ui.button("Accepted").click();
  await expect(card(ui, "Review 101")).toContainText("Reply: धन्यवाद");
  await expect(card(ui, "Review 101").getByRole("button")).toHaveCount(0);
  await ui.button("Not accepted").click();
  await expect(card(ui, "Review 102")).toBeVisible();

  await ui.button("Waiting").click();
  await expect(card(ui, "Review 104")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 740 });
  await ui.expectNoSidewaysScroll();
  await query("UPDATE users SET role = 'user' WHERE id = $1", [admin.id]);
  await card(ui, "Review 104").getByRole("button", { name: "Accept", exact: true }).click();
  await expect(ui.text("no longer logged in as an admin")).toBeVisible();
  expect(await inDatabase("Review 104 please")).toEqual({ status: "pending", note: null });
});

test("suggestions lead to the place where they can be corrected", async ({ page, ui, signIn }) => {
  const { id } = await signIn("admin");
  const stop = await stopId("Demo Stop A");
  const route = await value("SELECT id FROM routes WHERE route_code = 'DEMO-3'");
  await query(
    `INSERT INTO suggestions (user_id, type, message, stop_id, route_id, created_at)
     SELECT $1, type, 'Link ' || type, stop, route, '1999-01-01'
     FROM (VALUES ('wrong_stop', $2::bigint, NULL::bigint), ('wrong_route', NULL, $3::bigint),
                  ('missing_stop', NULL, NULL), ('missing_route', NULL, NULL), ('other', NULL, NULL))
          AS v (type, stop, route)`,
    [id, stop, route],
  );
  await page.goto("/admin");
  for (const [type, href] of [
    ["wrong_stop", `/admin/stops/${stop}`],
    ["wrong_route", `/admin/routes/${route}`],
    ["missing_stop", "/admin/stops/new"],
    ["missing_route", "/admin/routes/new"],
  ] as const) {
    await expect(card(ui, `Link ${type}`).getByRole("link")).toHaveAttribute("href", href);
  }
  await expect(card(ui, "Link other")).toBeVisible();
  await expect(card(ui, "Link other").getByRole("link")).toHaveCount(0);
});
