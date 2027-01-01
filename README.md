# playwright-flaky-insights

> Find flaky tests, slow tests and repeated failure causes across many Playwright runs.

A CLI that reads Playwright JSON reports from many test runs and shows:

1. **Flaky tests** ranked by a flakiness score
2. **Slowest tests** with p50 / p95 duration trends
3. **Failures grouped by error signature** ("12 failures, 1 root cause")
4. A static **HTML dashboard** and a **Markdown summary**
5. A **GitHub Actions** workflow that posts the summary as a PR comment

## Preview

![HTML dashboard generated from 11 runs](docs/report.png)

## Architecture

```
playwright test ─► runs/*.json ─► parser ─► SQLite ─► analysis ─► report.md / report.html ─► PR comment
```

```mermaid
flowchart LR
  A[playwright test] --> B[runs/*.json]
  B --> C[parser]
  C --> D[(SQLite)]
  D --> E[analysis]
  E --> F[report.md / index.html]
  F --> G[PR comment]
```

## Quick start

```bash
nvm use            # Node 22+
npm install
npm run check      # typecheck + lint + format check + unit tests

# collect history: run the demo suite 5 times (each report is saved to runs/)
npm run flaky -- collect --runs 5 -- e2e/flaky

# load runs/ into SQLite and print the Markdown summary
npm run flaky -- all --out reports/summary.md --html reports/index.html
```

### Commands

| Command                                         | What it does                                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `flaky collect [--runs N] [-- <pw args>]`       | Run Playwright N times, saving each JSON report to `runs/` (`--no-run` just copies the last report)  |
| `flaky ingest`                                  | Parse `runs/*.json` into `data/history.db` (safe to repeat)                                          |
| `flaky report [--out F] [--html F]`             | Markdown summary to stdout or a file, plus an optional HTML dashboard                                |
| `flaky all`                                     | `ingest` then `report`                                                                               |
| `flaky prune --keep N [--dry-run]`              | Delete all but the newest N runs from the database; pruned runs are not re-ingested                  |
| `flaky diagnose [--out F]`                      | Likely cause of each flaky or broken test, with evidence and a suggested fix                         |
| `flaky quarantine [--threshold S] [--format F]` | Flaky tests scoring above S (default 0.3) as a `list`, `json`, or a `grep` regex for `--grep-invert` |
| `flaky diff [--window N] [--out F]`             | What changed: newest N runs vs. the N before (newly flaky, fixed, slower, new failure causes)        |
| `flaky show <text>`                             | Run-by-run history of one test, matched by part of its title or file                                 |

Options: `--db`, `--runs-dir`, `--last N` (newest N runs), `--top N`.

Filters for `report`, `all`, `diagnose`, `quarantine`, `diff` and `show`:

- `--project NAME` keeps one Playwright project, such as `chromium`.
- `--file TEXT` keeps spec files whose path contains `TEXT`.

A filter that matches nothing is an error, so a typo can't make a `--fail-above` gate pass. `--last N` picks the runs first, then the filter applies.

Report options:

- `--json FILE` writes the full analysis as JSON, for dashboards and other tools.
- `--fail-above S` exits with code 2 if any flaky test scores above `S` (0 to 1), so CI can block a PR on new flakiness. Example: `npm run flaky -- all --fail-above 0.3`.

## Project layout

| Path             | Purpose                                      |
| ---------------- | -------------------------------------------- |
| `e2e/`           | Playwright demo suite (stable + flaky)       |
| `src/parser/`    | Playwright JSON → typed `TestResult` records |
| `src/storage/`   | SQLite persistence                           |
| `src/analysis/`  | Flakiness, performance, failure clustering   |
| `src/report/`    | Markdown + HTML report generation            |
| `src/collector/` | Runs Playwright N times, saves reports       |
| `src/cli/`       | `flaky` CLI commands                         |
| `runs/`          | Collected JSON reports (gitignored)          |
| `data/`          | SQLite database (gitignored)                 |

## Roadmap

- [x] M0 Project setup
- [x] M1 Demo suite
- [x] M2 Run collector
- [x] M3 Parser
- [x] M4 Storage
- [x] M5 Flakiness analysis
- [x] M6 Performance analysis
- [x] M7 Failure clustering
- [x] M8 Reports
- [x] M9 CLI
- [x] M10 CI
- [x] M11 Polish

## How the flakiness score works

Each run of a test is _unstable_ if it needed a retry (**flaky** outcome) or failed outright.

`score = Σ weight·unstable / Σ weight`, where a run `N` runs ago has `weight = 0.5^(N / 10)`.

- Recent behaviour dominates: a test fixed weeks ago fades out, a newly flaky test rises fast.
- A test that **never passed** in any run is _broken_, not flaky. It is deterministic, so it is listed separately.
- Skipped runs are ignored, and tests seen in fewer than 2 runs are not scored.

**Slow tests** use p50/p95 of the final attempt's duration over passing runs; the trend compares the median of the newest half of runs with the oldest half.

**Failure clusters** mask volatile parts of the first error line (numbers, quoted strings, URLs, hex ids) and group by the result, so "Timeout 5200ms" and "Timeout 30000ms" count as one root cause.

## How diagnosis works

Each recorded error is matched against known Playwright error patterns, and a test gets its most common cause:
network or backend, page or browser closed, element not ready or ambiguous, unexpected value, timing, or unrecognised.
It is a heuristic on error text, not proof. The output shows how many errors agreed and one of them, so you can check.
The diagnosis also appears in the Markdown summary, the HTML dashboard and the JSON export.

## License

MIT
