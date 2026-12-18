import { query, value } from "./database.js";
import { expect, newEmail, PASSWORD, test, Ui } from "./fixtures.js";
import { linkIn, subjectsTo } from "./mailbox.js";

const NEW_PASSWORD = "another horse battery";

test("sign up, confirm the email in another tab, then send a suggestion", async ({ page, ui, context }) => {
  const email = newEmail();
  await page.goto("/register?next=/suggestions");
  await ui.field("Name").fill("Sita");
  await ui.field("Email").fill(email);
  await ui.field("Password").fill(PASSWORD);
  await ui.button("Create account").click();
  await expect(ui.text("Please confirm your email.")).toBeVisible();
  await expect(ui.text(email)).toBeVisible();
  await expect(ui.button("Send suggestion")).toHaveCount(0);

  const link = await linkIn(email, /^Confirm your email/);
  const tab = await context.newPage();
  await tab.goto(link);
  // Only opening the link confirms nothing, because email programs do that too.
  await expect(tab.getByRole("button", { name: "Confirm my email" })).toBeVisible();
  expect(await value("SELECT email_verified_at FROM users WHERE email = $1", [email])).toBeNull();
  await tab.getByRole("button", { name: "Confirm my email" }).dblclick();
  await expect(tab.getByText("Your email is confirmed.")).toBeVisible();
  await tab.reload();
  await tab.getByRole("button", { name: "Confirm my email" }).click();
  await expect(tab.getByText("confirmed already, so there is nothing to do")).toBeVisible();
  await tab.close();

  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await ui.field("What should we know?").fill("A stop is missing near the bridge");
  await ui.button("Send suggestion").click();
  await expect(ui.text("Thank you.")).toBeVisible();
});

test("ask for the confirmation email again", async ({ page, ui, signIn }) => {
  const { id, email } = await signIn();
  await query("UPDATE users SET email_verified_at = NULL WHERE id = $1", [id]);
  await page.goto("/account");
  await ui.button("Send the email again").click();
  await expect(ui.text("We sent another email.")).toBeVisible();
  await linkIn(email, /^Confirm your email/);
  for (const [status, code, message] of [
    [429, "RATE_LIMITED", "try again in an hour"],
    [503, "EMAIL_UNAVAILABLE", "could not be sent"],
  ] as const) {
    await page.route("**/verify-email/resend", (route) => route.fulfill({ status, json: { error: { code } } }));
    await ui.button("Send the email again").click();
    await expect(ui.text(message)).toBeVisible();
    await page.unroute("**/verify-email/resend");
  }
});

test("choose a new password with the link from the email", async ({ page, ui, signIn, browser, baseURL }) => {
  const { email } = await signIn(); // this browser stays logged in until the password changes
  const phone = new Ui(await browser.newPage({ baseURL }));
  await phone.page.goto("/login");
  await phone.link("Forgot your password?").click();
  await phone.button("Send the link").click();
  await expect(phone.text("Enter an email address like")).toBeVisible();
  await phone.field("Email").fill(email.toUpperCase());
  await phone.button("Send the link").click();
  await expect(phone.text("Look in your inbox.")).toBeVisible();

  const link = await linkIn(email, /^Choose a new password/);
  await phone.page.goto(link);
  await phone.field("New password").fill("short");
  await phone.button("Save new password").click();
  await expect(phone.text("Use at least 10 characters.")).toBeVisible();
  await phone.field("New password").fill(NEW_PASSWORD);
  await phone.button("Save new password").click();
  await expect(phone.text("Your password is changed.")).toBeVisible();
  await expect.poll(() => subjectsTo(email)).toContain("Your Bato password was changed");

  await page.goto("/account");
  await expect(ui.text("You are not logged in.")).toBeVisible();
  await phone.link("Log in with your new password").click();
  await phone.field("Email").fill(email);
  await phone.field("Password").fill(NEW_PASSWORD);
  await phone.button("Log in").click();
  await expect(phone.nav("Account")).toBeVisible();

  await phone.page.goto(link);
  await phone.field("New password").fill(PASSWORD);
  await phone.button("Save new password").click();
  await expect(phone.text("This link does not work any more.")).toBeVisible();
  await phone.page.close();
});

test("an unknown email gets the same answer, and broken links are explained", async ({ page, ui }) => {
  const email = newEmail();
  await page.goto("/forgot-password");
  await ui.field("Email").fill(email);
  await ui.button("Send the link").click();
  await expect(ui.text("Look in your inbox.")).toBeVisible();
  for (const path of ["/verify-email", "/reset-password#abc"]) {
    await page.goto(path);
    await expect(ui.text("This link is not complete.")).toBeVisible();
  }
  await page.goto(`/verify-email#${"a".repeat(43)}`);
  await ui.button("Confirm my email").click();
  await expect(ui.link("your account page")).toHaveAttribute("href", "/login?next=/account");
  expect(await subjectsTo(email)).toEqual([]);
});
