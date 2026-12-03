import type { HistoryEntry } from "./storage/index.js";
import type { Outcome } from "./types/index.js";

/** Build a history for one test from a list of outcomes, oldest first. */
export function makeHistory(
  title: string,
  outcomes: Outcome[],
  opts: { durations?: number[]; error?: string } = {},
): HistoryEntry[] {
  return outcomes.map((outcome, i) => ({
    runId: `2026-01-01T00:00:${String(i).padStart(2, "0")}.000Z`,
    startedAt: `2026-01-01T00:00:${String(i).padStart(2, "0")}.000Z`,
    testKey: `f.spec.ts::${title}::chromium`,
    file: "f.spec.ts",
    title,
    project: "chromium",
    outcome,
    attempts: outcome === "flaky" ? 2 : 1,
    durationMs: opts.durations?.[i] ?? 1000,
    errorMessage: outcome === "passed" || outcome === "skipped" ? null : (opts.error ?? "boom"),
  }));
}
