/** "+11%", "-5%", "0%" (never "-0%"), or "n/a" when there is no trend. */
export function formatTrend(pct: number | null): string {
  if (pct === null) return "n/a";
  const n = Math.round(pct);
  return `${n > 0 ? "+" : ""}${n}%`;
}
