import { defineConfig, devices } from "@playwright/test";

const inCI = Boolean(process.env.CI);

/** Run with `npm run test:e2e` in the repository root; see docs/testing.md. */
export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  forbidOnly: inCI,
  // A test that only passes the second time is reported as "flaky".
  retries: inCI ? 1 : 0,
  // Files run side by side; the tests inside one file run one after another.
  workers: inCI ? 2 : 4,
  reporter: inCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Requests that the service worker answers cannot be intercepted with page.route();
    // tests/offline.spec.ts allows it.
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // E2E_CHANNEL=msedge or chrome uses an installed browser instead of
        // the one from "npx playwright install chromium".
        channel: process.env.E2E_CHANNEL || undefined,
      },
    },
    {
      // The engine of Safari, and of every browser on an iPhone.
      name: "webkit",
      use: devices["Desktop Safari"],
      // Both use the same database, so one starts when the other is done.
      dependencies: ["chromium"],
    },
  ],
});
