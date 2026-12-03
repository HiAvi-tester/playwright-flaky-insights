export const DEFAULT_FLAKE_RATE = 0.3;

/**
 * How often the random flaky test should fail, as a probability between 0 and 1.
 * Read from the FLAKE_RATE environment variable so we can tune it without editing code.
 */
export function getFlakeRate(): number {
  // TODO(me): implement this.
  //   Input:  process.env.FLAKE_RATE (a string, or undefined when not set)
  //   Output: a number from 0 to 1
  //   Rules:
  //     undefined or ""        -> DEFAULT_FLAKE_RATE
  //     "0.5"                  -> 0.5
  //     "0" / "1"              -> 0 / 1 (valid edge cases!)
  //     "abc" / "5" / "-1"     -> DEFAULT_FLAKE_RATE (and ideally console.warn why)
  //   Hints: Number("abc") is NaN, and Number.isFinite() rejects NaN and Infinity.
  //          Watch out: Number("") is 0, not NaN.
  return DEFAULT_FLAKE_RATE;
}
