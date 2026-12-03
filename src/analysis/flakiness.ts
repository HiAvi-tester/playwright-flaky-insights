import type { HistoryEntry } from "../storage/index.js";

export interface FlakyTest {
  testKey: string;
  title: string;
  file: string;
  /** Runs in which the test actually executed (not skipped). */
  runs: number;
  /** Runs where it failed first and passed on retry. */
  flakyRuns: number;
  /** Runs where it failed even after retries. */
  failedRuns: number;
  /** 0..1, recency-weighted share of unstable runs. Higher = flakier. */
  score: number;
  /** "flaky": unstable but sometimes green. "broken": never passed in any run. */
  verdict: "flaky" | "broken";
}

export interface FlakinessOptions {
  /** Newer runs count more: a run N runs ago has weight 0.5^(N / halfLife). */
  halfLifeRuns?: number;
  /** Ignore tests seen in fewer executed runs than this. */
  minRuns?: number;
}

/**
 * Flakiness score
 * ---------------
 * A run is "unstable" for a test if it needed a retry (flaky) or failed outright.
 * score = sum(weight * unstable) / sum(weight), with weight decaying by run age,
 * so a test fixed last week fades out of the ranking while a newly flaky one rises fast.
 *
 * A test that never passed in any run is "broken", not flaky: it is deterministic, so it is
 * kept out of the flaky ranking (verdict "broken") and listed separately.
 */
export function analyzeFlakiness(
  history: HistoryEntry[],
  opts: FlakinessOptions = {},
): FlakyTest[] {
  const halfLife = opts.halfLifeRuns ?? 10;
  const minRuns = opts.minRuns ?? 2;

  const runOrder = [...new Set(history.map((h) => h.startedAt))].sort();
  const age = new Map(runOrder.map((id, i) => [id, runOrder.length - 1 - i]));

  const byTest = new Map<string, HistoryEntry[]>();
  for (const h of history) {
    if (h.outcome === "skipped") continue;
    const list = byTest.get(h.testKey) ?? [];
    list.push(h);
    byTest.set(h.testKey, list);
  }

  const out: FlakyTest[] = [];
  for (const [testKey, entries] of byTest) {
    if (entries.length < minRuns) continue;
    let weightSum = 0;
    let unstableSum = 0;
    let flakyRuns = 0;
    let failedRuns = 0;
    let everPassed = false;
    for (const e of entries) {
      const w = Math.pow(0.5, (age.get(e.startedAt) ?? 0) / halfLife);
      const unstable = e.outcome !== "passed";
      weightSum += w;
      if (unstable) unstableSum += w;
      if (e.outcome === "flaky") flakyRuns++;
      if (e.outcome === "failed") failedRuns++;
      if (e.outcome !== "failed") everPassed = true;
    }
    if (flakyRuns + failedRuns === 0) continue;
    const first = entries[0] as HistoryEntry;
    out.push({
      testKey,
      title: first.title,
      file: first.file,
      runs: entries.length,
      flakyRuns,
      failedRuns,
      score: weightSum === 0 ? 0 : unstableSum / weightSum,
      verdict: everPassed ? "flaky" : "broken",
    });
  }
  return out.sort(
    (a, b) => b.score - a.score || b.runs - a.runs || a.testKey.localeCompare(b.testKey),
  );
}
