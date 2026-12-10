import { describe, expect, it } from "vitest";
import { makeHistory } from "../test-helpers.js";
import { diffHistory } from "./diff.js";
import { findTests, testTimeline } from "./timeline.js";

// 8 runs per test: the first 4 are the baseline, the last 4 are the newest window.
const history = [
  ...makeHistory(
    "became flaky",
    ["passed", "passed", "passed", "passed", "flaky", "passed", "flaky", "passed"],
    { error: "Timeout 5000ms exceeded" },
  ),
  ...makeHistory("got fixed", [
    "flaky",
    "passed",
    "flaky",
    "passed",
    "passed",
    "passed",
    "passed",
    "passed",
  ]),
  ...makeHistory("now broken", [
    "passed",
    "passed",
    "passed",
    "passed",
    "failed",
    "failed",
    "failed",
    "failed",
  ]),
  ...makeHistory("got slower", Array(8).fill("passed"), {
    durations: [1000, 1000, 1000, 1000, 2000, 2000, 2000, 2000],
  }),
  ...makeHistory("always fine", Array(8).fill("passed")),
];

describe("diffHistory", () => {
  const d = diffHistory(history, { window: 4 });

  it("counts the runs in each window", () => {
    expect(d.currentRuns).toBe(4);
    expect(d.baselineRuns).toBe(4);
  });

  it("finds newly flaky tests", () => {
    expect(d.newlyFlaky.map((t) => t.title)).toEqual(["became flaky"]);
  });

  it("finds fixed tests", () => {
    expect(d.fixed.map((t) => t.title)).toEqual(["got fixed"]);
  });

  it("finds tests that now fail every run", () => {
    expect(d.newlyBroken.map((t) => t.title)).toEqual(["now broken"]);
  });

  it("finds slower tests with the size of the change", () => {
    expect(d.slower).toHaveLength(1);
    expect(d.slower[0]).toMatchObject({ title: "got slower", beforeP50Ms: 1000, afterP50Ms: 2000 });
    expect(d.slower[0]?.changePct).toBeCloseTo(100);
  });

  it("finds failure causes that were not in the baseline", () => {
    expect(d.newClusters.map((c) => c.signature)).toContain("Timeout <n>ms exceeded");
  });

  it("does not report an unchanged test anywhere", () => {
    const titles = [...d.newlyFlaky, ...d.fixed, ...d.newlyBroken, ...d.slower].map((t) => t.title);
    expect(titles).not.toContain("always fine");
  });

  it("ignores a small slowdown below the minimum", () => {
    const tiny = makeHistory("tiny", Array(8).fill("passed"), {
      durations: [10, 10, 10, 10, 30, 30, 30, 30],
    });
    expect(diffHistory(tiny, { window: 4 }).slower).toEqual([]);
  });

  it("throws a helpful error when there is too little history", () => {
    expect(() => diffHistory(makeHistory("x", ["passed", "passed", "passed"]))).toThrow(
      /at least 12 runs/,
    );
  });
});

describe("findTests / testTimeline", () => {
  it("finds tests by part of the title, case-insensitively", () => {
    expect(findTests(history, "BECAME").map((t) => t.title)).toEqual(["became flaky"]);
    expect(findTests(history, "f.spec.ts")).toHaveLength(5);
    expect(findTests(history, "   ")).toEqual([]);
    expect(findTests(history, "nope")).toEqual([]);
  });

  it("builds a run-by-run timeline with verdict, timings and errors", () => {
    const t = testTimeline(history, "f.spec.ts::became flaky::chromium");
    expect(t).not.toBeNull();
    expect(t?.runs).toHaveLength(8);
    expect(t?.runs.map((r) => r.outcome)[4]).toBe("flaky");
    expect(t?.flakiness?.verdict).toBe("flaky");
    expect(t?.p50Ms).toBe(1000);
    expect(t?.errors).toEqual([{ signature: "Timeout <n>ms exceeded", count: 2 }]);
  });

  it("reports a stable test without a flakiness verdict", () => {
    const t = testTimeline(history, "f.spec.ts::always fine::chromium");
    expect(t?.flakiness).toBeNull();
    expect(t?.errors).toEqual([]);
  });

  it("returns null for an unknown test", () => {
    expect(testTimeline(history, "missing")).toBeNull();
  });
});
