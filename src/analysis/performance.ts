import type { HistoryEntry } from "../storage/index.js";

export interface SlowTest {
  testKey: string;
  title: string;
  file: string;
  samples: number;
  p50Ms: number;
  p95Ms: number;
  /** % change of the median, newest half of runs vs oldest half. null if < 4 samples. */
  trendPct: number | null;
}

/** Percentile with linear interpolation. `sorted` must be ascending; p in 0..100. */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const a = sorted[lo] as number;
  const b = sorted[hi] as number;
  return a + (b - a) * (idx - lo);
}

const asc = (a: number, b: number): number => a - b;

/** Slowest tests by p95. Only completed runs count (skipped and hard-failed runs distort timing). */
export function analyzePerformance(history: HistoryEntry[]): SlowTest[] {
  const byTest = new Map<string, HistoryEntry[]>();
  for (const h of history) {
    if (h.outcome !== "passed" && h.outcome !== "flaky") continue;
    const list = byTest.get(h.testKey) ?? [];
    list.push(h);
    byTest.set(h.testKey, list);
  }
  const out: SlowTest[] = [];
  for (const [testKey, entries] of byTest) {
    entries.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    const durations = entries.map((e) => e.durationMs);
    const sorted = [...durations].sort(asc);
    let trendPct: number | null = null;
    if (durations.length >= 4) {
      const mid = Math.floor(durations.length / 2);
      const older = percentile(durations.slice(0, mid).sort(asc), 50);
      const newer = percentile(durations.slice(-mid).sort(asc), 50);
      trendPct = older === 0 ? null : ((newer - older) / older) * 100;
    }
    const first = entries[0] as HistoryEntry;
    out.push({
      testKey,
      title: first.title,
      file: first.file,
      samples: durations.length,
      p50Ms: Math.round(percentile(sorted, 50)),
      p95Ms: Math.round(percentile(sorted, 95)),
      trendPct,
    });
  }
  return out.sort((a, b) => b.p95Ms - a.p95Ms || a.testKey.localeCompare(b.testKey));
}
