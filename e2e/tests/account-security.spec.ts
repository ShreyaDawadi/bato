/** Changing the password and email, logging out other devices and deleting the account. */
import AxeBuilder from "@axe-core/playwright";
import type { APIRequestContext, Page } from "@playwright/test";
import { query, value } from "./database.js";
import { expect, newEmail, PASSWORD, test } from "./fixtures.js";
import { linkIn } from "./mailbox.js";

const NEW_PASSWORD = "another horse battery";
const created: string[] = [];
test.afterEach(async () => {
  await query("DELETE FROM users WHERE email = ANY ($1::text[])", [created.splice(0)]);
});

/** A new account with a password, logged in through the API of this browser. */
async function signUp(request: APIRequestContext, baseURL: string, email = newEmail()) {
  created.push(email);
  const res = await request.post("/api/v1/auth/register", {
    data: { email, password: PASSWORD, displayName: "Sita" },
    headers: { Origin: baseURL },
  });
  expect(res.status()).toBe(201);
  return email;
}
const logIn = (request: APIRequestContext, baseURL: string, email: string, password = PASSWORD) =>
  request.post("/api/v1/auth/login", { data: { email, password }, headers: { Origin: baseURL } });
const openSection = (page: Page, name: string) => page.getByRole("main").locator("summary", { hasText: name }).click();

test("a new password logs out the other devices, but not this one", async ({ page, ui, browser, baseURL }) => {
  const email = await signUp(page.request, baseURL!);
  const laptop = await browser.newContext({ baseURL });
  expect((await logIn(laptop.request, baseURL!, email)).status()).toBe(200);

  await page.goto("/account");
  await openSection(page, "Change password");
  await ui.button("Save new password").click();
  await expect(ui.text("Enter your password.")).toBeVisible();
  await expect(ui.field("Current password")).toBeFocused();
  await ui.field("Current password").fill("not my password");
  await ui.field("New password").fill(NEW_PASSWORD);
  await ui.button("Save new password").click();
  await expect(ui.text("That is not your password.")).toBeVisible();
  await expect(ui.field("Current password")).toBeFocused();

  await ui.field("Current password").fill(PASSWORD);
  await ui.button("Save new password").click();
  await expect(ui.text("Your password is changed. Other devices were logged out.")).toBeVisible();
  await expect(ui.field("New password")).toHaveValue("");
  expect((await (await laptop.request.get("/api/v1/auth/me")).json()).user).toBeNull();
  await page.reload();
  await expect(ui.text(email)).toBeVisible();
  expect((await logIn(laptop.request, baseURL!, email, NEW_PASSWORD)).status()).toBe(200);

  await ui.button("Log out other devices").click();
  await expect(ui.text("Logged out on 1 other device.")).toBeVisible();
  await ui.button("Log out other devices").click();
  await expect(ui.text("No other device was logged in.")).toBeVisible();
  await laptop.close();
});

test("a new email must be confirmed, and the old one is told", async ({ page, ui, baseURL }) => {
  const email = await signUp(page.request, baseURL!);
  await query("UPDATE users SET email_verified_at = now() WHERE email = $1", [email]);
  const next = newEmail();
  created.push(next);

  await page.goto("/account");
  await openSection(page, "Change email");
  await ui.field("New email").fill(email.toUpperCase());
  await ui.field("Your password").first().fill(PASSWORD);
  await ui.button("Save new email").click();
  await expect(ui.text("This is your email already.")).toBeVisible();
  await ui.field("New email").fill(next);
  await ui.button("Save new email").click();
  await expect(ui.text("Your email is changed. Please confirm the new address.")).toBeVisible();
  await expect(ui.text("Please confirm your email.")).toBeVisible();
  await expect(ui.main.getByText(next).first()).toBeVisible();

  await page.goto(await linkIn(next, /^Confirm your new email for Bato$/));
  await ui.button("Confirm my email").click();
  await expect(ui.text("Your email is confirmed.")).toBeVisible();
  expect(await value("SELECT email_verified_at IS NOT NULL FROM users WHERE email = $1", [next])).toBe("true");
});

test("deleting the account needs the password and removes it", async ({ page, ui, baseURL }) => {
  const email = await signUp(page.request, baseURL!);
  await page.goto("/account");
  const card = ui.main.getByRole("region", { name: "Delete account" });
  await card.getByLabel("Your password").fill("not my password");
  await card.getByRole("button", { name: "Delete my account" }).click();
  await expect(card.getByText("That is not your password.")).toBeVisible();
  await card.getByLabel("Your password").fill(PASSWORD);
  await card.getByRole("button", { name: "Delete my account" }).click();
  await expect(ui.text("Your account is deleted. Thank you for using Bato.")).toBeVisible();
  await expect(ui.text("You are not logged in.")).toBeVisible();
  expect(await value("SELECT count(*) FROM users WHERE email = $1", [email])).toBe("0");
  await page.reload();
  await expect(ui.text("You are not logged in.")).toBeVisible();
});

test("the security sections are accessible and fit a phone, in both languages", async ({ page, ui, baseURL }) => {
  await signUp(page.request, baseURL!);
  await page.setViewportSize({ width: 375, height: 740 });
  for (const [path, open] of [["/account", ["Change password", "Change email"]], ["/ne/account", ["पासवर्ड बदल्नुहोस्", "इमेल बदल्नुहोस्"]]] as const) {
    await page.goto(path);
    for (const name of open) await ui.main.locator("summary", { hasText: name }).click();
    await expect(ui.main.locator("details[open]")).toHaveCount(2);
    await ui.expectNoSidewaysScroll();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect.soft(violations.flatMap(({ id, nodes }) => nodes.map((n) => `${id}: ${n.target.join(" ")}`)), path).toEqual([]);
  }
});
