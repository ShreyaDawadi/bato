import { query, value } from "./database.js";
import { expect, test } from "./fixtures.js";

test.beforeEach(async () => {
  await query("DELETE FROM admin_changes WHERE subject = 'user' AND after->>'email' = 'e2e-role@e2e.test'");
  await query("DELETE FROM stops WHERE name LIKE 'E2E Log Chowk%'");
});

test("the history of a stop, and the record of all changes", async ({ page, ui, signIn }) => {
  await signIn("admin", "Asha Admin");
  const stop = await value("INSERT INTO stops (name, area) VALUES ('E2E Log Chowk', 'Old Area') RETURNING id");
  await page.goto(`/admin/stops/${stop}`);
  const history = page.getByRole("region", { name: "History" });
  await expect(history.getByText("No admin has changed this stop yet.")).toBeVisible();

  await ui.field("Area").fill("New Area");
  await ui.button("Save changes").click();
  await expect(ui.text("Saved.")).toBeVisible();
  // The history loads again after a save.
  await expect(history.getByText("Asha Admin changed this stop")).toBeVisible();
  await history.getByText("What changed: Area").click();
  const row = history.getByRole("row", { name: /^Area/ });
  await expect(row.getByRole("cell")).toHaveText(["Old Area", "New Area"]);

  // Saving again without a change adds nothing.
  await ui.button("Save changes").click();
  await expect(ui.text("Saved.")).toBeVisible();
  await page.reload();
  await expect(history.getByText("Asha Admin changed this stop")).toHaveCount(1);

  // A role given from the command line.
  await query(
    `INSERT INTO admin_changes (admin_name, subject, subject_id, action, before, after)
     VALUES ('Command line', 'user', 1, 'made_admin', $1, $2)`,
    [{ email: "e2e-role@e2e.test", role: "user" }, { email: "e2e-role@e2e.test", role: "admin" }],
  );
  await ui.link("Changes").click();
  await expect(ui.link("Changes")).toHaveAttribute("aria-current", "page");
  await expect(ui.text("Command line made account e2e-role@e2e.test an admin")).toBeVisible();
  await ui.button("Stops").click();
  await expect(ui.button("Stops")).toHaveAttribute("aria-pressed", "true");
  await expect(ui.text("Command line made account")).toBeHidden();
  await ui.link("E2E Log Chowk").first().click();
  await expect(ui.field("Area")).toHaveValue("New Area");
});

test("only admins see the record", async ({ page, ui, signIn }) => {
  await signIn("user");
  await page.goto("/admin/changes");
  await expect(ui.text("This page is for admins only.")).toBeVisible();
  await expect(ui.button("Everything")).toBeHidden();
});
