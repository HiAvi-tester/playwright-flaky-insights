import { test, expect } from "@playwright/test";

const BASE = "https://the-internet.herokuapp.com";

test.describe("the-internet (stable)", () => {
  test("checkbox can be toggled", async ({ page }) => {
    await page.goto(`${BASE}/checkboxes`);
    const first = page.locator("#checkboxes input").first();
    await expect(first).not.toBeChecked();
    await first.check();
    await expect(first).toBeChecked();
  });

  test("valid login reaches the secure area", async ({ page }) => {
    await page.goto(`${BASE}/login`);
    // Public demo credentials shown on the page itself.
    await page.locator("#username").fill("tomsmith");
    await page.locator("#password").fill("SuperSecretPassword!");
    await page.getByRole("button", { name: "Login" }).click();
    await expect(page.locator("#flash")).toContainText("You logged into a secure area!");
  });

  test("invalid login shows an error", async ({ page }) => {
    await page.goto(`${BASE}/login`);
    await page.locator("#username").fill("nobody");
    await page.locator("#password").fill("wrong");
    await page.getByRole("button", { name: "Login" }).click();
    await expect(page.locator("#flash")).toContainText("Your username is invalid!");
  });
});
