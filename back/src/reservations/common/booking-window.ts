import { parseLocal } from '../../catalog/common/app-days';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const OFFSET_MS = 3 * HOUR_MS;

export type RentKind = 'day' | 'hour';

/** Booked days, or booked hours per day (`HH:mm`), as stored in `reserved_units.day_hour`. */
export interface DayHour {
  day: string;
  hours: string[];
}

/** The time a booking takes, built from the `from` / `to` of its price snapshot. */
export interface BookingWindow {
  from: Date;
  /** Last booked night or hour: where `reserved_units.to` ends. */
  lastSlot: Date;
  /** Check-out: one day or hour after the last slot; this is the reservation's `to`. */
  checkOut: Date;
  dayHour: DayHour[];
}

const local = (instant: Date) =>
  new Date(instant.getTime() + OFFSET_MS).toISOString();

/** Null when `from` / `to` are not valid for the rent type or `to` is before `from`. */
export function bookingWindow(
  rentType: RentKind,
  from: string,
  to: string,
): BookingWindow | null {
  const start = parseLocal(from);
  const lastSlot = parseLocal(to);
  if (!start || !lastSlot || lastSlot < start) {
    return null;
  }
  const step = rentType === 'day' ? DAY_MS : HOUR_MS;
  return {
    from: start,
    lastSlot,
    checkOut: new Date(lastSlot.getTime() + step),
    dayHour:
      rentType === 'day' ? days(start, lastSlot) : hours(start, lastSlot),
  };
}

function days(start: Date, last: Date): DayHour[] {
  const result: DayHour[] = [];
  for (let t = start.getTime(); t <= last.getTime(); t += DAY_MS) {
    result.push({ day: local(new Date(t)).slice(0, 10), hours: [] });
  }
  return result;
}

/** Hours from the start of the first hour to the last one, grouped by day (old `splitDateTimeRange`). */
function hours(start: Date, last: Date): DayHour[] {
  const result: DayHour[] = [];
  const first = Math.floor((start.getTime() + OFFSET_MS) / HOUR_MS) * HOUR_MS;
  for (let t = first; t - OFFSET_MS <= last.getTime(); t += HOUR_MS) {
    const iso = new Date(t).toISOString();
    const day = iso.slice(0, 10);
    const hour = iso.slice(11, 16);
    const entry = result.find((item) => item.day === day);
    if (entry) {
      entry.hours.push(hour);
    } else {
      result.push({ day, hours: [hour] });
    }
  }
  return result;
}
