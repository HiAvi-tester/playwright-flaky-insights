import type { HistoryEntry } from "../storage/index.js";

export interface FailureCluster {
  signature: string;
  /** Number of failed attempts' runs (a flaky run that errored once counts once). */
  occurrences: number;
  tests: string[];
  example: string;
}

/**
 * Reduce an error message to a signature so "same root cause" errors collapse together.
 * Keeps the first meaningful line and masks the parts that change between runs.
 */
export function errorSignature(message: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = message.replace(/\u001b\[[0-9;]*m/g, "");
  const line =
    clean
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l && !/^(error:?|at )\s*$/i.test(l)) ?? "unknown error";
  return line
    .replace(/https?:\/\/\S+/g, "<url>")
    .replace(/\b[0-9a-f]{8,}\b/gi, "<hex>")
    .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, "<str>")
    .replace(/\d+(\.\d+)?/g, "<n>")
    .replace(/\s+/g, " ")
    .slice(0, 200);
}

export function clusterFailures(history: HistoryEntry[]): FailureCluster[] {
  const clusters = new Map<string, { occ: number; tests: Set<string>; example: string }>();
  for (const h of history) {
    if (!h.errorMessage) continue;
    const sig = errorSignature(h.errorMessage);
    const c = clusters.get(sig) ?? { occ: 0, tests: new Set<string>(), example: h.errorMessage };
    c.occ++;
    c.tests.add(h.title);
    clusters.set(sig, c);
  }
  return [...clusters]
    .map(([signature, c]) => ({
      signature,
      occurrences: c.occ,
      tests: [...c.tests].sort(),
      example: c.example.split("\n").slice(0, 6).join("\n"),
    }))
    .sort((a, b) => b.occurrences - a.occurrences || a.signature.localeCompare(b.signature));
}
