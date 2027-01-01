import type { HistoryEntry } from "../storage/index.js";
import type { FlakyTest } from "./flakiness.js";

export type Cause = "network" | "crash" | "locator" | "assertion" | "timeout" | "unknown";

export interface CauseInfo {
  label: string;
  suggestion: string;
}

export const CAUSES: Record<Cause, CauseInfo> = {
  network: {
    label: "Network or backend",
    suggestion:
      "Mock unreliable endpoints with page.route(), or wait for the response (page.waitForResponse) before asserting.",
  },
  crash: {
    label: "Page or browser closed",
    suggestion:
      "Check for a missing await, a navigation that races the next step, or the CI machine running out of memory.",
  },
  locator: {
    label: "Element not ready or ambiguous",
    suggestion:
      "Use a unique role or test-id locator, and wait for the state you need with a web-first assertion (await expect(locator).toBeVisible()).",
  },
  assertion: {
    label: "Unexpected value",
    suggestion:
      "Use auto-retrying assertions (await expect(locator).toHaveText) and check for data shared between tests or random test data.",
  },
  timeout: {
    label: "Timing",
    suggestion:
      "Replace fixed waits with a condition-based wait, and find the slow step before raising the timeout.",
  },
  unknown: {
    label: "Unrecognised",
    suggestion: "No known pattern. Open the trace of a failing run (npx playwright show-trace).",
  },
};

// Checked in order; the first match wins. The more specific causes come first because most
// Playwright errors also mention a timeout.
const RULES: [Cause, RegExp][] = [
  [
    "network",
    /net::ERR_|NS_ERROR_|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up/i,
  ],
  [
    "crash",
    /(page|context|browser|target)[^\n]{0,40}(has been closed|crashed)|target closed|execution context was destroyed/i,
  ],
  [
    "locator",
    /strict mode violation|element\(s\) not found|not attached to the DOM|element is not (visible|stable|enabled)|intercepts pointer events/i,
  ],
  // toBeVisible / toBeEnabled that saw the element, but not yet in the wanted state.
  ["locator", /^\s*Received:\s+(hidden|disabled)\s*$/im],
  // A value was actually received and it was wrong.
  ["assertion", /^\s*Received( string| array| value)?:/im],
  // An action (click, fill, ...) that never found or could not use its element.
  ["locator", /(locator|page|frame)\.\w+: Timeout[\s\S]*waiting for (locator|getBy|selector)/i],
  ["timeout", /timeout( of)? \d+ ?ms|timed out|Timeout \w*Error|TimeoutError/i],
  ["assertion", /expect\(|AssertionError/i],
];

/** Best guess at why one error happened, from its message text. */
export function classifyError(message: string): Cause {
  // Playwright can append a snippet of the test's source ("> 12 | await ...") to the message.
  // Words in that code say nothing about why this run failed, so cut it off.
  const text = message.split(/^\s*>?\s*\d+\s*\|/m)[0] as string;
  return RULES.find(([, pattern]) => pattern.test(text))?.[0] ?? "unknown";
}

export interface Diagnosis {
  testKey: string;
  title: string;
  file: string;
  verdict: FlakyTest["verdict"];
  cause: Cause;
  /** Failing runs with this cause, out of the failing runs that recorded an error. */
  matching: number;
  errors: number;
  /** First line of the newest error with this cause. */
  evidence: string;
  suggestion: string;
}

/**
 * Diagnose every flaky or broken test: classify each of its errors and take the most common cause.
 * This is a heuristic on error text, so it reports how many errors agreed and shows one of them.
 * Tests with no recorded error are left out. Order follows `tests` (flakiest first).
 */
export function diagnose(history: HistoryEntry[], tests: FlakyTest[]): Diagnosis[] {
  const errorsByTest = new Map<string, HistoryEntry[]>();
  for (const h of history) {
    if (!h.errorMessage) continue;
    const list = errorsByTest.get(h.testKey) ?? [];
    list.push(h);
    errorsByTest.set(h.testKey, list);
  }

  const out: Diagnosis[] = [];
  for (const t of tests) {
    const entries = errorsByTest.get(t.testKey);
    if (!entries) continue;
    // Newest first, so a tie goes to the most recent cause and the evidence is current.
    const newest = [...entries].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    const groups = new Map<Cause, string[]>();
    for (const e of newest) {
      const message = e.errorMessage as string;
      const cause = classifyError(message);
      groups.set(cause, [...(groups.get(cause) ?? []), message]);
    }
    const [cause, messages] = [...groups].sort((a, b) => b[1].length - a[1].length)[0] as [
      Cause,
      string[],
    ];
    out.push({
      testKey: t.testKey,
      title: t.title,
      file: t.file,
      verdict: t.verdict,
      cause,
      matching: messages.length,
      errors: entries.length,
      evidence: ((messages[0] as string).split("\n")[0] ?? "").trim().slice(0, 160),
      suggestion: CAUSES[cause].suggestion,
    });
  }
  return out;
}
