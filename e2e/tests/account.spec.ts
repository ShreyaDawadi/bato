import { newEmail, expect, PASSWORD, test, type Ui } from "./fixtures.js";

// The only file that uses the real forms, because sign-ups are limited to 30
// per 15 minutes and address. Other tests use signIn().
async function register(ui: Ui, email: string, name = "Sita") {
  await ui.page.goto("/register");
  await ui.field("Name").fill(name);
  await ui.field("Email").fill(email);
  await ui.field("Password").fill(PASSWORD);
  await ui.button("Create account").click();
}

test("sign up, with mistakes explained", async ({ page, ui }) => {
  await page.goto("/");
  await ui.nav("Log in").click();
  await ui.link("Create one").click();
  await expect(page).toHaveTitle("Create an account · Bato");
  await ui.button("Create account").click();
  for (const message of ["Enter your name.", "Enter an email address", "Use at least 10 characters."]) {
    await expect(ui.text(message)).toBeVisible();
  }
  await expect(ui.field("Name")).toBeFocused();

  await ui.field("Name").fill("सीता Check");
  await ui.field("Email").fill("bad@x.y"); // passes in the browser, refused by the API
  await ui.field("Password").fill(PASSWORD);
  await ui.button("Show password").click();
  await expect(ui.field("Password")).toHaveAttribute("type", "text");
  await ui.button("Create account").click();
  await expect(ui.text("Enter an email address like")).toBeVisible();
  await expect(ui.field("Email")).toBeFocused();

  const email = newEmail();
  await ui.field("Email").fill(email.toUpperCase());
  await ui.field("Password").fill(PASSWORD);
  await ui.field("Password").press("Enter");
  await expect(ui.nav("Account")).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  const exposed = await page.evaluate(
    () => location.href + JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + document.cookie,
  );
  expect(exposed).not.toContain("horse");
  expect(exposed).not.toContain("bato_session");

  await ui.nav("Account").click();
  await expect(ui.text(email)).toBeVisible();
  await expect(ui.text("सीता Check")).toBeVisible();
  await page.reload();
  await expect(ui.text(email)).toBeVisible();
  await page.goto("/login");
  await expect(ui.text("You are logged in as")).toBeVisible();
});

test("log out, and log in again", async ({ page, ui }) => {
  const email = newEmail();
  await register(ui, email);
  await ui.nav("Account").click();
  await page.route("**/auth/logout", (route) => route.abort());
  await ui.button("Log out").click();
  await expect(ui.text("You are still logged in.")).toBeVisible();
  await expect(ui.nav("Account")).toBeVisible();
  await page.unroute("**/auth/logout");
  await ui.button("Log out").click();
  await expect(ui.text("You are not logged in.")).toBeVisible();
  await expect(ui.nav("Log in")).toBeVisible();
  await page.reload();
  await expect(ui.text("You are not logged in.")).toBeVisible();

  await ui.nav("Log in").click();
  await ui.field("Email").fill(email);
  await ui.field("Password").fill("wrong password");
  await ui.button("Log in").click();
  await expect(ui.text("Email or password is incorrect.")).toBeVisible();
  await expect(ui.field("Email")).toHaveValue(email);
  await expect(ui.field("Password")).toHaveValue("");

  for (const [status, body, message] of [
    [429, '{"error":{"code":"RATE_LIMITED"}}', "Too many attempts."],
    [500, "Internal Server Error", "Something went wrong."],
  ] as const) {
    await page.route("**/auth/login", (route) => route.fulfill({ status, body, contentType: "application/json" }));
    await ui.field("Password").fill(PASSWORD);
    await ui.button("Log in").click();
    await expect(ui.text(message)).toBeVisible();
    await page.unroute("**/auth/login");
  }

  const logins = ui.count("POST", /\/auth\/login$/);
  await ui.field("Password").fill(PASSWORD);
  await ui.doubleClick(ui.button("Log in"));
  await expect(ui.nav("Account")).toBeVisible();
  expect(logins.total).toBe(1);
});

test("an email can have one account; the forms fit on a phone", async ({ page, ui, signIn, context }) => {
  const { email } = await signIn();
  await context.clearCookies();
  await page.setViewportSize({ width: 375, height: 740 });
  await register(ui, email);
  await expect(ui.text("This email already has an account.")).toBeVisible();
  await expect(ui.field("Email")).toBeFocused();
  await ui.expectNoSidewaysScroll();
  await signIn();
  await page.goto("/account");
  await expect(ui.button("Log out")).toBeVisible();
  await ui.expectNoSidewaysScroll();
});

test("after login you go back to a page on this site, never elsewhere", async ({ page, ui, context }) => {
  const email = newEmail();
  await register(ui, email);
  await expect(ui.nav("Account")).toBeVisible();
  for (const [next, expected] of [
    ["/suggestions?type=other", "/suggestions?type=other"],
    ["https://evil.example", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["javascript:alert(1)", "/"],
  ] as const) {
    await context.clearCookies();
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await ui.field("Email").fill(email);
    await ui.field("Password").fill(PASSWORD);
    await ui.button("Log in").click();
    await expect(page, next).toHaveURL(expected);
  }
});

test("someone is a guest when the login check fails", async ({ page, ui }) => {
  await page.route("**/auth/me", (route) => route.abort());
  await page.goto("/");
  await expect(ui.nav("Log in")).toBeVisible();
});
