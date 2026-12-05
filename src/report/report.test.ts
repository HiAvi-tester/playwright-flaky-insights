import { describe, expect, it } from "vitest";
import { analyze } from "../analysis/index.js";
import { makeHistory } from "../test-helpers.js";
import { escapeHtml, renderHtml, renderMarkdown } from "./index.js";

const analysis = analyze([
  ...makeHistory("<img onerror=x> | pipe", ["flaky", "passed", "flaky"], {
    error: "<script>alert(1)</script>",
  }),
]);

describe("reports", () => {
  it("markdown lists the flaky test and escapes table pipes", () => {
    const md = renderMarkdown(analysis);
    expect(md).toContain("### Flaky tests");
    expect(md).toContain("\\| pipe");
  });

  it("html escapes untrusted text", () => {
    const html = renderHtml(analysis);
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img onerror");
    expect(html).toContain("&lt;script&gt;");
  });

  it("json export round-trips the analysis", async () => {
    const { renderJson } = await import("./index.js");
    const parsed = JSON.parse(renderJson(analysis)) as typeof analysis;
    expect(parsed.runCount).toBe(analysis.runCount);
    expect(parsed.flaky[0]?.title).toBe(analysis.flaky[0]?.title);
  });

  it("escapeHtml handles quotes", () => {
    expect(escapeHtml(`"'&`)).toBe("&quot;&#39;&amp;");
  });
});

describe("formatTrend", () => {
  it("never prints -0%", async () => {
    const { formatTrend } = await import("./format.js");
    expect(formatTrend(-0.3)).toBe("0%");
    expect(formatTrend(11.4)).toBe("+11%");
    expect(formatTrend(-5)).toBe("-5%");
    expect(formatTrend(null)).toBe("n/a");
  });
});
