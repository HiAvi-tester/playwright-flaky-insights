import { test, expect } from "@playwright/test";

// The page shows "Hello World!" after a ~5 s loading bar (plus network time).
// A timeout this close to the real load time is a classic real-world flake:
// it passes on a fast day and fails on a slow one.
const TOO_TIGHT_TIMEOUT_MS = Number(process.env.TIMING_TIMEOUT_MS ?? 5_200);

test("timing: dynamic content with a tight timeout", async ({ page }) => {
  await page.goto("https://the-internet.herokuapp.com/dynamic_loading/1");
  await page.getByRole("button", { name: "Start" }).click();
  // #finish is in the page from the start, only hidden, and toHaveText ignores visibility.
  // So wait for it to be shown; that is the step that races the loading bar.
  await expect(page.locator("#finish")).toBeVisible({ timeout: TOO_TIGHT_TIMEOUT_MS });
  await expect(page.locator("#finish")).toHaveText("Hello World!");
});
