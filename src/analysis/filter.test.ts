import { describe, expect, it } from "vitest";
import { makeHistory } from "../test-helpers.js";
import { filterHistory } from "./filter.js";

const on = (title: string, project: string, file: string) =>
  makeHistory(title, ["passed", "flaky"]).map((h) => ({ ...h, project, file }));

const history = [
  ...on("a", "chromium", "stable/login.spec.ts"),
  ...on("b", "firefox", "flaky/timing.spec.ts"),
  ...on("c", "chromium", "flaky/random.spec.ts"),
];
const titles = (list: typeof history) => [...new Set(list.map((h) => h.title))];

describe("filterHistory", () => {
  it("returns everything when no filter is given", () => {
    expect(filterHistory(history, {})).toBe(history);
  });

  it("filters by whole project name, ignoring case", () => {
    expect(titles(filterHistory(history, { project: "Chromium" }))).toEqual(["a", "c"]);
    expect(() => filterHistory(history, { project: "chrom" })).toThrow(/No results match/);
  });

  it("filters by part of the file path, with either slash", () => {
    expect(titles(filterHistory(history, { file: "flaky/" }))).toEqual(["b", "c"]);
    expect(titles(filterHistory(history, { file: "FLAKY\\timing" }))).toEqual(["b"]);
  });

  it("applies both filters together", () => {
    expect(titles(filterHistory(history, { project: "chromium", file: "flaky" }))).toEqual(["c"]);
  });

  it("names the available projects when nothing matches", () => {
    expect(() => filterHistory(history, { project: "webkit", file: "x" })).toThrow(
      'No results match --project "webkit" --file "x". Projects in history: chromium, firefox',
    );
  });

  it("does not throw on an empty history", () => {
    expect(filterHistory([], { project: "chromium" })).toEqual([]);
  });
});
