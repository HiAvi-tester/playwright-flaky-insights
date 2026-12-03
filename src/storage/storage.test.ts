import { describe, expect, it } from "vitest";
import { parseReport } from "../parser/index.js";
import { listRuns, loadHistory, openDb, saveRun } from "./index.js";

const run = parseReport({
  stats: { startTime: "2026-01-01T00:00:00.000Z", duration: 10 },
  suites: [
    {
      title: "a.spec.ts",
      file: "a.spec.ts",
      specs: [
        {
          title: "t",
          tests: [
            { projectName: "c", status: "expected", results: [{ status: "passed", duration: 5 }] },
          ],
        },
      ],
    },
  ],
});

describe("storage", () => {
  it("round-trips a run and ignores duplicates", () => {
    const db = openDb(":memory:");
    expect(saveRun(db, run)).toBe(true);
    expect(saveRun(db, run)).toBe(false);
    expect(listRuns(db)).toHaveLength(1);
    const [h] = loadHistory(db);
    expect(h).toMatchObject({ title: "t", outcome: "passed", durationMs: 5, errorMessage: null });
  });
});
