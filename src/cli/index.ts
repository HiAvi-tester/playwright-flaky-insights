import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { analyze, parseThreshold, testsAboveThreshold } from "../analysis/index.js";
import {
  collectReport,
  DEFAULT_REPORT,
  DEFAULT_RUNS_DIR,
  runAndCollect,
} from "../collector/index.js";
import { renderHtml, renderJson, renderMarkdown } from "../report/index.js";
import { DEFAULT_DB, ingestDir, loadHistory, openDb } from "../storage/index.js";

const HELP = `flaky - find flaky and slow Playwright tests across many runs

Usage: flaky <command> [options]

Commands:
  collect [--runs N] [-- <playwright args>]
        Run the suite N times (default 1) and save each JSON report to runs/.
        With --no-run, just copy the existing ${DEFAULT_REPORT} into runs/.
  ingest   Load every report in runs/ into the SQLite database (idempotent).
  report   Print a Markdown summary; --out FILE writes it, --html FILE writes the dashboard,
           --json FILE writes the full analysis as JSON.
  all      ingest + report in one step (what CI uses).

Report options:
  --fail-above S   exit with code 2 if any flaky test scores above S (0..1), for CI gating

Common options:
  --db PATH        database file (default ${DEFAULT_DB})
  --runs-dir DIR   report folder (default ${DEFAULT_RUNS_DIR})
  --last N         only analyse the newest N runs
  --top N          rows per table (default 10)
  -h, --help
`;

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  console.error(`wrote ${path}`);
}

export function main(argv: string[]): number {
  const sep = argv.indexOf("--");
  const own = sep === -1 ? argv : argv.slice(0, sep);
  const passthrough = sep === -1 ? [] : argv.slice(sep + 1);

  const { values, positionals } = parseArgs({
    args: own,
    allowPositionals: true,
    options: {
      runs: { type: "string", default: "1" },
      "no-run": { type: "boolean", default: false },
      db: { type: "string", default: DEFAULT_DB },
      "runs-dir": { type: "string", default: DEFAULT_RUNS_DIR },
      last: { type: "string" },
      top: { type: "string", default: "10" },
      out: { type: "string" },
      html: { type: "string" },
      json: { type: "string" },
      "fail-above": { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const command = positionals[0];
  if (values.help || !command) {
    console.log(HELP);
    return command || values.help ? 0 : 1;
  }

  const positive = (name: string, v: string | undefined): number | undefined => {
    if (v === undefined) return undefined;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1)
      throw new Error(`--${name} must be a positive integer, got "${v}"`);
    return n;
  };

  switch (command) {
    case "collect": {
      if (values["no-run"])
        console.log(`saved ${collectReport(DEFAULT_REPORT, values["runs-dir"])}`);
      else runAndCollect(positive("runs", values.runs) ?? 1, passthrough);
      return 0;
    }
    case "ingest":
    case "report":
    case "all": {
      const threshold =
        values["fail-above"] === undefined ? undefined : parseThreshold(values["fail-above"]);
      const db = openDb(values.db);
      try {
        if (command !== "report") {
          const { added, skipped } = ingestDir(db, values["runs-dir"]);
          console.error(`ingested ${added} new run(s), ${skipped} already stored`);
          if (command === "ingest") return 0;
        }
        const analysis = analyze(loadHistory(db, positive("last", values.last)));
        const md = renderMarkdown(analysis, { top: positive("top", values.top) });
        if (values.out) write(values.out, md);
        else console.log(md);
        if (values.html) write(values.html, renderHtml(analysis));
        if (values.json) write(values.json, renderJson(analysis));
        if (threshold !== undefined) {
          const over = testsAboveThreshold(analysis.flaky, threshold);
          if (over.length > 0) {
            console.error(`${over.length} flaky test(s) score above ${threshold}:`);
            for (const t of over) console.error(`  ${t.score.toFixed(2)}  ${t.file} > ${t.title}`);
            return 2;
          }
        }
        return 0;
      } finally {
        db.close();
      }
    }
    default:
      console.error(`Unknown command "${command}"\n`);
      console.log(HELP);
      return 1;
  }
}
