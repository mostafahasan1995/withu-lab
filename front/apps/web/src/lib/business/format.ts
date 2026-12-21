/**
 * Formatting of the business area, the same as the admin dashboard: Latin digits in both
 * languages, `DD/MM/YYYY` days, halalas only when there are some.
 */

const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const amountFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export const formatNumber = (value: number) => integer.format(value);

/** `1,450 SAR` / `1,450.5 SAR`; "-" without an amount. */
export const money = (amount: number | null, currency: string) =>
  amount === null ? "-" : `${amountFormat.format(amount)} ${currency}`;

/** `YYYY-MM-DD…` -> `DD/MM/YYYY`; anything else -> "-". */
export function formatDay(day: string | null): string {
  const match = day ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "-";
}

/** `YYYY-MM-DD HH:MM:SS` (app time) -> `HH:MM`, or null. */
export function timeOf(value: string | null): string | null {
  const match = value ? /^\d{4}-\d{2}-\d{2}[ T](\d{2}:\d{2})/.exec(value) : null;
  return match?.[1] ?? null;
}

const riyadhDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Riyadh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** A timestamp -> its day in Riyadh (the app time zone), `YYYY-MM-DD`, or null. */
export function riyadhDayOf(value: string | Date | null): string | null {
  const date =
    value instanceof Date ? value : value ? new Date(value.replace(/(\.\d{3})\d+Z$/, "$1Z")) : null;
  return date && !Number.isNaN(date.getTime()) ? riyadhDay.format(date) : null;
}

/** First letter of a name, for the avatar square. */
export function initialOf(name: string): string {
  return Array.from(name.trim())[0] ?? "?";
}

const two = (n: number) => String(n).padStart(2, "0");

/** Seconds -> the two-digit hours, minutes and seconds of a countdown (`23`, `44`, `51`). */
export function countdownParts(total: number): { hours: string; minutes: string; secs: string } {
  const s = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0;
  return {
    hours: two(Math.floor(s / 3600)),
    minutes: two(Math.floor((s % 3600) / 60)),
    secs: two(s % 60),
  };
}
