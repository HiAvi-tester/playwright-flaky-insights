import type { Analysis } from "../analysis/index.js";

/** Machine-readable export of the full analysis, for dashboards and other tools. */
export function renderJson(analysis: Analysis): string {
  return JSON.stringify(analysis, null, 2) + "\n";
}
