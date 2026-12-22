/** Every page except admin also exists in Nepali, at the same address under /ne. */
import AxeBuilder from "@axe-core/playwright";
import { query, stopId, value } from "./database.js";
import { expect, test } from "./fixtures.js";

const demoRoute = () =>
  value("SELECT id FROM routes WHERE direction_label = 'A to E' AND verification_status = 'demo'");

test("the footer switches to the same page in the other language", async ({ page, ui }) => {
  await page.goto("/routes?q=demo");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("link", { name: "यो पृष्ठ नेपालीमा" }).click();

  await expect(page).toHaveURL(/\/ne\/routes\?q=demo$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ne");
  await expect(page).toHaveTitle("रुट · बाटो");
  await expect(ui.heading("रुट")).toBeVisible();
  await expect(ui.field("रुटको नाम वा नम्बर")).toHaveValue("demo");
  // Links on a Nepali page stay in Nepali.
  await ui.link(/Demo Circular/).first().click();
  await expect(page).toHaveURL(/\/ne\/routes\/\d+$/);
  await expect(ui.text("यात्राको क्रममा स्टपहरू")).toBeVisible();
  await expect(ui.main.getByText("डेमो स्टप A").first()).toBeVisible();

  const route = new URL(page.url()).pathname.replace("/ne", "");
  await page.getByRole("link", { name: "This page in English" }).click();
  await expect(page).toHaveURL(new RegExp(`${route}$`));
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(ui.text("Stops in travel order")).toBeVisible();
});

test("a journey is described in Nepali, with Nepali stop names first", async ({ page, ui }) => {
  await page.goto("/ne");
  await expect(ui.heading("काठमाडौँ घुम्ने सजिलो उपाय।")).toBeVisible();
  await ui.button("यात्रा खोज्नुहोस्").click();
  await expect(ui.text("सूचीबाट सुरु हुने स्टप छान्नुहोस्।")).toBeVisible();

  await ui.choose("कहाँबाट", "Demo Stop B");
  await expect(ui.field("कहाँबाट")).toHaveValue("डेमो स्टप B");
  await ui.choose("कहाँसम्म", "Demo Stop G");
  await ui.button("यात्रा खोज्नुहोस्").click();

  await expect(page).toHaveURL(/\/ne\/journeys\?from=.+&to=.+/);
  await expect(ui.heading("डेमो स्टप B देखि डेमो स्टप G सम्म")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /यात्रा भेटियो$/ })).toBeVisible();
  await expect(ui.text("यहाँ झर्नुहोस्").first()).toBeVisible();
  await expect(ui.text("नमुना डेटा।")).toBeVisible();
  // Numbers in Devanagari digits.
  await expect(ui.main.getByText(/[०-९]+ स्टप/).first()).toBeVisible();

  // A recent search keeps the Nepali names.
  await page.goto("/ne");
  await expect(ui.link("डेमो स्टप B देखि डेमो स्टप G सम्म")).toBeVisible();
  await page.goto("/");
  await expect(ui.link("Demo Stop B to Demo Stop G")).toBeVisible();
});

test("route lists and dates are in Nepali too", async ({ page, ui, signIn }) => {
  await page.goto("/ne/routes?q=demo");
  await expect(ui.main.getByText(/^डेमो स्टप A देखि डेमो स्टप E सम्म · [०-९]+ स्टप$/).first()).toBeVisible();

  // Midday, so the date is the same in every time zone.
  const { id } = await signIn();
  await query(
    `INSERT INTO suggestions (user_id, type, message, created_at)
     VALUES ($1, 'other', 'A suggestion with a known date', '2026-03-05T12:00:00Z')`,
    [id],
  );
  await page.goto("/ne/suggestions");
  await expect(ui.main.locator("time")).toHaveText("५ मार्च २०२६");
  await page.goto("/suggestions");
  await expect(ui.main.locator("time")).toHaveText("5 Mar 2026");
});

test("forms explain mistakes in Nepali", async ({ page, ui }) => {
  await page.goto("/ne/login");
  await ui.button("लग इन").click();
  await expect(ui.text("name@example.com जस्तो इमेल ठेगाना लेख्नुहोस्।")).toBeVisible();
  await expect(ui.text("आफ्नो पासवर्ड लेख्नुहोस्।")).toBeVisible();

  await ui.field("इमेल").fill("nobody@e2e.test");
  await ui.field("पासवर्ड").fill("wrong password");
  await ui.button("लग इन").click();
  await expect(ui.text("इमेल वा पासवर्ड गलत छ।")).toBeVisible();

  await page.goto("/ne/register");
  await ui.field("पासवर्ड").fill("short");
  await ui.button("खाता बनाउनुहोस्").click();
  await expect(ui.text("कम्तीमा १० अक्षर प्रयोग गर्नुहोस्।")).toBeVisible();
});

test("an old /en address leads to the plain one, and admin stays in English", async ({ page, ui, signIn }) => {
  await page.goto("/en/routes");
  await expect(page).toHaveURL(/\/routes$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.goto("/ne/nothing-here");
  await expect(ui.heading("पृष्ठ भेटिएन")).toBeVisible();
  await expect(page).toHaveTitle("पृष्ठ भेटिएन · बाटो");

  await signIn("admin");
  await page.goto("/ne/admin");
  await expect(ui.heading("Review suggestions")).toBeVisible();
  await expect(ui.main.locator("[lang=en]").first()).toBeVisible();
  await expect(ui.link("Stops").first()).toHaveAttribute("href", "/admin/stops");
});

test("Nepali pages are accessible and fit a phone", async ({ page, ui }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const [b, g] = [await stopId("Demo Stop B"), await stopId("Demo Stop G")];
  for (const [path, shows] of [
    ["/ne", "काठमाडौँ घुम्ने सजिलो उपाय।"],
    [`/ne/journeys?from=${b}&to=${g}`, "यहाँ झर्नुहोस्"],
    ["/ne/routes?q=demo", "Demo Circular"],
    [`/ne/routes/${await demoRoute()}`, "यात्राको क्रममा स्टपहरू"],
    ["/ne/login", "खाता छैन?"],
    ["/ne/suggestions", "तपाईंको सुझावलाई के भयो"],
    ["/ne/status", "चलिरहेको"],
  ]) {
    await page.goto(path!);
    await expect(ui.main.getByText(shows!).filter({ visible: true }).first(), path).toBeVisible();
    if (path!.startsWith("/ne/journeys")) await ui.button("नक्सामा देखाउनुहोस्").first().click();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect.soft(violations.flatMap(({ id, nodes }) => nodes.map((n) => `${id}: ${n.target.join(" ")}`)), path).toEqual([]);
    await ui.expectNoSidewaysScroll();
  }
});
