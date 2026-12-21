import type { Locale } from "@withu/i18n";
import { isBookingStatus } from "@/lib/dashboard/types";
import { displayHtml } from "./rich-html";
import type {
  BookingFull,
  BookingRow,
  BookingSource,
  Duration,
  Lookups,
  Party,
  PaymentLine,
  RentLine,
} from "./types";

/**
 * Backend reservation (withunew-back `presentReservation` + relations) -> view models.
 * List rows come from `GET /admin/reservation`, details from `GET /admin/reservation/:id`.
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
const obj = (v: unknown): Row => (isRow(v) ? v : {});
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);
const join = (parts: (string | null)[], sep = "، ") => parts.filter(Boolean).join(sep) || null;

export const noLookups: Lookups = { categories: new Map(), features: new Map() };

/** A text that may be translated (`{ ar, en }`) or plain. */
function textOf(value: unknown, locale: Locale): string | null {
  if (isRow(value)) return str(value[locale]) ?? str(value.ar) ?? str(value.en);
  return str(value);
}

/** `translated_data` holds the machine translation of the request language; else the raw field. */
function localized(row: Row, field: string, locale: Locale): string | null {
  return str(obj(row.translated_data)[field]) ?? textOf(row[field], locale);
}

/** `GET /translatedConfig` -> category and feature names by id (in the request language). */
export function lookupsOf(data: unknown): Lookups {
  const names = (list: unknown) => {
    const map = new Map<string, string>();
    for (const row of rows(list)) {
      const id = str(row.id);
      const name = str(row.name);
      if (id && name) map.set(id, name);
    }
    return map;
  };
  const body = obj(data);
  return { categories: names(body.categories), features: names(body.features) };
}

function durationOf(row: Row): Duration | null {
  const days = num(row.num_days) ?? 0;
  const hours = num(row.num_hours) ?? 0;
  if (row.rent_type === "hour" && hours > 0) return { unit: "hours", count: hours };
  if (days > 0) return { unit: "days", count: days };
  return hours > 0 ? { unit: "hours", count: hours } : null;
}

const sourceOf = (v: unknown): BookingSource | null =>
  v === "with_u" || v === "reception" ? v : null;

const nameOf = (person: Row) => str(person.username) ?? str(person.company_name);

/**
 * Guest of a reservation: the tenant account's own name, else the name the lessor saved for this
 * guest in their customer list (`customer`: reception guests are often named only there), else
 * the phone.
 */
function guestOf(row: Row): string {
  const tenant = obj(row.user_ordinary);
  return nameOf(tenant) ?? nameOf(obj(row.customer)) ?? str(tenant.phone) ?? "-";
}

/** The final price; 0 or none means the booking has no price to show. */
function amountOf(row: Row): number | null {
  const final = num(row.final_price);
  return final !== null && final > 0 ? final : null;
}

export function toBookingRow(row: Row, locale: Locale, lookups = noLookups): BookingRow | null {
  const id = str(row.id);
  const status = row.status;
  if (!id || !isBookingStatus(status)) return null;
  const tenant = obj(row.user_ordinary);
  const unit = rows(row.units)[0];
  const propertyName = localized(obj(row.property), "name", locale);
  const unitTitle = (unit && localized(unit, "title", locale)) ?? propertyName ?? "-";
  const category = unit ? lookups.categories.get(str(unit.unit_category_id) ?? "") : undefined;
  return {
    id,
    code: str(row.unique_id) ?? id.slice(0, 8),
    guest: guestOf(row),
    phone: str(tenant.phone),
    unit: unitTitle,
    kind: category ?? unitTitle,
    property: propertyName,
    checkIn: str(row.from),
    checkOut: str(row.to),
    duration: durationOf(row),
    amount: amountOf(row),
    status,
    source: sourceOf(row.reservation_source),
    createdAt: str(row.created_at),
  };
}

/** Rows of a Laravel-style page (`{ data: [...] }`) or of a plain array, mapped; bad rows dropped. */
export function bookingRowsOf(page: unknown, locale: Locale, lookups = noLookups): BookingRow[] {
  const list = Array.isArray(page) ? page : isRow(page) ? page.data : [];
  return rows(list)
    .map((row) => toBookingRow(row, locale, lookups))
    .filter((b): b is BookingRow => b !== null);
}

/** `deal`, weekday and `other_days` groups of a day quote, in this order. */
const GROUP_ORDER = [
  "deal",
  "saturday",
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "other_days",
];

/**
 * Rent lines of the saved quote (`price_calculation_details`): per unit, its day groups (or its
 * hours), then its services.
 */
export function rentLinesOf(details: unknown, locale: Locale): RentLine[] {
  return rows(obj(details).details_unit_prices).flatMap((unit) => {
    const title = localized(unit, "title", locale);
    const days = obj(unit.days);
    const groups = Object.keys(days)
      .sort((a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b))
      .flatMap((kind): RentLine[] => {
        const group = obj(days[kind]);
        const count = num(group.count) ?? 0;
        return count > 0
          ? [
              {
                kind,
                title,
                count,
                price: num(group.afterPrice),
                total: num(group.total_price_after),
              },
            ]
          : [];
      });
    const hours = num(unit.num_hours) ?? 0;
    const hourPrice = num(obj(unit.hours).afterPrice);
    const hourLines: RentLine[] =
      hours > 0
        ? [
            {
              kind: "hours",
              title,
              count: hours,
              price: hourPrice,
              total: hourPrice === null ? null : Math.round(hourPrice * hours * 100) / 100,
            },
          ]
        : [];
    const services = rows(unit.services).map((service): RentLine => ({
      kind: "service",
      title: str(service.name),
      count: 1,
      price: num(service.price),
      total: num(service.price),
    }));
    return [...groups, ...hourLines, ...services];
  });
}

/** `payment_lines` (backend: the invoice's desk payments, else the paid online payments). */
function paymentsOf(value: unknown): PaymentLine[] {
  return rows(value).flatMap((line) => {
    const name = str(line.name);
    return name ? [{ name, amount: num(line.amount) }] : [];
  });
}

function partyOf(person: Row): Party {
  return {
    name: nameOf(person),
    phone: str(person.phone),
    address:
      str(person.full_address) ??
      join([
        str(person.national_address_street),
        str(person.national_address_neighborhood),
        str(person.city),
        str(person.national_address_country) ?? str(person.country),
      ]),
    identity: str(person.identity_residence),
    nationality: str(person.nationality),
    commercialRegister: str(person.commercial_registration_no) ?? str(person.commercial_register),
    taxNumber: str(person.tax_number),
  };
}

const coordinate = (v: unknown) => {
  const n = num(v);
  return n !== null && n !== 0 ? n : null;
};

/** `GET /admin/reservation/:id` -> the expanded card and the booking page. */
export function toBookingFull(row: Row, locale: Locale, lookups = noLookups): BookingFull | null {
  const base = toBookingRow(row, locale, lookups);
  if (!base) return null;
  const property = obj(row.property);
  const location = obj(property.location);
  const owner = obj(property.user);
  const unit = rows(row.units)[0] ?? {};
  // The lessor's own record of the guest (customer list) first: reception guests are typed there.
  const account = partyOf(obj(row.user_ordinary));
  const saved = partyOf(obj(row.customer));
  const guestInfo: Party = {
    name: base.guest,
    phone: saved.phone ?? account.phone,
    address: saved.address ?? account.address,
    identity: saved.identity ?? account.identity,
    nationality: saved.nationality ?? account.nationality,
    commercialRegister: saved.commercialRegister ?? account.commercialRegister,
    taxNumber: saved.taxNumber ?? account.taxNumber,
  };
  const terms = obj(owner.terms_conditions_user);
  const city = localized(location, "city", locale);
  const street = localized(location, "street", locale);
  const neighborhood = localized(location, "neighborhood", locale);
  const rentType = row.rent_type === "day" || row.rent_type === "hour" ? row.rent_type : null;
  const dir = locale === "ar" ? "rtl" : "ltr";
  const taxRate = num(row.state_tax);
  const unitNumber = num(unit.num_unit);
  return {
    ...base,
    rentType,
    guestInfo,
    lessor: partyOf(owner),
    unitNumber: str(unit.num_unit) ?? (unitNumber === null ? null : String(unitNumber)),
    // As the design writes it: city-street-neighbourhood.
    address: join([city, street, neighborhood], "-"),
    location: {
      building: str(location.building),
      zipCode: str(location.zip_code),
      lat: coordinate(location.lat),
      lng: coordinate(location.lng),
    },
    features: rows(unit.features).flatMap((f) => {
      const name = lookups.features.get(str(f.id) ?? "") ?? localized(f, "name", locale);
      return name ? [name] : [];
    }),
    rentLines: rentLinesOf(row.price_calculation_details, locale),
    payments: paymentsOf(row.payment_lines),
    price: {
      total: num(row.total_price),
      discount: num(row.rent_discount_amount),
      tax: num(row.state_tax_amount),
      insurance: num(row.insurance),
      final: num(row.final_price),
      received: num(row.received_amount),
      remaining: num(row.remaining_amount),
    },
    taxRate: taxRate && taxRate > 0 ? taxRate : null,
    // HTML of the terms editor, cleaned again for the page (./rich-html.ts).
    terms: {
      conditions: displayHtml(str(terms.conditions), dir),
      cancellationPolicy: displayHtml(str(terms.cancellation_policy), dir),
    },
  };
}
