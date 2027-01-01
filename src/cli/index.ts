import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import {
  analyze,
  diffHistory,
  filterHistory,
  findTests,
  parseThreshold,
  testsAboveThreshold,
  testTimeline,
} from "../analysis/index.js";
import {
  collectReport,
  DEFAULT_REPORT,
  DEFAULT_RUNS_DIR,
  runAndCollect,
} from "../collector/index.js";
import {
  renderDiagnoses,
  renderDiff,
  renderHtml,
  renderJson,
  parseQuarantineFormat,
  renderMarkdown,
  renderQuarantine,
  renderTimeline,
} from "../report/index.js";
import {
  type Db,
  DEFAULT_DB,
  type HistoryEntry,
  ingestDir,
  loadHistory,
  openDb,
  pruneRuns,
} from "../storage/index.js";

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
  prune --keep N
           Delete all but the newest N runs from the database. --dry-run only shows what
           would be removed. Pruned runs are not re-ingested.
  diagnose
           Likely cause of each flaky or broken test (timing, locator, network, ...), with
           the evidence and a suggested fix. --out FILE writes it.
  quarantine
           List flaky tests scoring above --threshold (default 0.3), flakiest first.
           --format list (default) | json | grep. "grep" prints a regex for
           'npx playwright test --grep-invert "<regex>"' that skips exactly those tests.
  diff     What changed: newest --window runs (default 10) vs. the runs before them:
           newly flaky, fixed, slower, new failure causes. --out FILE writes it.
  show <text>
           Run-by-run history of one test (matched by part of its title or file).

Report options:
  --fail-above S   exit with code 2 if any flaky test scores above S (0..1), for CI gating

Common options:
  --db PATH        database file (default ${DEFAULT_DB})
  --runs-dir DIR   report folder (default ${DEFAULT_RUNS_DIR})
  --last N         only analyse the newest N runs
  --project NAME   only this Playwright project, e.g. chromium (report, all, diagnose, quarantine, diff, show)
  --file TEXT      only spec files whose path contains TEXT (same commands)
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
      keep: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      db: { type: "string", default: DEFAULT_DB },
      "runs-dir": { type: "string", default: DEFAULT_RUNS_DIR },
      last: { type: "string" },
      project: { type: "string" },
      file: { type: "string" },
      top: { type: "string", default: "10" },
      window: { type: "string", default: "10" },
      threshold: { type: "string", default: "0.3" },
      format: { type: "string", default: "list" },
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

  // Every analysis command reads history through this, so --project / --file work everywhere.
  const history = (db: Db, last?: number): HistoryEntry[] =>
    filterHistory(loadHistory(db, last), { project: values.project, file: values.file });

  switch (command) {
    case "collect": {
      if (values["no-run"])
        console.log(`saved ${collectReport(DEFAULT_REPORT, values["runs-dir"])}`);
      else
        runAndCollect(
          positive("runs", values.runs) ?? 1,
          passthrough,
          console.log,
          values["runs-dir"],
        );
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
        const analysis = analyze(history(db, positive("last", values.last)));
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
    case "prune": {
      const keep = positive("keep", values.keep);
      if (keep === undefined) {
        console.error("Usage: flaky prune --keep N [--dry-run]");
        return 1;
      }
      const db = openDb(values.db);
      try {
        const removed = pruneRuns(db, keep, values["dry-run"]);
        const verb = values["dry-run"] ? "would remove" : "removed";
        console.log(`${verb} ${removed.length} run(s), keeping the newest ${keep}`);
        for (const r of removed) console.log(`  ${r.startedAt}`);
        return 0;
      } finally {
        db.close();
      }
    }
    case "diagnose": {
      const db = openDb(values.db);
      try {
        const out = renderDiagnoses(analyze(history(db, positive("last", values.last))).diagnoses);
        if (values.out) write(values.out, out);
        else process.stdout.write(out);
        return 0;
      } finally {
        db.close();
      }
    }
    case "quarantine": {
      const threshold = parseThreshold(values.threshold, "threshold");
      const format = parseQuarantineFormat(values.format);
      const db = openDb(values.db);
      try {
        const { flaky } = analyze(history(db, positive("last", values.last)));
        const out = renderQuarantine(testsAboveThreshold(flaky, threshold), format);
        if (values.out) write(values.out, out);
        else process.stdout.write(out);
        return 0;
      } finally {
        db.close();
      }
    }
    case "diff": {
      const db = openDb(values.db);
      try {
        const md = renderDiff(
          diffHistory(history(db), { window: positive("window", values.window) }),
        );
        if (values.out) write(values.out, md);
        else console.log(md);
        return 0;
      } finally {
        db.close();
      }
    }
    case "show": {
      const query = positionals.slice(1).join(" ");
      if (!query) {
        console.error("Usage: flaky show <part of a test title or file>");
        return 1;
      }
      const db = openDb(values.db);
      try {
        const entries = history(db, positive("last", values.last));
        const matches = findTests(entries, query);
        const [only, ...others] = matches;
        if (!only) {
          console.error(`No test matches "${query}".`);
          return 1;
        }
        if (others.length > 0) {
          console.error(`${matches.length} tests match "${query}"; be more specific:`);
          for (const m of matches) console.error(`  ${m.file} > ${m.title}`);
          return 1;
        }
        const timeline = testTimeline(entries, only.testKey);
        if (timeline) console.log(renderTimeline(timeline));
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
