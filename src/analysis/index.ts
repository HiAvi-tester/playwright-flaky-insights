import type { HistoryEntry } from "../storage/index.js";
import { clusterFailures, type FailureCluster } from "./clustering.js";
import { diagnose, type Diagnosis } from "./diagnose.js";
import { analyzeFlakiness, type FlakyTest } from "./flakiness.js";
import { analyzePerformance, type SlowTest } from "./performance.js";

export * from "./clustering.js";
export * from "./diagnose.js";
export * from "./diff.js";
export * from "./filter.js";
export * from "./timeline.js";
export * from "./flakiness.js";
export * from "./gate.js";
export * from "./performance.js";

export interface Analysis {
  runCount: number;
  testCount: number;
  flaky: FlakyTest[];
  broken: FlakyTest[];
  slow: SlowTest[];
  clusters: FailureCluster[];
  /** Likely cause of each flaky or broken test. */
  diagnoses: Diagnosis[];
}

export function analyze(history: HistoryEntry[]): Analysis {
  const all = analyzeFlakiness(history);
  return {
    runCount: new Set(history.map((h) => h.runId)).size,
    testCount: new Set(history.map((h) => h.testKey)).size,
    flaky: all.filter((t) => t.verdict === "flaky"),
    broken: all.filter((t) => t.verdict === "broken"),
    slow: analyzePerformance(history),
    clusters: clusterFailures(history),
    diagnoses: diagnose(history, all),
  };
}
