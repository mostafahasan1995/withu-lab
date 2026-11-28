/**
 * Date logic of the search calendar. Dates are plain `YYYY-MM-DD` strings (the format the backend
 * takes as `startDate` / `endDate`), so no time zone can shift a day.
 */

export type IsoDate = string;

export type DateRange = { start: IsoDate | null; end: IsoDate | null };

export const emptyRange: DateRange = { start: null, end: null };

/** A month as year + 0-based month index. */
export type YearMonth = { year: number; month: number };

const pad = (n: number) => String(n).padStart(2, "0");

export function toIsoDate(year: number, month: number, day: number): IsoDate {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

/** Today in the browser's local calendar. */
export function todayIso(now: Date = new Date()): IsoDate {
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** UTC Date of an ISO day, for Intl formatting with `timeZone: "UTC"`. */
export function isoToUtcDate(value: IsoDate): Date {
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

export function monthOf(value: IsoDate): YearMonth {
  const [y, m] = value.split("-").map(Number) as [number, number];
  return { year: y, month: m - 1 };
}

export function addMonths({ year, month }: YearMonth, delta: number): YearMonth {
  const total = year * 12 + month + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

export function compareMonths(a: YearMonth, b: YearMonth): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

/**
 * Cells of a month view, weeks starting on Sunday (as in the designs): `null` for the blanks
 * before the 1st, then one ISO date per day. The length is a multiple of 7 only up to the last
 * day; callers render the trailing blanks themselves if they need them.
 */
export function monthCells({ year, month }: YearMonth): Array<IsoDate | null> {
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: Array<IsoDate | null> = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= days; day++) cells.push(toIsoDate(year, month, day));
  return cells;
}

/**
 * Next range after the user clicks `day`:
 * - nothing picked, or a full range already picked: start a new range at `day`;
 * - only a start picked: `day` after it closes the range, `day` on or before it restarts there.
 */
export function selectDay(range: DateRange, day: IsoDate): DateRange {
  if (!range.start || range.end) return { start: day, end: null };
  if (day <= range.start) return { start: day, end: null };
  return { start: range.start, end: day };
}

export type DayState = "start" | "end" | "inRange" | "none";

export function dayState(range: DateRange, day: IsoDate): DayState {
  if (range.start === day) return "start";
  if (range.end === day) return "end";
  if (range.start && range.end && day > range.start && day < range.end) return "inRange";
  return "none";
}

/** Number of nights between two ISO dates (0 when the range is not complete). */
export function nightsBetween(range: DateRange): number {
  if (!range.start || !range.end) return 0;
  const ms = isoToUtcDate(range.end).getTime() - isoToUtcDate(range.start).getTime();
  return Math.round(ms / 86_400_000);
}
