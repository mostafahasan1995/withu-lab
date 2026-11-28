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

/** ISO timestamp -> its day in Riyadh, `YYYY-MM-DD`, or null. */
export function riyadhDayOf(iso: string | null): string | null {
  const date = iso ? new Date(iso.replace(/(\.\d{3})\d+Z$/, "$1Z")) : null;
  return date && !Number.isNaN(date.getTime()) ? riyadhDay.format(date) : null;
}

/** Latin digits in both languages, as on the dashboard; halalas only when there are some. */
const amountFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** `1,450 SAR` / `1,450.5 SAR`; "-" without an amount. */
export const money = (amount: number | null, currency: string) =>
  amount === null ? "-" : `${amountFormat.format(amount)} ${currency}`;
