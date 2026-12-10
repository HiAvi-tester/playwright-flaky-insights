import type { HistoryEntry } from "../storage/index.js";
import type { Outcome } from "../types/index.js";
import { errorSignature } from "./clustering.js";
import { analyzeFlakiness, type FlakyTest } from "./flakiness.js";
import { analyzePerformance } from "./performance.js";

export interface TimelineRun {
  runId: string;
  startedAt: string;
  outcome: Outcome;
  attempts: number;
  durationMs: number;
  /** Masked first error line, or null if the run had no error. */
  signature: string | null;
}

export interface TestTimeline {
  testKey: string;
  title: string;
  file: string;
  project: string;
  /** Oldest first. */
  runs: TimelineRun[];
  /** Flakiness verdict; null if the test never failed or retried (or ran too few times). */
  flakiness: FlakyTest | null;
  p50Ms: number | null;
  p95Ms: number | null;
  /** Each distinct error signature with how many runs hit it, most common first. */
  errors: { signature: string; count: number }[];
}

/** Distinct tests whose key or title contains `query` (case-insensitive). */
export function findTests(
  history: HistoryEntry[],
  query: string,
): { testKey: string; title: string; file: string }[] {
  const q = query.trim().toLowerCase();
  if (q === "") return [];
  const found = new Map<string, { testKey: string; title: string; file: string }>();
  for (const h of history) {
    if (found.has(h.testKey)) continue;
    if (h.testKey.toLowerCase().includes(q) || h.title.toLowerCase().includes(q))
      found.set(h.testKey, { testKey: h.testKey, title: h.title, file: h.file });
  }
  return [...found.values()].sort((a, b) => a.testKey.localeCompare(b.testKey));
}

/** Everything known about one test (exact `testKey`), or null if it never ran. */
export function testTimeline(history: HistoryEntry[], testKey: string): TestTimeline | null {
  const entries = history
    .filter((h) => h.testKey === testKey)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const first = entries[0];
  if (!first) return null;

  // Score against the whole history so recency weights match the main report.
  const flakiness = analyzeFlakiness(history).find((t) => t.testKey === testKey) ?? null;
  const perf = analyzePerformance(entries)[0] ?? null;

  const counts = new Map<string, number>();
  const runs = entries.map<TimelineRun>((e) => {
    const signature = e.errorMessage ? errorSignature(e.errorMessage) : null;
    if (signature) counts.set(signature, (counts.get(signature) ?? 0) + 1);
    return {
      runId: e.runId,
      startedAt: e.startedAt,
      outcome: e.outcome,
      attempts: e.attempts,
      durationMs: e.durationMs,
      signature,
    };
  });

  return {
    testKey,
    title: first.title,
    file: first.file,
    project: first.project,
    runs,
    flakiness,
    p50Ms: perf?.p50Ms ?? null,
    p95Ms: perf?.p95Ms ?? null,
    errors: [...counts]
      .map(([signature, count]) => ({ signature, count }))
      .sort((a, b) => b.count - a.count || a.signature.localeCompare(b.signature)),
  };
}
