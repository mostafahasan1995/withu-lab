import type { Locale } from "@withu/i18n";
import {
  isBookingStatus,
  type BookingDetails,
  type BookingRow,
  type BookingSource,
  type Duration,
} from "./types";

/**
 * Backend reservation (withunew-back `presentReservation` + relations) -> view models. Lists come
 * from `GET /business/reservation`, details from `GET /business/reservation/:id`; the backend
 * only returns the signed-in lessor's own reservations.
 */

export type Row = Record<string, unknown>;
export const isRow = (v: unknown): v is Row =>
  typeof v === "object" && v !== null && !Array.isArray(v);
export const str = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : null;
export const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
export const obj = (v: unknown): Row => (isRow(v) ? v : {});

/** A text that may be translated (`{ ar, en }`) or plain. */
function textOf(value: unknown, locale: Locale): string | null {
  if (isRow(value)) return str(value[locale]) ?? str(value.ar) ?? str(value.en);
  return str(value);
}

/** `translated_data` holds the machine translation of the request language; else the raw field. */
export function localized(row: Row, field: string, locale: Locale): string | null {
  return str(obj(row.translated_data)[field]) ?? textOf(row[field], locale);
}

function durationOf(row: Row): Duration | null {
  const days = num(row.num_days) ?? 0;
  const hours = num(row.num_hours) ?? 0;
  if (row.rent_type === "hour" && hours > 0) return { unit: "hours", count: hours };
  if (days > 0) return { unit: "nights", count: days };
  return hours > 0 ? { unit: "hours", count: hours } : null;
}

const sourceOf = (v: unknown): BookingSource | null =>
  v === "with_u" || v === "reception" ? v : null;

const nameOf = (person: Row) => str(person.username) ?? str(person.company_name);

/** Names the owner saved in the customer list, by tenant account id (`user_ordinary_id`). */
export type CustomerNames = ReadonlyMap<string, string>;

/**
 * Guest of a reservation: the tenant account's own name, else the name the owner saved for this
 * guest in the customer list (reception guests often have no account name), else the phone.
 */
function guestOf(row: Row, names?: CustomerNames): string {
  const tenant = obj(row.user_ordinary);
  const id = str(row.user_ordinary_id) ?? str(tenant.id);
  return nameOf(tenant) ?? (id ? names?.get(id) : undefined) ?? str(tenant.phone) ?? "-";
}

/** `GET /business/CustomerList/FiltersAndSearch` page -> customer names by tenant account id. */
export function customerNamesOf(page: unknown): Map<string, string> {
  const rows = isRow(page) && Array.isArray(page.data) ? page.data.filter(isRow) : [];
  const names = new Map<string, string>();
  for (const row of rows) {
    const id = str(row.user_ordinary_id);
    const name = nameOf(row);
    if (id && name && !names.has(id)) names.set(id, name);
  }
  return names;
}

const unitsOf = (row: Row) => (Array.isArray(row.units) ? row.units.filter(isRow) : []);

export function toBookingRow(row: Row, locale: Locale, names?: CustomerNames): BookingRow | null {
  const id = str(row.id);
  const status = row.status;
  if (!id || !isBookingStatus(status)) return null;
  const tenant = obj(row.user_ordinary);
  const property = obj(row.property);
  const units = unitsOf(row);
  const propertyName = localized(property, "name", locale);
  return {
    id,
    code: str(row.unique_id) ?? id.slice(0, 8),
    guest: guestOf(row, names),
    phone: str(tenant.phone),
    unit: (units[0] && localized(units[0], "title", locale)) ?? propertyName ?? "-",
    property: propertyName,
    checkIn: str(row.from),
    checkOut: str(row.to),
    duration: durationOf(row),
    amount: num(row.final_price),
    status,
    source: sourceOf(row.reservation_source),
  };
}

export function toBookingDetails(
  row: Row,
  locale: Locale,
  names?: CustomerNames,
): BookingDetails | null {
  const base = toBookingRow(row, locale, names);
  if (!base) return null;
  const tenant = obj(row.user_ordinary);
  const location = obj(obj(row.property).location);
  return {
    ...base,
    guestEmail: str(tenant.email),
    escorts: num(row.escorts) ?? 0,
    escortsChild: num(row.escorts_child) ?? 0,
    city: localized(location, "city", locale),
    units: unitsOf(row)
      .map((u) => localized(u, "title", locale))
      .filter((t): t is string => t !== null),
    price: {
      total: num(row.total_price),
      discount: num(row.rent_discount_amount),
      tax: num(row.state_tax_amount),
      insurance: num(row.insurance),
      final: num(row.final_price),
      received: num(row.received_amount),
      remaining: num(row.remaining_amount),
    },
    createdAt: str(row.created_at),
  };
}

/** Rows of a Laravel-style page (`{ data: [...] }`) or of a plain array, mapped; bad rows dropped. */
export function bookingRowsOf(page: unknown, locale: Locale, names?: CustomerNames): BookingRow[] {
  const list = Array.isArray(page)
    ? page
    : isRow(page) && Array.isArray(page.data)
      ? page.data
      : [];
  return list
    .filter(isRow)
    .map((row) => toBookingRow(row, locale, names))
    .filter((b): b is BookingRow => b !== null);
}

/** `total` of a Laravel-style page, or the length of a plain array. */
export function totalOf(page: unknown): number | null {
  if (Array.isArray(page)) return page.length;
  return isRow(page) ? num(page.total) : null;
}

/** `company_name` or `username` of `GET /business/profile` (`{ user: {...} }`), or null. */
export function profileName(data: unknown): string | null {
  const user = obj(obj(data).user);
  return str(user.company_name) ?? str(user.username);
}
