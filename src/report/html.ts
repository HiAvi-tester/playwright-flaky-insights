import { type Analysis, CAUSES } from "../analysis/index.js";
import { formatTrend } from "./format.js";

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const e = escapeHtml;

function table(headers: string[], rows: string[][]): string {
  if (rows.length === 0) return "<p class=muted>Nothing to show.</p>";
  const head = headers.map((h, i) => `<th${i > 0 ? " class=num" : ""}>${e(h)}</th>`).join("");
  const body = rows.map((r) => `<tr>${r.join("")}</tr>`).join("");
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}
const td = (s: string, cls = ""): string => `<td${cls ? ` class=${cls}` : ""}>${e(s)}</td>`;

/** Self-contained static dashboard: one file, no scripts, no network. */
export function renderHtml(a: Analysis, generatedAt = new Date()): string {
  const flaky = table(
    ["Test", "Score", "Flaky runs", "Failed runs", "Runs"],
    a.flaky.map((t) => [
      td(t.title),
      `<td class=num><span class=bar style="width:${Math.round(t.score * 100)}px"></span> ${(t.score * 100).toFixed(0)}%</td>`,
      td(String(t.flakyRuns), "num"),
      td(String(t.failedRuns), "num"),
      td(String(t.runs), "num"),
    ]),
  );
  const broken = table(
    ["Test", "Failed runs", "Runs"],
    a.broken.map((t) => [td(t.title), td(String(t.failedRuns), "num"), td(String(t.runs), "num")]),
  );
  const causes = a.diagnoses
    .map(
      (d) =>
        `<details><summary><b>${e(CAUSES[d.cause].label)}</b> · ${e(d.title)} ` +
        `<span class=muted>(${d.matching}/${d.errors} errors)</span></summary>` +
        `<p>${e(d.suggestion)}</p><pre>${e(d.evidence)}</pre></details>`,
    )
    .join("");
  const slow = table(
    ["Test", "p50", "p95", "Trend", "Samples"],
    a.slow.map((t) => [
      td(t.title),
      td(`${(t.p50Ms / 1000).toFixed(1)}s`, "num"),
      td(`${(t.p95Ms / 1000).toFixed(1)}s`, "num"),
      td(formatTrend(t.trendPct), "num"),
      td(String(t.samples), "num"),
    ]),
  );
  const clusters = a.clusters
    .map(
      (c) =>
        `<details><summary><b>${c.occurrences}×</b> <code>${e(c.signature)}</code></summary>` +
        `<p>${c.tests.map(e).join(", ")}</p><pre>${e(c.example)}</pre></details>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Flaky test report</title>
<style>
:root{color-scheme:light dark;--bg:#fff;--fg:#1f2328;--muted:#656d76;--line:#d0d7de;--accent:#bf3989}
@media (prefers-color-scheme:dark){:root{--bg:#0d1117;--fg:#e6edf3;--muted:#8d96a0;--line:#30363d;--accent:#db61a2}}
body{font:15px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--fg);max-width:960px;margin:2rem auto;padding:0 1rem}
h2{margin-top:2rem;border-bottom:1px solid var(--line);padding-bottom:.3rem}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:.4rem .6rem;border-bottom:1px solid var(--line)}
.num{text-align:right;font-variant-numeric:tabular-nums}.muted{color:var(--muted)}
.bar{display:inline-block;height:.7rem;background:var(--accent);border-radius:2px;vertical-align:middle}
pre{overflow:auto;background:color-mix(in srgb,var(--fg) 8%,transparent);padding:.6rem;border-radius:6px}
details{margin:.4rem 0}
</style></head><body>
<h1>Flaky test report</h1>
<p class=muted>${a.runCount} runs · ${a.testCount} tests · generated ${e(generatedAt.toISOString())}</p>
<h2>Flaky tests</h2>${flaky}
<h2>Consistently failing</h2>${broken}
<h2>Likely causes</h2>${causes || "<p class=muted>Nothing to diagnose.</p>"}
<h2>Slowest tests</h2>${slow}
<h2>Failures by root cause</h2>${clusters || "<p class=muted>No failures recorded.</p>"}
</body></html>
`;
}
