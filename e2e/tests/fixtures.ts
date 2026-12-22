/** What every test starts with: the `ui` helper, accounts, and a check for browser errors. */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { query } from "./database.js";

export { expect };
export const PASSWORD = "correct horse battery";
export const newEmail = () => `${randomUUID()}@e2e.test`;

type Account = { id: string; email: string };

/**
 * Finds things the way people do: by their label or text. Next.js keeps pages
 * you visited before in the document, hidden, so only visible ones count.
 */
export class Ui {
  constructor(readonly page: Page) {}

  private visible = (locator: Locator) => locator.filter({ visible: true }).first();
  get main(): Locator {
    return this.page.getByRole("main");
  }
  field = (label: string) => this.visible(this.page.getByLabel(label, { exact: true }));
  button = (name: string) => this.visible(this.page.getByRole("button", { name, exact: true }));
  text = (text: string | RegExp) => this.visible(this.page.getByText(text));
  heading = (name: string | RegExp) => this.visible(this.page.getByRole("heading", { name }));
  /** A link in the page itself. */
  link = (name: string | RegExp) => this.visible(this.main.getByRole("link", { name }));
  /** A link in the header. */
  nav = (name: string) =>
    this.visible(this.page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }));
  option = (name?: string | RegExp) => this.visible(this.page.getByRole("option", { name }));
  all = (selector: string) => this.page.locator(selector).filter({ visible: true });

  /** Types in a search field and takes the first match. */
  async choose(label: string, text: string): Promise<void> {
    await this.field(label).fill(text);
    await this.option(new RegExp(text, "i")).click();
  }

  /** Two clicks faster than React can redraw the page. */
  async doubleClick(button: Locator): Promise<void> {
    await button.evaluate((element: HTMLElement) => {
      element.click();
      element.click();
    });
  }

  async expectNoSidewaysScroll(): Promise<void> {
    const extra = await this.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(extra, `${this.page.url()} is too wide`).toBeLessThanOrEqual(0);
  }

  /** Counts requests from now on. */
  count(method: string, url: RegExp): { readonly total: number } {
    const counter = { total: 0 };
    this.page.on("request", (request) => {
      if (request.method() === method && url.test(request.url())) counter.total++;
    });
    return counter;
  }
}

type Fixtures = {
  /** Console messages that a test expects, on top of refused requests. One pattern:
   * Playwright would read a list in test.use() as a value with options. */
  expectedConsole: RegExp | null;
  ui: Ui;
  /** Creates an account and logs this browser in, without the login form. */
  signIn: (role?: "user" | "admin", displayName?: string) => Promise<Account>;
};

export const test = base.extend<Fixtures>({
  expectedConsole: [null, { option: true }],

  page: async ({ page, expectedConsole }, use) => {
    const problems: string[] = [];
    const expected = [
      // The browser itself reports every refused request; many tests want those.
      /Failed to load resource/,
      // Playwright's own note when the configuration blocks service workers.
      /^Service Worker registration blocked by Playwright$/,
      ...(expectedConsole ? [expectedConsole] : []),
    ];
    page.on("console", (message) => {
      if (["error", "warning"].includes(message.type()) && !expected.some((pattern) => pattern.test(message.text()))) {
        problems.push(message.text());
      }
    });
    page.on("pageerror", (error) => problems.push(String(error)));
    // Tests must not load pictures from the servers of OpenStreetMap.
    await page.route("https://tile.openstreetmap.org/**", (route) =>
      route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' }),
    );
    await use(page);
    expect(problems, "problems in the browser console").toEqual([]);
  },

  ui: async ({ page }, use) => use(new Ui(page)),

  signIn: async ({ context, baseURL }, use) => {
    const created: string[] = [];
    await use(async (role = "user", displayName = "Test Person") => {
      const email = newEmail();
      const [user] = await query<{ id: string }>(
        `INSERT INTO users (email, display_name, password_hash, role, email_verified_at)
         VALUES ($1, $2, '$argon2id$no-password', $3, now()) RETURNING id`,
        [email, displayName, role],
      );
      created.push(user!.id);
      const token = randomBytes(32).toString("base64url");
      await query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 day')", [
        createHash("sha256").update(token).digest(),
        user!.id,
      ]);
      await context.addCookies([{ name: "bato_session", value: token, url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
      return { id: user!.id, email };
    });
    // Changes of deleted admins would stay in the record without a name to find them by.
    await query("DELETE FROM admin_changes WHERE admin_id = ANY ($1::bigint[])", [created]);
    await query("DELETE FROM users WHERE id = ANY ($1::bigint[])", [created]);
  },
});
