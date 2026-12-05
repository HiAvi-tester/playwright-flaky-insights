import { describe, expect, it } from "vitest";
import { analyze, parseThreshold, testsAboveThreshold } from "./index.js";
import { makeHistory } from "../test-helpers.js";

describe("testsAboveThreshold", () => {
  const { flaky } = analyze([
    ...makeHistory("very flaky", ["flaky", "passed", "flaky", "flaky"]),
    ...makeHistory("rarely flaky", ["passed", "passed", "passed", "flaky"]),
    ...makeHistory("stable", ["passed", "passed", "passed", "passed"]),
  ]);

  it("returns only tests above the threshold, flakiest first", () => {
    const over = testsAboveThreshold(flaky, 0.5);
    expect(over.map((t) => t.title)).toEqual(["very flaky"]);
  });

  it("is strict: a score equal to the threshold does not fail", () => {
    const score = flaky[0]!.score;
    expect(testsAboveThreshold(flaky, score)).toEqual([]);
  });

  it("returns nothing when no test is flaky enough", () => {
    expect(testsAboveThreshold(flaky, 1)).toEqual([]);
  });
});

describe("parseThreshold", () => {
  it("accepts numbers from 0 to 1", () => {
    expect(parseThreshold("0")).toBe(0);
    expect(parseThreshold("0.25")).toBe(0.25);
    expect(parseThreshold("1")).toBe(1);
  });

  it.each(["", "abc", "-0.1", "1.5", "NaN"])("rejects %j", (v) => {
    expect(() => parseThreshold(v)).toThrow(/between 0 and 1/);
  });
});
