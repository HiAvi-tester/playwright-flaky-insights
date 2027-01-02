import { type Analysis, CAUSES } from "../analysis/index.js";
import { formatTrend } from "./format.js";

const pct = (n: number): string => `${(n * 100).toFixed(0)}%`;
const secs = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;
const cell = (s: string): string => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

export interface ReportOptions {
  top?: number;
}

export function renderMarkdown(a: Analysis, opts: ReportOptions = {}): string {
  const top = opts.top ?? 10;
  const lines: string[] = ["## Flaky test report", ""];
  lines.push(`Analysed **${a.runCount}** runs and **${a.testCount}** tests.`, "");

  lines.push("### Flaky tests", "");
  if (a.flaky.length === 0) lines.push("None found. :tada:", "");
  else {
    lines.push(
      "| Test | Score | Flaky runs | Failed runs | Runs |",
      "| --- | ---: | ---: | ---: | ---: |",
    );
    for (const t of a.flaky.slice(0, top)) {
      lines.push(
        `| ${cell(t.title)} | ${pct(t.score)} | ${t.flakyRuns} | ${t.failedRuns} | ${t.runs} |`,
      );
    }
    lines.push("");
  }

  if (a.broken.length > 0) {
    lines.push("### Consistently failing", "");
    for (const t of a.broken.slice(0, top))
      lines.push(`- ${cell(t.title)} (failed ${t.failedRuns}/${t.runs} runs)`);
    lines.push("");
  }

  if (a.diagnoses.length > 0) {
    lines.push("### Likely causes", "");
    lines.push(
      "| Test | Likely cause | Errors matching | Suggested fix |",
      "| --- | --- | ---: | --- |",
    );
    for (const d of a.diagnoses.slice(0, top)) {
      lines.push(
        `| ${cell(d.title)} | ${CAUSES[d.cause].label} | ${d.matching}/${d.errors} | ${cell(d.suggestion)} |`,
      );
    }
    lines.push("");
  }

  lines.push("### Slowest tests", "");
  if (a.slow.length === 0) lines.push("No timing data.", "");
  else {
    lines.push("| Test | p50 | p95 | Trend |", "| --- | ---: | ---: | ---: |");
    for (const t of a.slow.slice(0, top)) {
      const trend = formatTrend(t.trendPct);
      lines.push(`| ${cell(t.title)} | ${secs(t.p50Ms)} | ${secs(t.p95Ms)} | ${trend} |`);
    }
    lines.push("");
  }

  lines.push("### Failures by root cause", "");
  if (a.clusters.length === 0) lines.push("No failures recorded.", "");
  else {
    for (const c of a.clusters.slice(0, top)) {
      lines.push(
        `- **${c.occurrences}×** \`${c.signature.replace(/`/g, "'")}\` — ${c.tests.map(cell).join(", ")}`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}
