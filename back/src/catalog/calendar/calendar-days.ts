import Decimal from 'decimal.js';

/**
 * Pure pieces of the business calendar: the days of a month or of a range, and the price a
 * night of a unit costs before any discount (the order of the price engine: the date's own
 * price, then the weekend price of that weekday, then the base price).
 */

const DAY_MS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

/** Longest range one change may cover (a year and a day). */
export const MAX_RANGE_DAYS = 366;

const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
const text = (time: number) => new Date(time).toISOString().slice(0, 10);

/** A real `Y-m-d` day (not `2026-02-30`). */
export function isDay(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    DAY.test(value) &&
    !Number.isNaN(ms(value)) &&
    text(ms(value)) === value
  );
}

/** `Y-m` -> its days (`Y-m-d`), or null when it is not a month. */
export function monthDays(month: string): string[] | null {
  const match = MONTH.exec(month);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const index = Number(match[2]) - 1;
  const count = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) =>
    text(Date.UTC(year, index, i + 1)),
  );
}

/** The days from `from` to `to`, both included (empty when `to` is before `from`). */
export function rangeDays(from: string, to: string): string[] {
  const start = ms(from);
  const count = Math.round((ms(to) - start) / DAY_MS) + 1;
  return count > 0
    ? Array.from({ length: count }, (_, i) => text(start + i * DAY_MS))
    : [];
}

/** Lower-case weekday name of a `Y-m-d` day. */
export const weekdayOf = (day: string) =>
  DAY_NAMES[new Date(ms(day)).getUTCDay()];

export type PriceSource = 'day' | 'weekend' | 'base';

export interface UnitRates {
  /** `prices.price`: the night price (an hour unit: the hour price); null without a price row. */
  base: Decimal.Value | null;
  /** Thursday, Friday and Saturday prices by day name (day units only). */
  weekend: Partial<Record<string, Decimal.Value>>;
  /** Date prices of the business calendar by `Y-m-d`. */
  days: Partial<Record<string, Decimal.Value>>;
  /** The unit rents by the hour: weekend prices do not apply (as in the price engine). */
  hourly: boolean;
}

/** The price of one date before discounts, and where it comes from. */
export function priceOn(
  day: string,
  rates: UnitRates,
): { price: Decimal | null; source: PriceSource } {
  const own = rates.days[day];
  if (own !== undefined) {
    return { price: new Decimal(own.toString()), source: 'day' };
  }
  const weekend = rates.hourly ? undefined : rates.weekend[weekdayOf(day)];
  if (weekend !== undefined) {
    return { price: new Decimal(weekend.toString()), source: 'weekend' };
  }
  return {
    price: rates.base === null ? null : new Decimal(rates.base.toString()),
    source: 'base',
  };
}

/** A booking that holds a unit on some days (`reserved_units.day_hour`). */
export interface HeldBooking {
  id: string;
  uniqueId: string | null;
  guest: string | null;
  /** `[{ day, hours }]` as stored; a day with hours is part-booked (hour units). */
  dayHour: unknown;
}

/** The first booking that holds each day (a part-booked day of an hour unit counts too). */
export function bookingsByDay(
  bookings: HeldBooking[],
): Map<string, HeldBooking> {
  const byDay = new Map<string, HeldBooking>();
  for (const booking of bookings) {
    const days = Array.isArray(booking.dayHour) ? booking.dayHour : [];
    for (const entry of days as { day?: unknown }[]) {
      if (isDay(entry?.day) && !byDay.has(entry.day)) {
        byDay.set(entry.day, booking);
      }
    }
  }
  return byDay;
}
