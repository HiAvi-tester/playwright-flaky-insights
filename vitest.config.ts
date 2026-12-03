import { defineConfig } from "vitest/config";

export default defineConfig({
  // Playwright specs live in e2e/ and must not be picked up by Vitest.
  test: { include: ["src/**/*.test.ts"] },
});
