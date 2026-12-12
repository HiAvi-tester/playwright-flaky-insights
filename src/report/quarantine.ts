import type { FlakyTest } from "../analysis/index.js";

export const QUARANTINE_FORMATS = ["list", "json", "grep"] as const;
export type QuarantineFormat = (typeof QUARANTINE_FORMATS)[number];

export function parseQuarantineFormat(value: string): QuarantineFormat {
  if ((QUARANTINE_FORMATS as readonly string[]).includes(value)) return value as QuarantineFormat;
  throw new Error(`--format must be one of ${QUARANTINE_FORMATS.join(", ")}, got "${value}"`);
}

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A regex for Playwright's --grep-invert that matches exactly these tests.
 * Playwright matches the pattern against the test's title path joined with spaces
 * ("describe test"), so "describe > test" becomes "describe test". Each name is anchored on
 * its end so "login" does not also exclude "login with sso".
 */
export function grepInvertPattern(tests: Pick<FlakyTest, "title">[]): string {
  const names = tests.map((t) => escapeRegex(t.title.split(" > ").join(" ")) + "$");
  return names.length === 0 ? "" : `(${[...new Set(names)].join("|")})`;
}

/** Tests to quarantine, in one of three formats: a readable list, JSON, or a --grep-invert regex. */
export function renderQuarantine(tests: FlakyTest[], format: QuarantineFormat): string {
  switch (format) {
    case "json":
      return (
        JSON.stringify(
          tests.map((t) => ({ file: t.file, title: t.title, score: t.score, runs: t.runs })),
          null,
          2,
        ) + "\n"
      );
    case "grep":
      return grepInvertPattern(tests) + "\n";
    case "list":
      return tests.length === 0
        ? "No tests to quarantine.\n"
        : tests
            .map((t) => `${(t.score * 100).toFixed(0).padStart(3)}%  ${t.file} > ${t.title}`)
            .join("\n") + "\n";
  }
}
