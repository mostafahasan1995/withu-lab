import type { Locale } from "@withu/i18n";
import { isBookingStatus } from "@/lib/dashboard/types";
import type { BookingDetails, BookingRow, BookingSource, Duration } from "./types";

/**
 * Backend reservation (withunew-back `presentReservation` + relations) -> view models.
 * List rows come from `GET /admin/reservation`, details from `GET /admin/reservation/:id`.
 */

export type Row = Record<string, unknown>;
export const isRow = (v: unknown): v is Row =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const obj = (v: unknown): Row => (isRow(v) ? v : {});

/** `translated_data` holds the machine translation of the request language; else the raw field. */
function localized(row: Row, field: string): string | null {
  return str(obj(row.translated_data)[field]) ?? textOf(row[field]);
}

/** A text that may be translated (`{ ar, en }`) or plain. */
function textOf(value: unknown, locale?: Locale): string | null {
  if (isRow(value)) return (locale && str(value[locale])) ?? str(value.ar) ?? str(value.en);
  return str(value);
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

export function toBookingRow(row: Row, locale: Locale): BookingRow | null {
  const id = str(row.id);
  const status = row.status;
  if (!id || !isBookingStatus(status)) return null;
  const tenant = obj(row.user_ordinary);
  const property = obj(row.property);
  const units = Array.isArray(row.units) ? row.units.filter(isRow) : [];
  const propertyName = localized(property, "name") ?? textOf(property.name, locale);
  return {
    id,
    code: str(row.unique_id) ?? id.slice(0, 8),
    guest: nameOf(tenant) ?? "-",
    phone: str(tenant.phone),
    unit: (units[0] && localized(units[0], "title")) ?? propertyName ?? "-",
    property: propertyName,
    checkIn: str(row.from),
    checkOut: str(row.to),
    duration: durationOf(row),
    amount: num(row.final_price),
    status,
    source: sourceOf(row.reservation_source),
  };
}

export function toBookingDetails(row: Row, locale: Locale): BookingDetails | null {
  const base = toBookingRow(row, locale);
  if (!base) return null;
  const tenant = obj(row.user_ordinary);
  const property = obj(row.property);
  const location = obj(property.location);
  const lessor = obj(property.user);
  const units = Array.isArray(row.units) ? row.units.filter(isRow) : [];
  const type = tenant.type;
  const address = [localized(location, "neighborhood"), localized(location, "street")]
    .filter(Boolean)
    .join(locale === "ar" ? "، " : ", ");
  return {
    ...base,
    guestEmail: str(tenant.email),
    guestType: type === "individual" || type === "company" ? type : null,
    escorts: num(row.escorts) ?? 0,
    escortsChild: num(row.escorts_child) ?? 0,
    city: localized(location, "city"),
    address: address || null,
    lessor: nameOf(lessor),
    lessorPhone: str(lessor.phone),
    units: units.map((u) => localized(u, "title")).filter((t): t is string => t !== null),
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
