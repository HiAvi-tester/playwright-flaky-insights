import type { HistoryEntry } from "../storage/index.js";
import { clusterFailures, type FailureCluster } from "./clustering.js";
import { analyzeFlakiness, type FlakyTest } from "./flakiness.js";
import { analyzePerformance, type SlowTest } from "./performance.js";

export interface SlowerTest {
  testKey: string;
  title: string;
  file: string;
  beforeP50Ms: number;
  afterP50Ms: number;
  /** % change of the median duration. */
  changePct: number;
}

export interface DiffResult {
  /** Runs in the newer window and in the baseline window before it. */
  currentRuns: number;
  baselineRuns: number;
  /** Flaky now, not flaky in the baseline. */
  newlyFlaky: FlakyTest[];
  /** Flaky in the baseline, no longer flaky or failing. */
  fixed: FlakyTest[];
  /** Always failing now, but not before. */
  newlyBroken: FlakyTest[];
  /** Median duration grew by at least `slowerPct` (and `slowerMinMs`). */
  slower: SlowerTest[];
  /** Failure signatures that appear now and did not appear in the baseline. */
  newClusters: FailureCluster[];
}

export interface DiffOptions {
  /** Runs per window (default 10). */
  window?: number;
  /** Report a test as slower when its median grew by at least this many percent (default 25). */
  slowerPct?: number;
  /** ...and by at least this many ms, so tiny tests don't trigger (default 100). */
  slowerMinMs?: number;
}

/**
 * Compare the newest `window` runs with the `window` runs before them.
 * Each half is analysed on its own with the normal flakiness / performance / clustering code,
 * so "flaky" here means exactly what it means in the main report.
 * With fewer than 2 runs in the baseline the comparison is meaningless, so it throws.
 */
export function diffHistory(history: HistoryEntry[], opts: DiffOptions = {}): DiffResult {
  const window = opts.window ?? 10;
  const slowerPct = opts.slowerPct ?? 25;
  const slowerMinMs = opts.slowerMinMs ?? 100;

  const runIds = [...new Set(history.map((h) => h.startedAt))].sort();
  const currentIds = new Set(runIds.slice(-window));
  const baselineIds = new Set(runIds.slice(-2 * window, -window));
  if (baselineIds.size < 2)
    throw new Error(
      `Need at least ${window + 2} runs to compare (newest ${window} vs. the runs before), have ${runIds.length}. ` +
        `Try a smaller --window.`,
    );

  const current = history.filter((h) => currentIds.has(h.startedAt));
  const baseline = history.filter((h) => baselineIds.has(h.startedAt));

  const curFlak = analyzeFlakiness(current);
  const baseFlak = analyzeFlakiness(baseline);
  const keys = (list: FlakyTest[], verdict: FlakyTest["verdict"]): Set<string> =>
    new Set(list.filter((t) => t.verdict === verdict).map((t) => t.testKey));

  const curFlaky = keys(curFlak, "flaky");
  const baseFlaky = keys(baseFlak, "flaky");
  const curBroken = keys(curFlak, "broken");
  const baseBroken = keys(baseFlak, "broken");

  const newlyFlaky = curFlak.filter((t) => t.verdict === "flaky" && !baseFlaky.has(t.testKey));
  const newlyBroken = curFlak.filter((t) => t.verdict === "broken" && !baseBroken.has(t.testKey));
  // "Fixed" means unstable before and clean now: not flaky and not broken in the newer window.
  const fixed = baseFlak.filter(
    (t) => t.verdict === "flaky" && !curFlaky.has(t.testKey) && !curBroken.has(t.testKey),
  );

  const baseSlow = new Map<string, SlowTest>(
    analyzePerformance(baseline).map((t) => [t.testKey, t]),
  );
  const slower: SlowerTest[] = [];
  for (const now of analyzePerformance(current)) {
    const before = baseSlow.get(now.testKey);
    if (!before || before.p50Ms === 0) continue;
    const delta = now.p50Ms - before.p50Ms;
    const changePct = (delta / before.p50Ms) * 100;
    if (delta >= slowerMinMs && changePct >= slowerPct)
      slower.push({
        testKey: now.testKey,
        title: now.title,
        file: now.file,
        beforeP50Ms: before.p50Ms,
        afterP50Ms: now.p50Ms,
        changePct,
      });
  }
  slower.sort((a, b) => b.changePct - a.changePct || a.testKey.localeCompare(b.testKey));

  const baseSigs = new Set(clusterFailures(baseline).map((c) => c.signature));
  const newClusters = clusterFailures(current).filter((c) => !baseSigs.has(c.signature));

  return {
    currentRuns: currentIds.size,
    baselineRuns: baselineIds.size,
    newlyFlaky,
    fixed,
    newlyBroken,
    slower,
    newClusters,
  };
}
