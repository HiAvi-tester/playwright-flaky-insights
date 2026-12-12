import { describe, expect, it } from "vitest";
import { analyze, parseThreshold, testsAboveThreshold } from "../analysis/index.js";
import { makeHistory } from "../test-helpers.js";
import { grepInvertPattern, parseQuarantineFormat, renderQuarantine } from "./quarantine.js";

const { flaky } = analyze([
  ...makeHistory("suite > very flaky", ["flaky", "passed", "flaky", "flaky"]),
  ...makeHistory("rarely flaky", ["passed", "passed", "passed", "flaky"]),
  ...makeHistory("stable", ["passed", "passed", "passed", "passed"]),
]);
const picked = testsAboveThreshold(flaky, 0.5);

describe("grepInvertPattern", () => {
  it("turns 'describe > test' into Playwright's space-joined title and anchors the end", () => {
    expect(grepInvertPattern([{ title: "suite > very flaky" }])).toBe("(suite very flaky$)");
  });

  it("escapes regex characters and joins several tests with |", () => {
    const p = grepInvertPattern([{ title: "a (b) [c]" }, { title: "x.y?" }]);
    expect(p).toBe("(a \\(b\\) \\[c\\]$|x\\.y\\?$)");
    expect(new RegExp(p).test("a (b) [c]")).toBe(true);
    expect(new RegExp(p).test("axy")).toBe(false);
  });

  it("does not also match tests that merely start with the same name", () => {
    const re = new RegExp(grepInvertPattern([{ title: "login" }]));
    expect(re.test("login")).toBe(true);
    expect(re.test("login with sso")).toBe(false);
  });

  it("is empty when there is nothing to quarantine", () => {
    expect(grepInvertPattern([])).toBe("");
  });
});

describe("renderQuarantine", () => {
  it("lists only the tests above the threshold", () => {
    expect(picked.map((t) => t.title)).toEqual(["suite > very flaky"]);
    const list = renderQuarantine(picked, "list");
    expect(list).toContain("suite > very flaky");
    expect(list).not.toContain("rarely flaky");
  });

  it("says so when the list is empty", () => {
    expect(renderQuarantine([], "list")).toBe("No tests to quarantine.\n");
    expect(renderQuarantine([], "json")).toBe("[]\n");
    expect(renderQuarantine([], "grep")).toBe("\n");
  });

  it("json has file, title, score and runs", () => {
    const [row] = JSON.parse(renderQuarantine(picked, "json")) as Record<string, unknown>[];
    expect(row).toMatchObject({ file: "f.spec.ts", title: "suite > very flaky", runs: 4 });
    expect(typeof row?.score).toBe("number");
  });
});

describe("option parsing", () => {
  it("accepts known formats and rejects others", () => {
    expect(parseQuarantineFormat("grep")).toBe("grep");
    expect(() => parseQuarantineFormat("xml")).toThrow(/list, json, grep/);
  });

  it("names the right flag in a threshold error", () => {
    expect(() => parseThreshold("2", "threshold")).toThrow(/--threshold must be/);
    expect(() => parseThreshold("2")).toThrow(/--fail-above must be/);
  });
});
