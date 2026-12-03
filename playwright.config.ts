// Docs: https://playwright.dev/docs/test-configuration
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  // Only Playwright specs live here; Vitest unit tests (from M3) live in src/.
  testDir: "./e2e",

  // Spread tests (even tests within one file) across workers.
  // This is what exposes the order-dependent test in e2e/flaky/.
  fullyParallel: true,

  // A failed test runs once more. Fail then pass => the JSON report says "flaky".
  retries: 1,

  // Fixed worker count = more comparable runs (local machines differ in CPU count).
  workers: 2,

  timeout: 30_000,

  reporter: [
    // Human-readable progress in the terminal.
    ["list"],
    // Machine-readable input for our analyser. The M2 collector copies this file into runs/.
    // Docs: https://playwright.dev/docs/test-reporters#json-reporter
    ["json", { outputFile: "pw-results/last-run.json" }],
  ],

  use: {
    // saucedemo marks elements with data-test="...", so page.getByTestId() should read that.
    testIdAttribute: "data-test",
    // Record a trace only when a test is retried: cheap normally, rich evidence when flaky.
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },

  // One browser keeps 10+ collector runs fast. Flakiness here is about the tests, not browsers.
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
