import type { HistoryEntry } from "../storage/index.js";

export interface HistoryFilter {
  /** Playwright project name, e.g. "chromium" (whole name, case-insensitive). */
  project?: string;
  /** Part of the spec file path, case-insensitive; either slash direction works. */
  file?: string;
}

const norm = (s: string): string => s.replace(/\\/g, "/").toLowerCase();

/**
 * Narrow the history to one project and/or some spec files.
 * A filter that matches nothing throws: an empty report would let a --fail-above gate
 * pass silently because of a typo.
 */
export function filterHistory(history: HistoryEntry[], filter: HistoryFilter): HistoryEntry[] {
  const { project, file } = filter;
  if (project === undefined && file === undefined) return history;

  const wantProject = project?.toLowerCase();
  const wantFile = file === undefined ? undefined : norm(file);
  const out = history.filter(
    (h) =>
      (wantProject === undefined || h.project.toLowerCase() === wantProject) &&
      (wantFile === undefined || norm(h.file).includes(wantFile)),
  );

  if (out.length === 0 && history.length > 0) {
    const projects = [...new Set(history.map((h) => h.project))].sort();
    const asked = [
      project === undefined ? "" : `--project "${project}"`,
      file === undefined ? "" : `--file "${file}"`,
    ]
      .filter(Boolean)
      .join(" ");
    throw new Error(`No results match ${asked}. Projects in history: ${projects.join(", ")}`);
  }
  return out;
}
