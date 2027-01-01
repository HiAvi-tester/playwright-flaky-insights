import { describe, expect, it } from "vitest";
import { renderDiagnoses, renderHtml, renderMarkdown } from "../report/index.js";
import { makeHistory } from "../test-helpers.js";
import { analyze, classifyError } from "./index.js";

describe("classifyError", () => {
  it.each([
    ["page.goto: net::ERR_CONNECTION_REFUSED at http://x", "network"],
    ["apiRequestContext.get: connect ECONNREFUSED 127.0.0.1:80", "network"],
    ["locator.click: Target page, context or browser has been closed", "crash"],
    [
      "page.evaluate: Execution context was destroyed, most likely because of a navigation",
      "crash",
    ],
    ["Error: strict mode violation: getByRole('button') resolved to 2 elements", "locator"],
    [
      "Error: expect(locator).toBeVisible() failed\n\nExpected: visible\nTimeout: 5000ms\nError: element(s) not found",
      "locator",
    ],
    [
      "locator.click: Timeout 30000ms exceeded.\nCall log:\n  - waiting for getByRole('button')",
      "locator",
    ],
    [
      'Error: expect(locator).toHaveText(expected) failed\n\nExpected: "a"\nReceived: "b"\nTimeout: 5000ms',
      "assertion",
    ],
    ["Error: expect(received).toBe(expected)\n\nExpected: false\nReceived: true", "assertion"],
    [
      "Error: expect(locator).toBeVisible() failed\n\nExpected: visible\nReceived: hidden\nTimeout:  300ms",
      "locator",
    ],
    // Words in the appended source snippet must not decide the cause.
    [
      'Error: expect(received).toBe(expected)\n\nExpected: 2\nReceived: 1\n\n  11 | test("ECONNREFUSED")\n> 12 | expect(1).toBe(2)',
      "assertion",
    ],
    ["Test timeout of 30000ms exceeded.", "timeout"],
    ["page.waitForURL: Timeout 5000ms exceeded.", "timeout"],
    ["TypeError: Cannot read properties of undefined", "unknown"],
  ])("classifies %j as %s", (message, cause) => {
    expect(classifyError(message)).toBe(cause);
  });
});

describe("diagnose", () => {
  const history = [
    ...makeHistory("slow widget", ["flaky", "passed", "flaky", "passed"], {
      error: "Test timeout of 30000ms exceeded.\nmore detail",
    }),
    ...makeHistory("down", ["failed", "failed"], { error: "net::ERR_CONNECTION_REFUSED" }),
    ...makeHistory("fine", ["passed", "passed"]),
  ];
  const analysis = analyze(history);

  it("diagnoses flaky and broken tests, not stable ones", () => {
    expect(analysis.diagnoses.map((d) => [d.title, d.verdict, d.cause])).toEqual([
      ["down", "broken", "network"],
      ["slow widget", "flaky", "timeout"],
    ]);
  });

  it("reports agreement and one line of evidence", () => {
    const d = analysis.diagnoses.find((x) => x.title === "slow widget");
    expect(d).toMatchObject({
      matching: 2,
      errors: 2,
      evidence: "Test timeout of 30000ms exceeded.",
    });
  });

  it("takes the most common cause when errors differ", () => {
    const messages = ["net::ERR_FAILED", "Test timeout of 5ms exceeded.", "net::ERR_ABORTED"];
    const mixed = makeHistory("mixed", ["flaky", "flaky", "flaky", "passed"]).map((h, i) => ({
      ...h,
      errorMessage: messages[i] ?? null,
    }));
    expect(analyze(mixed).diagnoses[0]).toMatchObject({ cause: "network", matching: 2, errors: 3 });
  });

  it("appears in the text, Markdown and HTML outputs", () => {
    expect(renderDiagnoses(analysis.diagnoses)).toContain("Likely cause: Timing (2 of 2 errors)");
    expect(renderMarkdown(analysis)).toContain("### Likely causes");
    expect(renderHtml(analysis)).toContain("<h2>Likely causes</h2>");
    expect(renderDiagnoses([])).toContain("Nothing to diagnose");
  });
});
