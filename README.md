# playwright-flaky-insights

> Find flaky tests, slow tests and repeated failure causes across many Playwright runs.

A CLI that reads Playwright JSON reports from many test runs and shows:

1. **Flaky tests** ranked by a flakiness score
2. **Slowest tests** with p50 / p95 duration trends
3. **Failures grouped by error signature** ("12 failures, 1 root cause")
4. A static **HTML dashboard** and a **Markdown summary**
5. A **GitHub Actions** workflow that posts the summary as a PR comment

## Architecture

```
playwright test ─► runs/*.json ─► parser ─► SQLite ─► analysis ─► report.md / report.html ─► PR comment
```

_(Mermaid diagram coming in M11.)_

## Quick start

```bash
nvm use            # Node 20+
npm install
npm run dev        # toolchain sanity check
npm run check      # typecheck + lint + format check
```

## Project layout

| Path            | Purpose                                      |
| --------------- | -------------------------------------------- |
| `e2e/`          | Playwright demo suite (stable + flaky)       |
| `src/parser/`   | Playwright JSON → typed `TestResult` records |
| `src/storage/`  | SQLite persistence                           |
| `src/analysis/` | Flakiness, performance, failure clustering   |
| `src/report/`   | Markdown + HTML report generation            |
| `src/cli/`      | `flaky` CLI commands                         |
| `runs/`         | Collected JSON reports (gitignored)          |
| `data/`         | SQLite database (gitignored)                 |

## Roadmap

- [x] M0 Project setup
- [ ] M1 Demo suite
- [ ] M2 Run collector
- [ ] M3 Parser
- [ ] M4 Storage
- [ ] M5 Flakiness analysis
- [ ] M6 Performance analysis
- [ ] M7 Failure clustering
- [ ] M8 Reports
- [ ] M9 CLI
- [ ] M10 CI
- [ ] M11 Polish

## How the flakiness score works

_Coming in M5._

## License

MIT
