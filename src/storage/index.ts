import Database from "better-sqlite3";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseReport } from "../parser/index.js";
import type { Outcome, ParsedRun, TestResult } from "../types/index.js";

export const DEFAULT_DB = "data/history.db";

export type Db = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS runs (
  run_id       TEXT PRIMARY KEY,
  started_at   TEXT NOT NULL,
  duration_ms  INTEGER NOT NULL,
  source_file  TEXT
);
CREATE TABLE IF NOT EXISTS test_results (
  run_id        TEXT NOT NULL REFERENCES runs(run_id) ON DELETE CASCADE,
  test_key      TEXT NOT NULL,
  file          TEXT NOT NULL,
  title         TEXT NOT NULL,
  project       TEXT NOT NULL,
  outcome       TEXT NOT NULL,
  attempts      INTEGER NOT NULL,
  duration_ms   INTEGER NOT NULL,
  error_message TEXT,
  PRIMARY KEY (run_id, test_key)
);
CREATE INDEX IF NOT EXISTS idx_results_key ON test_results(test_key);
CREATE TABLE IF NOT EXISTS pruned_runs (
  run_id TEXT PRIMARY KEY
);
`;

export function openDb(path = DEFAULT_DB): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}

/** Insert a run. Returns false (and changes nothing) if this run_id is already stored or was pruned. */
export function saveRun(db: Db, run: ParsedRun, sourceFile: string | null = null): boolean {
  const insert = db.transaction((): boolean => {
    if (db.prepare("SELECT 1 FROM pruned_runs WHERE run_id = ?").get(run.runId)) return false;
    const res = db
      .prepare(
        "INSERT OR IGNORE INTO runs (run_id, started_at, duration_ms, source_file) VALUES (?, ?, ?, ?)",
      )
      .run(run.runId, run.startedAt, run.durationMs, sourceFile);
    if (res.changes === 0) return false;
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO test_results
       (run_id, test_key, file, title, project, outcome, attempts, duration_ms, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const t of run.results) {
      stmt.run(
        run.runId,
        t.testKey,
        t.file,
        t.title,
        t.project,
        t.outcome,
        t.attempts,
        t.durationMs,
        t.errorMessage,
      );
    }
    return true;
  });
  return insert();
}

/** Parse every *.json in a folder and store the new ones. */
export function ingestDir(db: Db, dir: string): { added: number; skipped: number } {
  let added = 0;
  let skipped = 0;
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort();
  for (const f of files) {
    const path = join(dir, f);
    const run = parseReport(JSON.parse(readFileSync(path, "utf8")));
    if (saveRun(db, run, path)) added++;
    else skipped++;
  }
  return { added, skipped };
}

export interface RunSummary {
  runId: string;
  startedAt: string;
  durationMs: number;
}

interface ResultRow {
  run_id: string;
  test_key: string;
  file: string;
  title: string;
  project: string;
  outcome: Outcome;
  attempts: number;
  duration_ms: number;
  error_message: string | null;
}

export interface HistoryEntry extends TestResult {
  runId: string;
  startedAt: string;
}

/** All runs, oldest first. */
export function listRuns(db: Db): RunSummary[] {
  return db
    .prepare(
      "SELECT run_id AS runId, started_at AS startedAt, duration_ms AS durationMs FROM runs ORDER BY started_at",
    )
    .all() as RunSummary[];
}

/** Every stored test result, oldest run first. Pass `lastRuns` to limit to the newest N runs. */
export function loadHistory(db: Db, lastRuns?: number): HistoryEntry[] {
  const rows = db
    .prepare(
      `SELECT r.*, runs.started_at FROM test_results r JOIN runs USING (run_id)
       ${lastRuns ? "WHERE run_id IN (SELECT run_id FROM runs ORDER BY started_at DESC LIMIT ?)" : ""}
       ORDER BY runs.started_at, r.test_key`,
    )
    .all(...(lastRuns ? [lastRuns] : [])) as (ResultRow & { started_at: string })[];
  return rows.map((r) => ({
    runId: r.run_id,
    startedAt: r.started_at,
    testKey: r.test_key,
    file: r.file,
    title: r.title,
    project: r.project,
    outcome: r.outcome,
    attempts: r.attempts,
    durationMs: r.duration_ms,
    errorMessage: r.error_message,
  }));
}

/**
 * Delete all but the newest `keep` runs. Their ids are remembered, so a later ingest of the same
 * report files does not bring them back. With `dryRun`, only returns what would be removed.
 */
export function pruneRuns(db: Db, keep: number, dryRun = false): RunSummary[] {
  if (!Number.isInteger(keep) || keep < 1) throw new Error("keep must be a positive integer");
  const old = listRuns(db).slice(0, -keep);
  if (dryRun || old.length === 0) return old;
  const remember = db.prepare("INSERT OR IGNORE INTO pruned_runs (run_id) VALUES (?)");
  const remove = db.prepare("DELETE FROM runs WHERE run_id = ?"); // results cascade
  db.transaction(() => {
    for (const r of old) {
      remember.run(r.runId);
      remove.run(r.runId);
    }
  })();
  db.exec("VACUUM"); // give the disk space back
  return old;
}
