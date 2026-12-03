// Custom fixtures. Docs: https://playwright.dev/docs/test-fixtures
import { test as base, expect, type Page } from "@playwright/test";

export const SAUCEDEMO_URL = "https://www.saucedemo.com/";
// Public demo password printed on the saucedemo login page.
export const SAUCEDEMO_PASSWORD = "secret_sauce";

/** Logs in through the real UI and waits until the product list is shown. */
export async function loginToSaucedemo(page: Page, username: string): Promise<void> {
  await page.goto(SAUCEDEMO_URL);
  await page.getByTestId("username").fill(username);
  await page.getByTestId("password").fill(SAUCEDEMO_PASSWORD);
  await page.getByTestId("login-button").click();
  await expect(page.getByTestId("title")).toHaveText("Products");
}

// The <{ loggedInPage: Page }> part is a generic type argument: it tells TypeScript
// which extra fixtures this `test` provides, so `({ loggedInPage })` is typed as Page.
type SaucedemoFixtures = {
  loggedInPage: Page;
};

export const test = base.extend<SaucedemoFixtures>({
  loggedInPage: async ({ page }, use) => {
    await loginToSaucedemo(page, "standard_user");
    // Everything before use() is setup; the test runs "inside" use().
    await use(page);
  },
});

export { expect };
