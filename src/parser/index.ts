import type { Outcome, ParsedRun, TestResult } from "../types/index.js";

// Minimal shape of Playwright's JSON reporter output (only the fields we read).
// Docs: https://playwright.dev/docs/test-reporters#json-reporter
interface PwError {
  message?: string;
}
interface PwResult {
  status?: string;
  duration?: number;
  retry?: number;
  errors?: PwError[];
  error?: PwError;
}
interface PwTest {
  projectName?: string;
  status?: string; // expected | unexpected | flaky | skipped
  results?: PwResult[];
}
interface PwSpec {
  title: string;
  file?: string;
  tests?: PwTest[];
}
interface PwSuite {
  title: string;
  file?: string;
  specs?: PwSpec[];
  suites?: PwSuite[];
}
interface PwReport {
  suites?: PwSuite[];
  stats?: { startTime?: string; duration?: number };
}

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;]*m/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI, "");
}

function outcomeOf(test: PwTest): Outcome {
  switch (test.status) {
    case "expected":
      return "passed";
    case "flaky":
      return "flaky";
    case "skipped":
      return "skipped";
    default:
      return "failed";
  }
}

function firstError(results: PwResult[]): string | null {
  for (const r of results) {
    const msg = r.errors?.[0]?.message ?? r.error?.message;
    if (msg && (r.status === "failed" || r.status === "timedOut" || r.status === "interrupted")) {
      return stripAnsi(msg).trim();
    }
  }
  return null;
}

function collectSpecs(suite: PwSuite, path: string[], file: string, out: TestResult[]): void {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      const results = test.results ?? [];
      const last = results[results.length - 1];
      const title = [...path, spec.title].join(" > ");
      const project = test.projectName ?? "default";
      const specFile = spec.file ?? file;
      out.push({
        testKey: `${specFile}::${title}::${project}`,
        file: specFile,
        title,
        project,
        outcome: outcomeOf(test),
        attempts: Math.max(results.length, 1),
        durationMs: Math.round(last?.duration ?? 0),
        errorMessage: firstError(results),
      });
    }
  }
  for (const child of suite.suites ?? []) {
    collectSpecs(child, [...path, child.title], file, out);
  }
}

/** Convert a Playwright JSON report (already JSON.parse'd) into typed records. */
export function parseReport(raw: unknown): ParsedRun {
  if (typeof raw !== "object" || raw === null || !("suites" in raw) || !("stats" in raw)) {
    throw new Error("Not a Playwright JSON report (missing 'suites' / 'stats').");
  }
  const report = raw as PwReport;
  const startedAt = report.stats?.startTime;
  if (!startedAt) throw new Error("Report has no stats.startTime.");

  const results: TestResult[] = [];
  for (const top of report.suites ?? []) {
    // The top-level suite is the file itself; its title is not part of the test name.
    collectSpecs(top, [], top.file ?? top.title, results);
  }
  return {
    runId: startedAt,
    startedAt,
    durationMs: Math.round(report.stats?.duration ?? 0),
    results,
  };
}
