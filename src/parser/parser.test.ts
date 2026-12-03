import { describe, expect, it } from "vitest";
import { parseReport } from "./index.js";

const result = (status: string, duration: number, message?: string) => ({
  status,
  duration,
  errors: message ? [{ message }] : [],
});

const report = {
  stats: { startTime: "2026-01-01T00:00:00.000Z", duration: 5000 },
  suites: [
    {
      title: "a.spec.ts",
      file: "a.spec.ts",
      specs: [],
      suites: [
        {
          title: "group",
          specs: [
            {
              title: "passes",
              tests: [
                { projectName: "chromium", status: "expected", results: [result("passed", 100)] },
              ],
            },
            {
              title: "flakes",
              tests: [
                {
                  projectName: "chromium",
                  status: "flaky",
                  results: [
                    result("failed", 50, "\u001b[31mExpected: 1\u001b[39m"),
                    result("passed", 70),
                  ],
                },
              ],
            },
            {
              title: "skipped",
              tests: [{ projectName: "chromium", status: "skipped", results: [] }],
            },
          ],
        },
      ],
    },
  ],
};

describe("parseReport", () => {
  const run = parseReport(report);

  it("reads run metadata", () => {
    expect(run.runId).toBe("2026-01-01T00:00:00.000Z");
    expect(run.durationMs).toBe(5000);
  });

  it("maps statuses to outcomes and builds titles", () => {
    expect(run.results.map((r) => [r.title, r.outcome])).toEqual([
      ["group > passes", "passed"],
      ["group > flakes", "flaky"],
      ["group > skipped", "skipped"],
    ]);
  });

  it("keeps the first failure's error (ANSI stripped) and the last attempt's duration", () => {
    const flaky = run.results[1]!;
    expect(flaky.errorMessage).toBe("Expected: 1");
    expect(flaky.attempts).toBe(2);
    expect(flaky.durationMs).toBe(70);
  });

  it("rejects non-reports", () => {
    expect(() => parseReport({})).toThrow(/Playwright/);
  });
});
