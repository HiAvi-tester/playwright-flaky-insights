import { test, expect } from "@playwright/test";
import { getFlakeRate } from "./flake-rate.js";

// Simulates an unreliable backend: the page works, but "the service" randomly fails.
test("random: unreliable service", async ({ page }) => {
  await page.goto("https://the-internet.herokuapp.com/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to the-internet");

  const serviceFailed = Math.random() < getFlakeRate();
  // The 2nd argument to expect() is a custom message that appears in the error (and in the JSON report).
  expect(serviceFailed, "simulated random service failure").toBe(false);
});
