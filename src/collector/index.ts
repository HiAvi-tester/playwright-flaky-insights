import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const DEFAULT_REPORT = "pw-results/last-run.json";
export const DEFAULT_RUNS_DIR = "runs";

/** Copy the latest Playwright JSON report into runs/ under a timestamped name. */
export function collectReport(reportPath = DEFAULT_REPORT, runsDir = DEFAULT_RUNS_DIR): string {
  const raw = JSON.parse(readFileSync(reportPath, "utf8")) as { stats?: { startTime?: string } };
  const start = raw.stats?.startTime;
  if (!start)
    throw new Error(`${reportPath} has no stats.startTime; is it a Playwright JSON report?`);
  mkdirSync(runsDir, { recursive: true });
  // 2026-12-03T14:34:35.363Z -> run-20261203T143435363Z.json (valid on Windows, sorts by time)
  const stamp = start.replace(/[-:.]/g, "");
  const dest = join(runsDir, `run-${stamp}.json`);
  copyFileSync(reportPath, dest);
  return dest;
}

/**
 * Run the Playwright suite `count` times, collecting each report.
 * A failing test run is expected (that is the point), so a non-zero exit is not an error.
 */
export function runAndCollect(
  count: number,
  args: string[] = [],
  log: (msg: string) => void = console.log,
  runsDir = DEFAULT_RUNS_DIR,
): string[] {
  const saved: string[] = [];
  for (let i = 1; i <= count; i++) {
    log(`Run ${i}/${count}: playwright test ${args.join(" ")}`);
    const res = spawnSync("npx", ["playwright", "test", ...args], {
      stdio: "inherit",
      shell: true, // npx is npx.cmd on Windows
    });
    if (res.error) throw res.error;
    const dest = collectReport(DEFAULT_REPORT, runsDir);
    saved.push(dest);
    log(`  saved ${dest}`);
  }
  return saved;
}
