// Dates in requests are wall-clock times of the app time zone (UTC+3), like the old Carbon code.
const OFFSET_MS = 3 * 3_600_000;
const DAY_MS = 86_400_000;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

/** `Y-m-d` or `Y-m-d H:i:s` as an instant; null when the text is not a real date. */
export function parseLocal(text: string): Date | null {
  if (!DATE.test(text) && !DATE_TIME.test(text)) {
    return null;
  }
  const iso = text.includes(' ')
    ? `${text.replace(' ', 'T')}+03:00`
    : `${text}T00:00:00+03:00`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Today in the app time zone as `Y-m-d`. */
export function localToday(now = new Date()): string {
  return new Date(now.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** Start (included) and end (excluded) of a local calendar day, for `whereDate`. */
export function dayBounds(day: string): { gte: Date; lt: Date } | null {
  const start = DATE.test(day) ? parseLocal(day) : null;
  return start ? { gte: start, lt: new Date(start.getTime() + DAY_MS) } : null;
}

/** A `date` column value (midnight UTC) of a `Y-m-d` text. */
export function dateColumn(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

/** Days from `start` to `end` stepping one day, both included (Carbon `CarbonPeriod::count()`). */
export function countDays(start: Date, end: Date): number {
  const span = end.getTime() - start.getTime();
  return span < 0 ? 0 : Math.floor(span / DAY_MS) + 1;
}
