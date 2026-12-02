import type { Locale } from "@withu/i18n";
import { isRow, localized, num, obj, str, type Row } from "./map";
import { isUuid, SEARCH_MAX, type SearchParams } from "./query";
import { WEEKEND_DAYS, type WeekendDay, type WizardOption } from "./wizard";

/**
 * "Price list" of the business area (designs business-prices 00-03): the owner's properties with
 * the prices of their units, and the "edit prices" page of one unit. Real backend data only
 * (withunew-back src/catalog/prices):
 * - GET  /business/PriceInterfaceSection/displayAllUnitsWithPrice?page=&per_page=&search=&sort=
 *        the owner's complete properties (name contains `search`; newest first, `sort=oldest`)
 *        with their complete units: `status` (guests see `active` units only), `price`
 *        (`price`, `type` day/hour, `hour_price`), `deposit` (percent), `long_time_prices`
 *        (`id`, `name`, `num_day`, `price` = percent)
 * - GET  /business/PriceInterfaceSection/showUnitPrice/:id   one unit's prices (404: not theirs)
 * - POST /business/PriceInterfaceSection/updateUnitPrice/:id (UpdateUnitPriceDto) saves all of
 *        them in one transaction: `type`, `price`, `hour_price` (null clears), `long_time_prices`
 *        ({ id, price, status 1 | 0 }), `last_week_price` (the days sent; the others are
 *        removed), `deposit`, `less_time_reservation` / `more_time_reservation` (0 and 0: no
 *        limits; else the maximum must be greater than the minimum).
 * - GET  /business/allFeatures `long_price`: every promotion the owner can turn on (shared with
 *        the add wizard, ./wizard-lookups.ts).
 * Pure functions only: the pages, the server action and the tests share them.
 */

export const pricesPath = "/business/pricing/prices";
export const editPricesHref = (unitId: string) => `${pricesPath}/${unitId}/edit`;

export const PRICE_SORTS = ["newest", "oldest"] as const;
export type PriceSort = (typeof PRICE_SORTS)[number];

export type PriceFilters = { search: string | null; sort: PriceSort; page: number };
export const noPriceFilters: PriceFilters = { search: null, sort: "newest", page: 1 };
export const PRICES_PER_PAGE = 10;
const MAX_PAGE = 100_000;
/** The long-stay promotion the list shows next to the day price ("price for every 7 days"). */
export const WEEK_DAYS = 7;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/** URL search params (`?q=&sort=&page=`) -> filters. Anything invalid is dropped. */
export function parsePriceFilters(params: SearchParams): PriceFilters {
  const search = first(params.q).trim().slice(0, SEARCH_MAX);
  const sort = first(params.sort);
  const page = Number.parseInt(first(params.page), 10);
  return {
    search: search || null,
    sort: sort === "oldest" ? "oldest" : "newest",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const hasPriceFilters = (f: PriceFilters) => Boolean(f.search);

export function pricesBackendQuery(f: PriceFilters, perPage = PRICES_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  if (f.search) query.set("search", f.search);
  if (f.sort === "oldest") query.set("sort", "oldest");
  return query.toString();
}

export function pricesHref(f: PriceFilters): string {
  const query = new URLSearchParams();
  if (f.search) query.set("q", f.search);
  if (f.sort !== "newest") query.set("sort", f.sort);
  if (f.page > 1) query.set("page", String(f.page));
  const text = query.toString();
  return text ? `${pricesPath}?${text}` : pricesPath;
}

/* ---------- the list ---------- */

export type PriceUnit = {
  id: string;
  title: string;
  /** Guests see the unit (`status` active). */
  displayed: boolean;
  /** Day price, when the unit rents by the day. */
  dayPrice: number | null;
  /** Hour price (an hour-only unit, or the hour price next to the day price). */
  hourPrice: number | null;
  /** Percent off a stay of 7 days or more, when the unit has that promotion. */
  weekPercent: number | null;
  /** Deposit percent of the booking total (0: none). */
  deposit: number;
};

export type PriceProperty = {
  id: string;
  name: string;
  units: PriceUnit[];
  /** At least one unit is shown to guests. */
  displayed: boolean;
};

export type PriceListResult =
  | {
      state: "ok";
      rows: PriceProperty[];
      total: number;
      page: number;
      lastPage: number;
      perPage: number;
    }
  | { state: "error" };

const list = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);

/** Day and hour price of a backend `price` row (`type` says what `price` is). */
export function ratesOf(price: unknown): { day: number | null; hour: number | null } {
  const row = obj(price);
  const value = num(row.price);
  const hour = num(row.hour_price);
  if (row.type === "hour") return { day: null, hour: hour ?? value };
  return { day: value, hour };
}

export function toPriceUnit(row: Row, locale: Locale): PriceUnit | null {
  const id = str(row.id);
  if (!id) return null;
  const rates = ratesOf(row.price);
  const week = list(row.long_time_prices).find((p) => num(p.num_day) === WEEK_DAYS);
  return {
    id,
    title: localized(row, "title", locale) ?? "-",
    displayed: row.status === "active",
    dayPrice: rates.day,
    hourPrice: rates.hour,
    weekPercent: week ? num(week.price) : null,
    deposit: num(row.deposit) ?? 0,
  };
}

export function toPriceProperty(row: Row, locale: Locale): PriceProperty | null {
  const id = str(row.id);
  if (!id) return null;
  const units = list(row.units)
    .map((u) => toPriceUnit(u, locale))
    .filter((u): u is PriceUnit => u !== null);
  return {
    id,
    name: localized(row, "name", locale) ?? "-",
    units,
    displayed: units.some((u) => u.displayed),
  };
}

const positive = (v: unknown, fallback: number) => {
  const n = num(v);
  return n !== null && n > 0 ? Math.trunc(n) : fallback;
};

/** The list answer (a Laravel-style page) -> the view model. */
export function toPriceList(data: unknown, locale: Locale, f: PriceFilters): PriceListResult {
  if (!isRow(data)) return { state: "error" };
  const rows = list(data.data)
    .map((row) => toPriceProperty(row, locale))
    .filter((p): p is PriceProperty => p !== null);
  return {
    state: "ok",
    rows,
    total: num(data.total) ?? rows.length,
    page: positive(data.current_page, f.page),
    lastPage: positive(data.last_page, 1),
    perPage: positive(data.per_page, PRICES_PER_PAGE),
  };
}

/* ---------- the edit page ---------- */

export type PromoValue = { on: boolean; percent: string };
export type DayValue = { on: boolean; price: string };

/** Everything the edit page changes; numbers are kept as typed. */
export type PriceForm = {
  dailyOn: boolean;
  dailyPrice: string;
  hourlyOn: boolean;
  hourlyPrice: string;
  /** `long_prices` id -> on/off and percent. */
  promos: Record<string, PromoValue>;
  weekendOn: boolean;
  /** One price for Thursday, Friday and Saturday, or a price per ticked day. */
  weekendMode: "same" | "perDay";
  weekendPrice: string;
  weekendDays: Record<WeekendDay, DayValue>;
  depositOn: boolean;
  depositPercent: string;
  limitOn: boolean;
  minBooking: string;
  maxBooking: string;
};

/** A promotion the owner can turn on (`long_prices`). */
export type Promo = { id: string; name: string; description: string | null };

export type UnitPrices = { unitId: string; title: string; form: PriceForm; promos: Promo[] };

export type UnitPricesResult =
  { state: "ok"; prices: UnitPrices } | { state: "not_found" | "error" };

/** A number as the form shows it (`120`, `12.5`), or "". */
const text = (v: unknown) => {
  const n = num(v);
  return n === null ? "" : String(n);
};

/**
 * `showUnitPrice` + the promotions of the lookups -> the page. A promotion the unit has but the
 * lookups miss is still listed (with the unit's name for it).
 */
export function toUnitPrices(
  unitId: string,
  data: unknown,
  lookups: WizardOption[],
): UnitPrices | null {
  if (!isRow(data)) return null;
  const hourType = data.type === "hour";
  const unitPrice = num(data.unit_price);
  const hourPrice = num(data.hour_price);
  const own = list(data.long_time_prices);
  const promos: Promo[] = lookups.map((o) => ({
    id: o.id,
    name: o.name,
    description: o.description ?? null,
  }));
  for (const row of own) {
    const id = str(row.id);
    if (id && !promos.some((p) => p.id === id)) {
      promos.push({ id, name: str(row.name) ?? "-", description: null });
    }
  }
  const promoValues: Record<string, PromoValue> = {};
  for (const p of promos) {
    const row = own.find((r) => r.id === p.id);
    promoValues[p.id] = { on: Boolean(row), percent: row ? text(row.price) : "" };
  }

  const weekend = list(data.last_week_price);
  const priceOf = (day: WeekendDay) => weekend.find((r) => r.day === day);
  const prices = WEEKEND_DAYS.map((day) => text(priceOf(day)?.price));
  const same =
    weekend.length > 0 && WEEKEND_DAYS.every((day, i) => priceOf(day) && prices[i] === prices[0]);
  const weekendDays = Object.fromEntries(
    WEEKEND_DAYS.map((day, i) => [day, { on: Boolean(priceOf(day)), price: prices[i] ?? "" }]),
  ) as Record<WeekendDay, DayValue>;

  const deposit = num(data.deposit) ?? 0;
  const less = num(data.less_time_reservation) ?? 0;
  const more = num(data.more_time_reservation) ?? 0;
  return {
    unitId,
    title: str(data.title) ?? "-",
    promos,
    form: {
      dailyOn: !hourType && unitPrice !== null,
      dailyPrice: hourType ? "" : text(unitPrice),
      hourlyOn: hourType ? (hourPrice ?? unitPrice) !== null : hourPrice !== null,
      hourlyPrice: hourType ? text(hourPrice ?? unitPrice) : text(hourPrice),
      promos: promoValues,
      weekendOn: weekend.length > 0,
      weekendMode: weekend.length === 0 || same ? "same" : "perDay",
      weekendPrice: same ? (prices[0] ?? "") : "",
      weekendDays,
      depositOn: deposit > 0,
      depositPercent: deposit > 0 ? String(deposit) : "",
      limitOn: more > 0,
      minBooking: more > 0 ? String(less) : "",
      maxBooking: more > 0 ? String(more) : "",
    },
  };
}

export type PriceErrorCode = "required" | "number" | "integer" | "min" | "max" | "after";
export type PriceErrors = Partial<Record<string, PriceErrorCode>>;

const DECIMAL = /^\d+(\.\d{1,2})?$/;
const INT = /^\d+$/;
/** prices.price is decimal(12,2). */
export const PRICE_MAX = 9_999_999_999;
const DURATION_MAX = 1000;

function decimalProblem(value: string, min: number, max: number): PriceErrorCode | null {
  const v = value.trim();
  if (v === "") return "required";
  if (!DECIMAL.test(v)) return "number";
  const n = Number(v);
  if (n < min) return "min";
  return n > max ? "max" : null;
}

function intProblem(value: string, min: number, max: number): PriceErrorCode | null {
  const v = value.trim();
  if (v === "") return "required";
  if (!INT.test(v)) return "integer";
  const n = Number(v);
  if (n < min) return "min";
  return n > max ? "max" : null;
}

function put(errors: PriceErrors, field: string, code: PriceErrorCode | null) {
  if (code) errors[field] = code;
}

/** Problems of the form; it is sent only when there are none. Percents are 1-100. */
export function priceFormErrors(f: PriceForm): PriceErrors {
  const errors: PriceErrors = {};
  if (!f.dailyOn && !f.hourlyOn) errors.dailyPrice = "required";
  if (f.dailyOn) put(errors, "dailyPrice", decimalProblem(f.dailyPrice, 1, PRICE_MAX));
  if (f.hourlyOn) put(errors, "hourlyPrice", decimalProblem(f.hourlyPrice, 1, PRICE_MAX));
  for (const [id, promo] of Object.entries(f.promos)) {
    if (promo.on) put(errors, `promo.${id}`, decimalProblem(promo.percent, 1, 100));
  }
  if (f.weekendOn && f.weekendMode === "same") {
    put(errors, "weekendPrice", decimalProblem(f.weekendPrice, 1, PRICE_MAX));
  }
  if (f.weekendOn && f.weekendMode === "perDay") {
    for (const day of WEEKEND_DAYS) {
      const value = f.weekendDays[day];
      if (value.on) put(errors, `weekend.${day}`, decimalProblem(value.price, 1, PRICE_MAX));
    }
  }
  if (f.depositOn) put(errors, "depositPercent", decimalProblem(f.depositPercent, 1, 100));
  if (f.limitOn) {
    put(errors, "minBooking", intProblem(f.minBooking, 1, DURATION_MAX));
    put(errors, "maxBooking", intProblem(f.maxBooking, 1, DURATION_MAX));
    if (!errors.minBooking && !errors.maxBooking && Number(f.maxBooking) <= Number(f.minBooking)) {
      errors.maxBooking = "after";
    }
  }
  return errors;
}

/**
 * Body of `updateUnitPrice`. Day only: day price, type `day`; hour only: hour price, type `hour`;
 * both: day price, type `day`, `hour_price`. Every known promotion is sent (off ones with status
 * 0, so the backend removes them). Weekend off sends no days (the backend removes them all).
 */
export function updatePricesBody(f: PriceForm, promoIds: string[]) {
  const daily = Number(f.dailyPrice.trim());
  const hourly = Number(f.hourlyPrice.trim());
  const price = f.dailyOn
    ? { type: "day", price: daily, hour_price: f.hourlyOn ? hourly : null }
    : { type: "hour", price: hourly, hour_price: null };
  const days: { day: WeekendDay; price: number }[] = !f.weekendOn
    ? []
    : f.weekendMode === "same"
      ? WEEKEND_DAYS.map((day) => ({ day, price: Number(f.weekendPrice.trim()) }))
      : WEEKEND_DAYS.filter((day) => f.weekendDays[day].on).map((day) => ({
          day,
          price: Number(f.weekendDays[day].price.trim()),
        }));
  return {
    ...price,
    long_time_prices: promoIds.map((id) => {
      const promo = f.promos[id];
      return promo?.on ? { id, price: Number(promo.percent.trim()), status: 1 } : { id, status: 0 };
    }),
    last_week_price: days,
    deposit: f.depositOn ? Number(f.depositPercent.trim()) : 0,
    less_time_reservation: f.limitOn ? Number(f.minBooking.trim()) : 0,
    more_time_reservation: f.limitOn ? Number(f.maxBooking.trim()) : 0,
  };
}

/** Backend field -> the form field that shows its error. */
export const PRICE_BACKEND_FIELDS: Record<string, string> = {
  type: "dailyPrice",
  price: "dailyPrice",
  hour_price: "hourlyPrice",
  long_time_prices: "promos",
  last_week_price: "weekend",
  deposit: "depositPercent",
  less_time_reservation: "minBooking",
  more_time_reservation: "maxBooking",
};

const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const isStr = (v: unknown): v is string => typeof v === "string";

/** The form as JSON text (sent by the browser) -> a form, or null when it is not one. */
export function parsePriceForm(value: string | null): PriceForm | null {
  if (!value) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    return null;
  }
  if (!isRow(raw)) return null;
  const bools = ["dailyOn", "hourlyOn", "weekendOn", "depositOn", "limitOn"] as const;
  const strings = [
    "dailyPrice",
    "hourlyPrice",
    "weekendPrice",
    "depositPercent",
    "minBooking",
    "maxBooking",
  ] as const;
  if (!bools.every((k) => isBool(raw[k])) || !strings.every((k) => isStr(raw[k]))) return null;
  if (raw.weekendMode !== "same" && raw.weekendMode !== "perDay") return null;
  if (!isRow(raw.promos) || !isRow(raw.weekendDays)) return null;
  const promos: Record<string, PromoValue> = {};
  for (const [id, v] of Object.entries(raw.promos)) {
    if (!isUuid(id) || !isRow(v) || !isBool(v.on) || !isStr(v.percent)) return null;
    promos[id] = { on: v.on, percent: v.percent };
  }
  const days = {} as Record<WeekendDay, DayValue>;
  for (const day of WEEKEND_DAYS) {
    const v = raw.weekendDays[day];
    if (!isRow(v) || !isBool(v.on) || !isStr(v.price)) return null;
    days[day] = { on: v.on, price: v.price };
  }
  return {
    dailyOn: raw.dailyOn as boolean,
    dailyPrice: raw.dailyPrice as string,
    hourlyOn: raw.hourlyOn as boolean,
    hourlyPrice: raw.hourlyPrice as string,
    promos,
    weekendOn: raw.weekendOn as boolean,
    weekendMode: raw.weekendMode,
    weekendPrice: raw.weekendPrice as string,
    weekendDays: days,
    depositOn: raw.depositOn as boolean,
    depositPercent: raw.depositPercent as string,
    limitOn: raw.limitOn as boolean,
    minBooking: raw.minBooking as string,
    maxBooking: raw.maxBooking as string,
  };
}
