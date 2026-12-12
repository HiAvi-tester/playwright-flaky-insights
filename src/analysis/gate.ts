import type { FlakyTest } from "./flakiness.js";

/** Flaky tests whose score is strictly above the threshold (0..1), flakiest first. */
export function testsAboveThreshold(flaky: FlakyTest[], threshold: number): FlakyTest[] {
  return flaky.filter((t) => t.score > threshold).sort((a, b) => b.score - a.score);
}

/** Parse a score threshold option (--fail-above by default); must be a number from 0 to 1. */
export function parseThreshold(value: string, flag = "fail-above"): number {
  const n = Number(value);
  if (value.trim() === "" || !Number.isFinite(n) || n < 0 || n > 1)
    throw new Error(`--${flag} must be a number between 0 and 1, got "${value}"`);
  return n;
}
