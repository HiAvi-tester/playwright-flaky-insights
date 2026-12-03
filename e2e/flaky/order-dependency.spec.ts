import { test, expect } from "@playwright/test";
import { loginToSaucedemo } from "../fixtures.js";

// ANTI-PATTERN on purpose: module-level state shared between tests.
// Each Playwright worker is a separate process with its own copy of this variable.
// So "consumer" only passes when it runs after "producer" in the SAME worker.
// With fullyParallel: true, that depends on scheduling. On retry, the test runs in a
// fresh worker where the variable is empty again.
let loggedInUser: string | undefined;

test("order: producer logs in and remembers the user", async ({ page }) => {
  await loginToSaucedemo(page, "standard_user");
  loggedInUser = "standard_user";
});

test("order: consumer relies on the producer's state", async ({ page }) => {
  await page.goto("https://www.saucedemo.com/");
  expect(loggedInUser, "state from the producer test is missing").toBe("standard_user");
});
