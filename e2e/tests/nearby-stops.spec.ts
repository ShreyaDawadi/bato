import { expect, test } from "./fixtures.js";

// 220 m north of Demo Stop C.
const HERE = { latitude: 27.702, longitude: 85.3201 };

test("start from a stop near you", async ({ page, ui, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(HERE);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  const sent = page.waitForRequest(/\/stops\/nearby/);
  await ui.button("Find stops near me").click();
  // In the body, because web addresses end up in the logs of servers.
  expect(new URL((await sent).url()).search).toBe("");
  const near = ui.main.getByRole("region", { name: "Stops near you" }).getByRole("button");
  await expect(near.first()).toContainText(/Demo Stop C.*220 m away/);
  await ui.expectNoSidewaysScroll();
  await near.first().click();
  await expect(ui.field("From")).toHaveValue("Demo Stop C");
  await expect(ui.field("To")).toBeFocused();
  await ui.choose("To", "Demo Stop E");
  await ui.button("Find journeys").click();
  await expect(ui.heading("Demo Stop C to Demo Stop E")).toBeVisible();
});

test("no stop near you, and a failed request", async ({ page, ui, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 28.2096, longitude: 83.9856 }); // Pokhara
  await page.goto("/");
  await ui.button("Find stops near me").click();
  await expect(ui.text("No stop with a known bus within 3 km")).toBeVisible();
  await page.route("**/stops/nearby", (route) => route.abort());
  await ui.button("Find stops near me").click();
  await expect(ui.text("could not be loaded")).toBeVisible();
});

test("without permission, typing still works", async ({ page, ui }) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_found, failed) =>
      failed!(Object.setPrototypeOf({ code: 1 }, GeolocationPositionError.prototype));
  });
  await page.goto("/");
  await ui.button("Find stops near me").click();
  await expect(ui.text("Bato may not use your location")).toBeVisible();
  await ui.choose("From", "Demo Stop A");
  await expect(ui.field("From")).toHaveValue("Demo Stop A");
});
