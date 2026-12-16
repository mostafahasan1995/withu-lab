import type { Locale } from "@withu/i18n";
import { displayHtml } from "./rich-html";
import {
  isBookingStatus,
  type BookingDetails,
  type BookingFull,
  type Party,
  type PaymentLine,
  type RentLine,
  type BookingRow,
  type BookingSource,
  type Duration,
  type MoneySummary,
  type Stay,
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
    createdAt: str(row.created_at),
    received: num(row.received_amount),
    paymentDueIn: status === "payment_pending" ? dueIn(row.payment_due_in) : null,
    refused: status === "cancel" && str(row.refused_at) !== null,
    refusalReason: status === "cancel" ? str(row.refusal_reason) : null,
  };
}

/** `payment_due_in`: whole seconds, never below 0; null without one. */
function dueIn(value: unknown): number | null {
  const seconds = num(value);
  return seconds === null ? null : Math.max(0, Math.floor(seconds));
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

const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);

/** A part of an address: empty text, and the words "null" / "undefined" of old data, are none. */
const part = (v: unknown): string | null => {
  const text = str(v);
  return text && !/^(null|undefined)$/i.test(text) ? text : null;
};
const join = (parts: unknown[]) =>
  parts
    .map(part)
    .filter((p): p is string => p !== null)
    .join("، ") || null;

/**
 * A saved full address without its empty parts: older clients joined the parts with "-" or a
 * comma even when one was missing, which left "null" in the text ("null-صقلية-سعودية").
 */
export function cleanAddress(value: unknown): string | null {
  const text = str(value);
  if (!text) return null;
  // [part, separator, part, separator, part, ...]
  const pieces = text.split(/(\s*[-،,]\s*)/);
  let out = "";
  for (let i = 0; i < pieces.length; i += 2) {
    const piece = part(pieces[i]);
    if (piece) out = out ? `${out}${pieces[i - 1] ?? "، "}${piece}` : piece;
  }
  return out || null;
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

const WEEKDAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/**
 * The kind of a night group: a night with its own price (business calendar) is a group keyed by
 * its date (`2027-01-06`); it shows as its weekday.
 */
export const nightKindOf = (key: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(key)
    ? (WEEKDAY_KEYS[new Date(`${key}T00:00:00Z`).getUTCDay()] ?? key)
    : key;

/**
 * Rent lines of a quote (`price_calculation_details` of a reservation, or the answer of
 * `CalculateTheReservationPrice`): per unit, its night groups (or its hours), then its services.
 */
export function rentLinesOf(details: unknown, locale: Locale): RentLine[] {
  const units = rows(obj(details).details_unit_prices);
  return units.flatMap((unit) => {
    const title = localized(unit, "title", locale);
    const days = obj(unit.days);
    const rank = (key: string) => GROUP_ORDER.indexOf(nightKindOf(key));
    const nights = Object.keys(days)
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
      .flatMap((key): RentLine[] => {
        const kind = nightKindOf(key);
        const group = obj(days[key]);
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
    return [...nights, ...hourLines, ...services];
  });
}

const cents = (value: number) => Math.round(value * 100) / 100;
const sumOf = (values: number[]) => cents(values.reduce((a, b) => a + b, 0));

/** Order of the grouped rows: the night groups (GROUP_ORDER), the hours, then the services. */
const rankOf = (kind: string) =>
  kind === "service" ? 200 : kind === "hours" ? 100 : GROUP_ORDER.indexOf(kind);

/**
 * Rows of the booking page's rent table: the rent lines of all units grouped by their label and
 * price ("الخميس 3×750"), without the unit names; a service stays a row of its own name.
 */
export function groupedRentLines(lines: RentLine[]): RentLine[] {
  const groups = new Map<string, RentLine>();
  for (const line of lines) {
    const title = line.kind === "service" ? line.title : null;
    const key = JSON.stringify([line.kind, title, line.price]);
    const found = groups.get(key);
    groups.set(
      key,
      found
        ? {
            ...found,
            count: found.count + line.count,
            total:
              found.total === null || line.total === null ? null : cents(found.total + line.total),
          }
        : { ...line, title },
    );
  }
  return [...groups.values()].sort((a, b) => rankOf(a.kind) - rankOf(b.kind));
}

/** `HH:MM[:SS]` -> minutes of the day, or null. */
function minutesOf(value: unknown): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(str(value) ?? "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * The stay of the booking page: hours for hourly rent; for daily rent, days when the unit is a
 * day use (its check-out time, `leaving_time`, is later than its check-in time, `access_time`),
 * else nights. The count is per unit (the booking's `num_days` adds up all its units).
 */
function stayOf(row: Row, unit: Row): Stay | null {
  const duration = durationOf(row);
  if (!duration) return null;
  const hourly = duration.unit === "hours";
  const perUnit = rows(obj(row.price_calculation_details).details_unit_prices).map(
    (u) => num(hourly ? u.num_hours : u.num_days) ?? 0,
  );
  const count = Math.max(0, ...perUnit) || duration.count;
  if (hourly) return { unit: "hours", count };
  const checkIn = minutesOf(unit.access_time);
  const checkOut = minutesOf(unit.leaving_time);
  const dayUse = checkIn !== null && checkOut !== null && checkOut > checkIn;
  return { unit: dayUse ? "days" : "nights", count };
}

/**
 * The money card (see `MoneySummary`) from the reservation and its price snapshot. The struck
 * total is the price before the coupon and the lessor's discount, with the same platform fee and
 * VAT rates: (rent + services) x (1 + fee%) x (1 + VAT%) (backend price-engine.ts).
 */
export function summaryOf(row: Row, locale: Locale): MoneySummary {
  const details = obj(row.price_calculation_details);
  const units = rows(details.details_unit_prices);
  const hourly = row.rent_type === "hour";
  const servicesOf = (unit: Row) => rows(unit.services).map((s) => num(s.price) ?? 0);
  const rent = units.map((unit) => {
    const lines = rentLinesOf({ details_unit_prices: [unit] }, locale).filter(
      (line) => line.kind !== "service",
    );
    return {
      title: localized(unit, "title", locale),
      count: num(hourly ? unit.num_hours : unit.num_days) ?? 0,
      total: num(unit.total_unit_price_after) ?? sumOf(lines.map((line) => line.total ?? 0)),
    };
  });
  const allServices = units.flatMap(servicesOf);
  const services = allServices.length ? sumOf(allServices) : null;
  const gross = sumOf(
    units.map(
      (unit, i) => num(unit.total_unit_price) ?? (rent[i]?.total ?? 0) + sumOf(servicesOf(unit)),
    ),
  );
  const afterCoupon = num(details.final_unit_price);
  const coupon =
    afterCoupon !== null && gross - afterCoupon >= 0.01 ? cents(gross - afterCoupon) : null;
  const discount = num(row.rent_discount_amount);
  const percent = num(row.rent_discount);
  const commission = num(row.tenant_commission_amount);
  const commissionRate = num(row.tenant_commission) ?? 0;
  const vat = num(row.state_tax) ?? 0;
  const discounted = (coupon ?? 0) > 0 || (discount ?? 0) > 0;
  return {
    rent,
    services,
    coupon,
    discount,
    discountPercent:
      row.rent_discount_type === "percent" && percent && percent > 0 ? percent : null,
    commission: commission && commission > 0 ? commission : null,
    commissionRate: commission && commission > 0 && commissionRate > 0 ? commissionRate : null,
    tax: num(row.state_tax_amount),
    final: num(row.final_price),
    beforeDiscount:
      discounted && gross > 0 ? cents(gross * (1 + commissionRate / 100) * (1 + vat / 100)) : null,
    received: num(row.received_amount),
    remaining: num(row.remaining_amount),
  };
}

/**
 * `payment_lines` of a reservation (backend: the invoice's desk payments, else paid online
 * payments), each with the name of its bank (`bank_name`, else `account_name`) when it has one.
 */
function paymentsOf(value: unknown): PaymentLine[] {
  return rows(value).flatMap((line) => {
    const name = str(line.name);
    const bank = str(line.bank_name) ?? str(line.account_name);
    return name ? [{ name, amount: num(line.amount), bank }] : [];
  });
}

function partyOf(person: Row): Party {
  return {
    name: nameOf(person),
    phone: str(person.phone),
    address:
      cleanAddress(person.full_address) ??
      join([
        person.national_address_street,
        person.national_address_neighborhood,
        person.city,
        part(person.national_address_country) ?? person.country,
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

/** `GET /business/reservation/:id` -> the booking page / the expanded card. */
export function toBookingFull(row: Row, locale: Locale, names?: CustomerNames): BookingFull | null {
  const base = toBookingDetails(row, locale, names);
  if (!base) return null;
  const property = obj(row.property);
  const location = obj(property.location);
  const unit = unitsOf(row)[0] ?? {};
  // The lessor's own record of the guest (customer list) first: reception guests are typed there.
  const customer = obj(row.customer);
  const account = partyOf(obj(row.user_ordinary));
  const saved = partyOf(customer);
  const guestInfo: Party = {
    name: base.guest,
    phone: saved.phone ?? account.phone,
    address: saved.address ?? account.address,
    identity: saved.identity ?? account.identity,
    nationality: saved.nationality ?? account.nationality,
    commercialRegister: saved.commercialRegister ?? account.commercialRegister,
    taxNumber: saved.taxNumber ?? account.taxNumber,
  };
  const lessor = partyOf(obj(property.user));
  const terms = obj(obj(property.user).terms_conditions_user);
  const street = localized(location, "street", locale);
  const neighborhood = localized(location, "neighborhood", locale);
  const rentType = row.rent_type === "day" || row.rent_type === "hour" ? row.rent_type : null;
  const dir = locale === "ar" ? "rtl" : "ltr";
  const taxRate = num(row.state_tax);
  return {
    ...base,
    rentType,
    guestInfo,
    lessor,
    unitNumber: str(unit.num_unit) ?? (num(unit.num_unit) === null ? null : String(unit.num_unit)),
    address: join([base.city, neighborhood, street]),
    location: {
      street: join([neighborhood, street]),
      building: str(location.building),
      zipCode: str(location.zip_code),
      lat: coordinate(location.lat),
      lng: coordinate(location.lng),
    },
    features: rows(unit.features).flatMap((f) => {
      const name = localized(f, "name", locale);
      return name ? [name] : [];
    }),
    rentLines: rentLinesOf(row.price_calculation_details, locale),
    stay: stayOf(row, unit),
    summary: summaryOf(row, locale),
    payments: paymentsOf(row.payment_lines),
    taxRate: taxRate && taxRate > 0 ? taxRate : null,
    // HTML of the terms editor, cleaned again for the page (./rich-html.ts).
    terms: {
      conditions: displayHtml(str(terms.conditions), dir),
      cancellationPolicy: displayHtml(str(terms.cancellation_policy), dir),
    },
    contract: displayHtml(str(row.contract), dir),
    notes: rows(row.notes).flatMap((n) => {
      const note = str(n.note);
      return note ? [note] : [];
    }),
  };
}

const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
};

/**
 * Text of a contract that may be HTML (the contract editor stores rich text): line breaks kept,
 * tags dropped, the common entities decoded. Shown as plain text, never as HTML.
 */
export function plainText(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name: string) => ENTITIES[name] ?? "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
