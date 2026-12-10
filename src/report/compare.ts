import type { DiffResult, TestTimeline } from "../analysis/index.js";
import { formatTrend } from "./format.js";

const secs = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;
const cell = (s: string): string => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

/** Markdown summary of what changed between the baseline window and the newest window. */
export function renderDiff(d: DiffResult): string {
  const lines: string[] = ["## Flaky test changes", ""];
  lines.push(
    `Newest **${d.currentRuns}** runs compared with the **${d.baselineRuns}** runs before them.`,
    "",
  );

  const section = (title: string, items: string[], none: string): void => {
    lines.push(`### ${title}`, "");
    if (items.length === 0) lines.push(none, "");
    else lines.push(...items, "");
  };

  section(
    "Newly flaky",
    d.newlyFlaky.map(
      (t) =>
        `- ${cell(t.title)} (flaky in ${t.flakyRuns}/${t.runs} runs, failed in ${t.failedRuns})`,
    ),
    "None.",
  );
  section(
    "Newly failing every run",
    d.newlyBroken.map((t) => `- ${cell(t.title)} (failed ${t.failedRuns}/${t.runs} runs)`),
    "None.",
  );
  section(
    "Fixed",
    d.fixed.map((t) => `- ${cell(t.title)} (was flaky in ${t.flakyRuns}/${t.runs} runs)`),
    "None.",
  );
  section(
    "Slower",
    d.slower.map(
      (t) =>
        `- ${cell(t.title)}: ${secs(t.beforeP50Ms)} → ${secs(t.afterP50Ms)} (${formatTrend(t.changePct)})`,
    ),
    "None.",
  );
  section(
    "New failure causes",
    d.newClusters.map(
      (c) =>
        `- **${c.occurrences}×** \`${c.signature.replace(/`/g, "'")}\` — ${c.tests.map(cell).join(", ")}`,
    ),
    "None.",
  );
  return lines.join("\n");
}

const SYMBOL: Record<string, string> = {
  passed: "pass ",
  flaky: "FLAKY",
  failed: "FAIL ",
  skipped: "skip ",
};

/** Plain-text history of one test, one line per run, oldest first. */
export function renderTimeline(t: TestTimeline): string {
  const lines: string[] = [`${t.title}`, `  ${t.file} [${t.project}]`, ""];

  if (t.flakiness)
    lines.push(
      `Verdict: ${t.flakiness.verdict}, score ${(t.flakiness.score * 100).toFixed(0)}% ` +
        `(${t.flakiness.flakyRuns} flaky + ${t.flakiness.failedRuns} failed of ${t.flakiness.runs} runs)`,
    );
  else lines.push("Verdict: stable (never failed or retried)");
  if (t.p50Ms !== null && t.p95Ms !== null)
    lines.push(`Duration: p50 ${secs(t.p50Ms)}, p95 ${secs(t.p95Ms)}`);
  lines.push("", "Runs (oldest first):");
  for (const r of t.runs) {
    const retry = r.attempts > 1 ? `  (${r.attempts} attempts)` : "";
    lines.push(
      `  ${r.startedAt}  ${SYMBOL[r.outcome] ?? r.outcome}  ${secs(r.durationMs).padStart(6)}${retry}`,
    );
  }
  if (t.errors.length > 0) {
    lines.push("", "Errors:");
    for (const e of t.errors) lines.push(`  ${e.count}x  ${e.signature}`);
  }
  return lines.join("\n") + "\n";
}
