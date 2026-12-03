import { test, expect, loginToSaucedemo, SAUCEDEMO_URL, SAUCEDEMO_PASSWORD } from "../fixtures.js";

test.describe("saucedemo (stable)", () => {
  test("standard user can log in", async ({ page }) => {
    await loginToSaucedemo(page, "standard_user");
    await expect(page).toHaveURL(/inventory\.html/);
  });

  test("locked out user sees an error", async ({ page }) => {
    await page.goto(SAUCEDEMO_URL);
    await page.getByTestId("username").fill("locked_out_user");
    await page.getByTestId("password").fill(SAUCEDEMO_PASSWORD);
    await page.getByTestId("login-button").click();
    await expect(page.getByTestId("error")).toContainText("locked out");
  });

  // Deliberately slow (the site delays this user on purpose): duration data for M6.
  test("performance glitch user can log in", async ({ page }) => {
    await loginToSaucedemo(page, "performance_glitch_user");
    await expect(page).toHaveURL(/inventory\.html/);
  });

  // test.fixme = "known to need work": Playwright skips it and reports it as skipped.
  // Change it to test(...) once you've written the body.
  test.fixme("adding an item shows cart badge 1", async ({ loggedInPage }) => {
    // TODO(me): write this test body.
    //   1. Click the "Add to cart" button for the Sauce Labs Backpack.
    //      Hint: use loggedInPage.getByTestId(...). Find the data-test value with
    //      DevTools or `npx playwright codegen https://www.saucedemo.com`.
    //   2. Assert the cart badge shows "1" with a web-first assertion
    //      (one that auto-retries, e.g. toHaveText), not textContent() + toBe().
    //   Expected: the test passes, and `npx playwright test saucedemo` shows it as passed.
    void loggedInPage; // remove this line when you implement the test
  });
});
