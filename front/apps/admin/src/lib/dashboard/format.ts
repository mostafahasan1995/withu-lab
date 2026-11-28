import type { Trend } from "./types";

/** Numbers use Latin digits in both languages, as in the design ("186,420", "+12.8%"). */
const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export const formatNumber = (value: number) => integer.format(value);

/** "+12.8%" / "-3" ; the sign is always shown. */
export function formatTrend(trend: Trend): string {
  const sign = trend.value > 0 ? "+" : trend.value < 0 ? "-" : "";
  const body = decimal.format(Math.abs(trend.value));
  return `${sign}${body}${trend.unit === "percent" ? "%" : ""}`;
}

/** `YYYY-MM-DD` -> `DD/MM/YYYY` (the design's date format); anything else -> "-". */
export function formatDay(day: string | null): string {
  const match = day ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "-";
}

/** First letter of a name, for the avatar square. */
export function initialOf(name: string): string {
  return Array.from(name.trim())[0] ?? "?";
}
