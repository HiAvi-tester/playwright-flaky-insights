import { describe, expect, it } from "vitest";
import { makeHistory } from "../test-helpers.js";
import { analyze, analyzeFlakiness, clusterFailures, errorSignature, percentile } from "./index.js";

describe("analyzeFlakiness", () => {
  it("ranks the flakier test first and ignores always-green tests", () => {
    const h = [
      ...makeHistory("stable", ["passed", "passed", "passed", "passed"]),
      ...makeHistory("sometimes", ["passed", "flaky", "passed", "passed"]),
      ...makeHistory("often", ["flaky", "flaky", "passed", "flaky"]),
    ];
    const r = analyzeFlakiness(h);
    expect(r.map((t) => t.title)).toEqual(["often", "sometimes"]);
    expect(r[0]!.verdict).toBe("flaky");
  });

  it("calls a never-passing test broken, not flaky", () => {
    const r = analyze(makeHistory("dead", ["failed", "failed", "failed"]));
    expect(r.flaky).toHaveLength(0);
    expect(r.broken).toHaveLength(1);
  });

  it("weights recent runs more", () => {
    const old = makeHistory("old", ["flaky", "flaky", "passed", "passed", "passed", "passed"]);
    const recent = makeHistory("recent", [
      "passed",
      "passed",
      "passed",
      "passed",
      "flaky",
      "flaky",
    ]);
    const [first] = analyzeFlakiness([...old, ...recent], { halfLifeRuns: 2 });
    expect(first!.title).toBe("recent");
  });

  it("skips tests with too few runs and skipped runs", () => {
    expect(analyzeFlakiness(makeHistory("x", ["flaky"]))).toEqual([]);
    expect(analyzeFlakiness(makeHistory("y", ["skipped", "skipped", "skipped"]))).toEqual([]);
  });
});

describe("percentile", () => {
  it("interpolates", () => {
    expect(percentile([10, 20, 30, 40], 50)).toBe(25);
    expect(percentile([10, 20, 30, 40], 100)).toBe(40);
    expect(percentile([], 50)).toBe(0);
    expect(percentile([7], 95)).toBe(7);
  });
});

describe("analyzePerformance via analyze", () => {
  it("computes p50/p95 and an upward trend", () => {
    const h = makeHistory("slow", ["passed", "passed", "passed", "passed"], {
      durations: [1000, 1000, 2000, 2000],
    });
    const [s] = analyze(h).slow;
    expect(s!.p50Ms).toBe(1500);
    expect(s!.p95Ms).toBe(2000);
    expect(s!.trendPct).toBe(100);
  });
});

describe("failure clustering", () => {
  it("masks volatile parts of the message", () => {
    const a = errorSignature('Timeout 5200ms exceeded.\nwaiting for locator("#finish")');
    const b = errorSignature('Timeout 30000ms exceeded.\nwaiting for locator("#other")');
    expect(a).toBe(b);
  });

  it("groups failures by signature, counting distinct tests", () => {
    const h = [
      ...makeHistory("a", ["flaky", "flaky"], { error: "Timeout 100ms exceeded." }),
      ...makeHistory("b", ["failed"], { error: "Timeout 200ms exceeded." }),
      ...makeHistory("c", ["failed"], { error: "other" }),
    ];
    const c = clusterFailures(h);
    expect(c[0]).toMatchObject({ occurrences: 3, tests: ["a", "b"] });
    expect(c).toHaveLength(2);
  });
});
