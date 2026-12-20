import { describe, expect, it } from "vitest";
import { parseReport } from "../parser/index.js";
import { listRuns, loadHistory, openDb, pruneRuns, saveRun } from "./index.js";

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

describe("pruneRuns", () => {
  const at = (day: number) => {
    const startedAt = `2026-01-0${day}T00:00:00.000Z`;
    return { ...run, runId: startedAt, startedAt };
  };
  const filled = () => {
    const db = openDb(":memory:");
    for (const day of [2, 1, 3]) saveRun(db, at(day));
    return db;
  };

  it("removes the oldest runs and their results, keeping the newest", () => {
    const db = filled();
    expect(pruneRuns(db, 1).map((r) => r.runId)).toEqual([at(1).runId, at(2).runId]);
    expect(listRuns(db).map((r) => r.runId)).toEqual([at(3).runId]);
    expect(loadHistory(db)).toHaveLength(1);
    expect(db.prepare("SELECT COUNT(*) AS n FROM test_results").get()).toEqual({ n: 1 });
  });

  it("does not let a pruned run be ingested again", () => {
    const db = filled();
    pruneRuns(db, 2);
    expect(saveRun(db, at(1))).toBe(false);
    expect(listRuns(db)).toHaveLength(2);
  });

  it("changes nothing on a dry run", () => {
    const db = filled();
    expect(pruneRuns(db, 1, true)).toHaveLength(2);
    expect(listRuns(db)).toHaveLength(3);
  });

  it("does nothing when there are not more runs than keep", () => {
    const db = filled();
    expect(pruneRuns(db, 3)).toEqual([]);
    expect(pruneRuns(db, 10)).toEqual([]);
    expect(listRuns(db)).toHaveLength(3);
  });

  it("rejects a keep that would delete everything", () => {
    expect(() => pruneRuns(filled(), 0)).toThrow(/positive integer/);
  });
});
