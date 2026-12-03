/** How one test ended in one run, after retries. */
export type Outcome = "passed" | "failed" | "flaky" | "skipped";

/** One test in one run (all retry attempts collapsed into one record). */
export interface TestResult {
  /** Stable identity across runs: "file::describe > title::project". */
  testKey: string;
  file: string;
  title: string;
  project: string;
  outcome: Outcome;
  /** Number of attempts executed (1 = no retry). */
  attempts: number;
  /** Duration of the final attempt, in ms. */
  durationMs: number;
  /** Error from the first failed attempt (also kept when a retry later passed). */
  errorMessage: string | null;
}

export interface ParsedRun {
  /** Unique per run: the ISO start time written by Playwright. */
  runId: string;
  startedAt: string;
  durationMs: number;
  results: TestResult[];
}

export interface StoredRun extends ParsedRun {
  sourceFile: string;
}
