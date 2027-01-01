import { CAUSES, type Diagnosis } from "../analysis/index.js";

/** Plain-text diagnosis, one block per test. */
export function renderDiagnoses(list: Diagnosis[]): string {
  if (list.length === 0) return "Nothing to diagnose: no flaky or broken tests with errors.\n";
  return (
    list
      .map((d) =>
        [
          `${d.title}  (${d.verdict})`,
          `  ${d.file}`,
          `  Likely cause: ${CAUSES[d.cause].label} (${d.matching} of ${d.errors} errors)`,
          `  Evidence:     ${d.evidence}`,
          `  Try:          ${d.suggestion}`,
        ].join("\n"),
      )
      .join("\n\n") + "\n"
  );
}
