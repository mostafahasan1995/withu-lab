import { isRow, num, str, type Row } from "./map";
import { isUuid, type SearchParams } from "./query";
import { businessRoutes } from "./routes";

/**
 * The business calendar ("التقويم", design business-calendar 0-6): a month of one unit with each
 * day's price, blocked and booked days, and the unit's booking settings and discounts. Real
 * backend data only (withunew-back src/catalog/calendar, src/catalog/units):
 * - GET /business/calendar/units                     the owner's units (property · unit, rent type)
 * - GET /business/calendar/:unit?month=Y-m           settings, discounts and every day of the month
 *       (price before discounts + source day|weekend|base, blocked, past, the booking that holds it);
 *       another owner's unit: 404
 * - PUT /business/calendar/:unit/days                { from, to?, status?, price? } (booked days are
 *       skipped and counted; past days refused)
 * - PUT /business/calendar/:unit/base-price          { price }
 * - PUT /business/unit/updateTimingData/:unit        { less_time_reservation | more_time_reservation
 *       | availability_window } (minimum / maximum nights, 0 = no limit; months ahead)
 * - PUT /business/unit/updateLongPriceUnit/:unit     { long_price_id, price | updated_price |
 *       deleted_price } (a discount percent, whole 1-100; off removes it)
 * Pure functions only: the page, the server actions and the tests share them.
 */

export const calendarPath = businessRoutes.calendar;
export const CALENDAR_API = "/api/v1/business/calendar";
export const UNIT_API = "/api/v1/business/unit";

/** Longest price the backend columns hold (as the prices page). */
export const PRICE_MAX = 9_999_999_999;
/** Most nights a minimum / maximum can say. */
export const NIGHTS_MAX = 1000;
/** Most months ahead the availability window can say. */
export const WINDOW_MAX = 120;

export type RentKind = "day" | "hour";
export type DaySource = "day" | "weekend" | "base";

export type CalendarUnitOption = {
  id: string;
  title: string;
  propertyName: string | null;
  rentType: RentKind;
};

export type CalendarBooking = { id: string; code: string | null; guest: string | null };

export type CalendarDay = {
  date: string;
  /** Price of the night (an hour unit: of each hour) before discounts; null without a price. */
  price: number | null;
  source: DaySource;
  blocked: boolean;
  past: boolean;
  booking: CalendarBooking | null;
};

export type CalendarDiscount = {
  /** `long_prices` id. */
  id: string;
  name: string;
  enabled: boolean;
  percent: number | null;
};

export type CalendarUnit = {
  id: string;
  title: string;
  propertyName: string | null;
  rentType: RentKind;
  basePrice: number | null;
  /** 0 = no limit. */
  minNights: number;
  maxNights: number;
  /** Months ahead guests can book. */
  windowMonths: number;
  discounts: CalendarDiscount[];
  enabledDiscounts: number;
};

export type CalendarMonth = {
  unit: CalendarUnit;
  /** `YYYY-MM`. */
  month: string;
  /** Today in the app time zone (`YYYY-MM-DD`). */
  today: string;
  days: CalendarDay[];
};

export type CalendarResult =
  | { state: "ok"; units: CalendarUnitOption[]; calendar: CalendarMonth }
  | { state: "empty" }
  | { state: "not_found" }
  | { state: "error" };

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export const isMonth = (value: string) => MONTH.test(value);

/** `?unit=&month=` -> the unit id and month asked for (anything invalid is dropped). */
export function parseCalendarParams(params: SearchParams): {
  unit: string | null;
  month: string | null;
} {
  const unit = first(params.unit).trim();
  const month = first(params.month).trim();
  return { unit: isUuid(unit) ? unit : null, month: isMonth(month) ? month : null };
}

/** The calendar page of a unit and month (no month: this month). */
export function calendarHref(unit: string | null, month: string | null = null): string {
  const query = new URLSearchParams();
  if (unit) query.set("unit", unit);
  if (month) query.set("month", month);
  const text = query.toString();
  return text ? `${calendarPath}?${text}` : calendarPath;
}

/** `YYYY-MM` moved by `delta` months. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const dayText = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The days of a range, both ends included, whatever order they come in. */
export function daysBetween(a: string, b: string): string[] {
  const [from, to] = a <= b ? [a, b] : [b, a];
  const count = Math.round((dayMs(to) - dayMs(from)) / DAY_MS) + 1;
  return Array.from({ length: count }, (_, i) => dayText(dayMs(from) + i * DAY_MS));
}

/**
 * The cells of the month grid: whole weeks from Sunday (the design's first column) to Saturday,
 * with the days of the months around it to fill the first and last week.
 */
export function monthGrid(month: string): { date: string; inMonth: boolean }[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const start = Date.UTC(y, m - 1, 1);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = new Date(start).getUTCDay();
  const total = Math.ceil((lead + days) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const date = dayText(start + (i - lead) * DAY_MS);
    return { date, inMonth: date.slice(0, 7) === month };
  });
}

/* ---------- backend -> view ---------- */

const rentOf = (v: unknown): RentKind => (v === "hour" ? "hour" : "day");
const sourceOf = (v: unknown): DaySource => (v === "day" || v === "weekend" ? v : "base");
const list = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);

export function toCalendarUnits(data: unknown): CalendarUnitOption[] {
  return list(data).flatMap((row) => {
    const id = str(row.id);
    return id
      ? [
          {
            id,
            title: str(row.title) ?? "-",
            propertyName: str(row.property_name),
            rentType: rentOf(row.rent_type),
          },
        ]
      : [];
  });
}

function toDay(row: Row): CalendarDay | null {
  const date = str(row.date);
  if (!date || !DAY.test(date)) return null;
  const booking = isRow(row.booking) ? row.booking : null;
  const bookingId = booking ? str(booking.id) : null;
  return {
    date,
    price: num(row.price),
    source: sourceOf(row.source),
    blocked: row.blocked === true,
    past: row.past === true,
    booking:
      booking && bookingId
        ? { id: bookingId, code: str(booking.unique_id), guest: str(booking.guest) }
        : null,
  };
}

/** `GET business/calendar/:unit` -> the view, or null when it is not a calendar. */
export function toCalendarMonth(data: unknown): CalendarMonth | null {
  if (!isRow(data) || !isRow(data.unit)) return null;
  const unit = data.unit;
  const id = str(unit.id);
  const month = str(data.month);
  const today = str(data.today);
  if (!id || !month || !isMonth(month) || !today || !DAY.test(today)) return null;
  const discounts = list(unit.discounts).flatMap((row): CalendarDiscount[] => {
    const discountId = str(row.id);
    return discountId
      ? [
          {
            id: discountId,
            name: str(row.name) ?? "-",
            enabled: row.enabled === true,
            percent: num(row.percent),
          },
        ]
      : [];
  });
  return {
    unit: {
      id,
      title: str(unit.title) ?? "-",
      propertyName: str(unit.property_name),
      rentType: rentOf(unit.rent_type),
      basePrice: num(unit.base_price),
      minNights: Math.max(0, num(unit.less_time_reservation) ?? 0),
      maxNights: Math.max(0, num(unit.more_time_reservation) ?? 0),
      windowMonths: Math.max(0, Math.trunc(num(unit.availability_window) ?? 3)),
      discounts,
      enabledDiscounts: discounts.filter((d) => d.enabled).length,
    },
    month,
    today,
    days: list(data.days)
      .map(toDay)
      .filter((d): d is CalendarDay => d !== null),
  };
}

/** "561 · الوحدة 1": the property, then the unit. */
export const unitLabel = (unit: { title: string; propertyName: string | null }) =>
  unit.propertyName ? `${unit.propertyName} · ${unit.title}` : unit.title;

/* ---------- selection ---------- */

/** A day the owner can pick: in the month, not past, not held by a booking. */
export const isEditable = (day: CalendarDay | undefined): day is CalendarDay =>
  !!day && !day.past && !day.booking;

export type Selection = { anchor: string; end: string };

/**
 * The next selection after a click on `day` (owner rule: a first day, then a last day makes a
 * range; shift+click always ranges from the first day). A click on the only picked day clears it,
 * a click after a range starts again.
 */
export function nextSelection(
  current: Selection | null,
  day: string,
  shift: boolean,
): Selection | null {
  if (!current) return { anchor: day, end: day };
  const single = current.anchor === current.end;
  if (shift) return { anchor: current.anchor, end: day };
  if (single && current.anchor === day) return null;
  if (single) return { anchor: current.anchor, end: day };
  return { anchor: day, end: day };
}

export type SelectionSummary = {
  /** Days of the range in the shown month. */
  days: string[];
  /** The days a change applies to (not past, not booked). */
  editable: CalendarDay[];
  /** Days with a real booking inside the range (skipped). */
  booked: number;
  /** Every editable day is blocked / available (null: mixed or none). */
  status: "available" | "blocked" | null;
  /** The price all the editable days share, or null. */
  price: number | null;
};

export function summarize(selection: Selection, days: CalendarDay[]): SelectionSummary {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const range = daysBetween(selection.anchor, selection.end).filter((d) => byDate.has(d));
  const picked = range.map((d) => byDate.get(d) as CalendarDay);
  const editable = picked.filter(isEditable);
  const booked = picked.filter((d) => d.booking).length;
  const blocked = editable.filter((d) => d.blocked).length;
  const prices = new Set(editable.map((d) => d.price));
  const [price] = [...prices];
  return {
    days: range,
    editable,
    booked,
    status:
      editable.length === 0
        ? null
        : blocked === editable.length
          ? "blocked"
          : blocked === 0
            ? "available"
            : null,
    price: prices.size === 1 && price !== undefined ? price : null,
  };
}

/* ---------- values typed in the edit boxes ---------- */

export type ValueError = "required" | "number" | "integer" | "min" | "max" | "maxAfterMin";

const INT = /^\d+$/;
const MONEY = /^\d+(\.\d{1,2})?$/;

/** Western digits for the Arabic-Indic ones a phone keyboard may type. */
export const westernDigits = (value: string) =>
  value
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٫,]/g, ".");

function wholeProblem(value: string, min: number, max: number): ValueError | null {
  const v = westernDigits(value);
  if (v === "") return "required";
  if (!INT.test(v)) return "integer";
  const n = Number(v);
  if (n < min) return "min";
  return n > max ? "max" : null;
}

/** A night price (2 decimals at most, 1 or more). */
export function priceProblem(value: string): ValueError | null {
  const v = westernDigits(value);
  if (v === "") return "required";
  if (!MONEY.test(v)) return "number";
  const n = Number(v);
  if (n < 1) return "min";
  return n > PRICE_MAX ? "max" : null;
}

/** A discount percent: whole, 1-100 (`updateLongPriceUnit`). */
export const percentProblem = (value: string) => wholeProblem(value, 1, 100);

/** Months ahead guests can book. */
export const windowProblem = (value: string) => wholeProblem(value, 1, WINDOW_MAX);

/**
 * Minimum or maximum nights (0 = no limit). When both are set the maximum must be above the
 * minimum (the rule of the prices page).
 */
export function nightsProblem(
  field: "min" | "max",
  value: string,
  other: number,
): ValueError | null {
  const problem = wholeProblem(value, 0, NIGHTS_MAX);
  if (problem) return problem;
  const n = Number(westernDigits(value));
  const [min, max] = field === "min" ? [n, other] : [other, n];
  return min > 0 && max > 0 && max <= min ? "maxAfterMin" : null;
}

export const numberOf = (value: string) => Number(westernDigits(value));
