import { isRow, num, obj, str } from "./map";
import { isUuid, toDay, type SearchParams } from "./query";

/**
 * The owner's customer list ("العملاء", design business-customers). Pure: used by the pages,
 * the dialogs and the server actions. Backend (withunew-back, `business/CustomerList/*`, every
 * route scoped to the signed-in owner; a customer is keyed by its tenant account id):
 * - GET  FiltersAndSearch?q=&page=&per_page=   the list (`q`: name, company, phone, identity
 *        number or readable number). Rows are the owner's own records (`business_tenants`); a
 *        WithU booking adds its guest once.
 * - GET  show/:user_ordinary_id                the owner's record (`business_customer`), the
 *        tenant account (`customer`: email), the totals and the reservations with this owner.
 * - GET  search?type=1&phone=                  is this phone already in the list?
 * - GET  search?phone=                         an active WithU tenant account with this phone.
 * - POST add                                   new customer (links or creates the account).
 * - PUT  updateCustomerInfo/:user_ordinary_id  edit the owner's record only.
 * - DELETE :user_ordinary_id                   remove it from the list.
 * Every choice is a URL search param (`?q=&hide=&page=`, one dialog: `?add=1`, `?edit=<id>`,
 * `?delete=<id>`), so the page renders on the server and works without JavaScript.
 */

export const customersHref = "/business/customers";
export const customerHref = (id: string) => `${customersHref}/${encodeURIComponent(id)}`;

/** Columns the owner may hide (the number and actions columns always stay). */
export const CUSTOMER_COLUMNS = [
  "name",
  "identityType",
  "identity",
  "nationality",
  "phone",
  "company",
] as const;
export type CustomerColumn = (typeof CUSTOMER_COLUMNS)[number];

export type CustomerFilters = {
  /** Part of the name, company, phone, identity number or `#number`. */
  q: string | null;
  hide: CustomerColumn[];
  page: number;
};

export const noCustomerFilters: CustomerFilters = { q: null, hide: [], page: 1 };

export const CUSTOMER_NOTICES = [
  "created",
  "updated",
  "deleted",
  "delete_failed",
  "not_found",
] as const;
export type CustomerNotice = (typeof CUSTOMER_NOTICES)[number];

export type CustomerDialog =
  { type: "add" } | { type: "edit"; id: string } | { type: "delete"; id: string };

export const CUSTOMERS_PER_PAGE = 10;
const MAX_PAGE = 100_000;
export const CUSTOMER_SEARCH_MAX = 100;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

const oneOf = <T extends string>(list: readonly T[], value: string): T | null =>
  (list as readonly string[]).includes(value) ? (value as T) : null;

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parseCustomerFilters(params: SearchParams): CustomerFilters {
  const q = first(params.q).trim().slice(0, CUSTOMER_SEARCH_MAX);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    q: q || null,
    hide: CUSTOMER_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseCustomerNotice = (params: SearchParams): CustomerNotice | null =>
  oneOf(CUSTOMER_NOTICES, first(params.notice));

/** The dialog of the URL (tenant account ids); the first one wins. */
export function parseCustomerDialog(params: SearchParams): CustomerDialog | null {
  const remove = first(params.delete).trim();
  if (isUuid(remove)) return { type: "delete", id: remove };
  const edit = first(params.edit).trim();
  if (isUuid(edit)) return { type: "edit", id: edit };
  return first(params.add) === "1" ? { type: "add" } : null;
}

/** Href of the list with these filters, optionally with a notice or a dialog open. */
export function customersListHref(
  f: CustomerFilters,
  extra: { notice?: CustomerNotice; dialog?: CustomerDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.q) query.set("q", f.q);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "delete") query.set("delete", dialog.id);
  const text = query.toString();
  return text ? `${customersHref}?${text}` : customersHref;
}

/** The filters of a list href sent back by a form; anything else gives the plain list. */
export function filtersOfCustomersHref(href: unknown): CustomerFilters {
  if (typeof href !== "string" || (href !== customersHref && !href.startsWith(`${customersHref}?`)))
    return noCustomerFilters;
  const query = new URLSearchParams(href.slice(customersHref.length + 1));
  return parseCustomerFilters(Object.fromEntries(query.entries()));
}

/** The same columns with one shown or hidden. */
export function toggledCustomerColumns(
  hide: CustomerColumn[],
  column: CustomerColumn,
): CustomerColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return CUSTOMER_COLUMNS.filter((c) => next.includes(c));
}

/** Query of `FiltersAndSearch`: `page`, `per_page` and the text search `q`. */
export function customersQuery(f: CustomerFilters, perPage = CUSTOMERS_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  const q = f.q?.trim().replace(/^#/, "").trim();
  if (q) query.set("q", q);
  return query.toString();
}

export type IdentityType = "identity" | "residence";
export type CustomerType = "individual" | "company";

/** One record of the owner's customer list (`business_tenants`). */
export type CustomerRecord = {
  /** Record id. */
  id: string;
  /** Tenant account id: the key of the show / edit / delete routes. */
  accountId: string | null;
  number: string | null;
  name: string | null;
  company: string | null;
  identityType: IdentityType | null;
  identity: string | null;
  nationality: string | null;
  phone: string | null;
  country: string | null;
  city: string | null;
  address: string | null;
  /** `YYYY-MM-DD`. */
  birthDate: string | null;
  type: CustomerType;
  taxNumber: string | null;
  nationalAddress: {
    neighborhood: string | null;
    street: string | null;
    buildingNum: string | null;
    postalCode: string | null;
    subNumber: string | null;
  };
};

const identityTypeOf = (v: unknown): IdentityType | null =>
  v === "identity" || v === "residence" ? v : null;

/** A readable number (`5`, `"BN000010"`) as text, or null. */
const numberText = (v: unknown): string | null =>
  typeof v === "number" && Number.isFinite(v) ? String(v) : str(v);

/** A `business_tenants` row -> record, or null without an id. */
export function toCustomerRecord(raw: unknown): CustomerRecord | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    accountId: str(raw.user_ordinary_id),
    number: numberText(raw.unique_id),
    name: str(raw.username),
    company: str(raw.company_name),
    identityType: identityTypeOf(raw.identity_type),
    identity: str(raw.identity_residence),
    nationality: str(raw.nationality),
    phone: str(raw.phone),
    country: str(raw.country),
    city: str(raw.city),
    address: str(raw.full_address),
    birthDate: toDay(str(raw.date_of_birth)?.slice(0, 10) ?? ""),
    type: raw.type === "company" ? "company" : "individual",
    taxNumber: str(raw.tax_number),
    nationalAddress: {
      neighborhood: str(raw.national_address_neighborhood),
      street: str(raw.national_address_street),
      buildingNum: str(raw.national_address_building_num),
      postalCode: str(raw.national_address_postal_code),
      subNumber: str(raw.national_address_sub_number),
    },
  };
}

export type CustomersPage = {
  rows: CustomerRecord[];
  total: number;
  page: number;
  lastPage: number;
};
export type CustomersResult = ({ state: "ok" } & CustomersPage) | { state: "error" };

/** A Laravel page body -> records and counts, or null when it is not one. */
export function customersPageOf(body: unknown): CustomersPage | null {
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const rows = body.data.map(toCustomerRecord).filter((row): row is CustomerRecord => row !== null);
  const int = (v: unknown, fallback: number) => {
    const n = num(v);
    return n !== null && n > 0 ? Math.trunc(n) : fallback;
  };
  return {
    rows,
    total: num(body.total) ?? rows.length,
    page: int(body.current_page, 1),
    lastPage: int(body.last_page, 1),
  };
}

/** One reservation of the customer with this owner (the details page table). */
export type CustomerBooking = {
  id: string;
  number: string | null;
  amount: number | null;
  property: string | null;
  units: string[];
  /** Backend timestamp of the booking. */
  createdAt: string | null;
};

export type CustomerDetail = {
  record: CustomerRecord;
  email: string | null;
  totalAmount: number;
  bookingsCount: number;
  lastBooking: string | null;
  bookings: CustomerBooking[];
};

/** A title that may be translated (`{ ar, en }`) or plain. */
function titleOf(value: unknown, locale: string): string | null {
  if (isRow(value)) return str(value[locale]) ?? str(value.ar) ?? str(value.en);
  return str(value);
}

function toBooking(raw: unknown, locale: string): CustomerBooking | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const property = obj(raw.property);
  const units = Array.isArray(raw.units)
    ? raw.units.flatMap((unit) => {
        const title = isRow(unit) ? titleOf(unit.title, locale) : null;
        return title ? [title] : [];
      })
    : [];
  return {
    id,
    number: numberText(raw.unique_id),
    amount: num(raw.total_price),
    property: titleOf(property.title, locale) ?? titleOf(property.name, locale),
    units,
    createdAt: str(raw.created_at),
  };
}

/**
 * `show/:user_ordinary_id` -> the details page. The backend answers `data: null` when the
 * account is not one of the owner's customers; older backends have no `business_customer` and
 * the account's own data is shown instead.
 */
export function toCustomerDetail(data: unknown, locale: string): CustomerDetail | null {
  if (!isRow(data)) return null;
  const account = obj(data.customer);
  const record =
    toCustomerRecord(data.business_customer) ??
    toCustomerRecord({ ...account, user_ordinary_id: account.id });
  if (!record) return null;
  const bookings = Array.isArray(data.reservations)
    ? data.reservations
        .map((row) => toBooking(row, locale))
        .filter((row): row is CustomerBooking => row !== null)
    : [];
  return {
    record,
    email: str(account.email),
    totalAmount: num(data.The_total_amount) ?? 0,
    bookingsCount: num(data.num_reservations) ?? bookings.length,
    lastBooking: str(data.last_reservation),
    bookings,
  };
}

/** Bookings per page of the details table (paged in memory: the backend returns them all). */
export const CUSTOMER_BOOKINGS_PER_PAGE = 10;

export function bookingsPage(bookings: CustomerBooking[], page: number) {
  const lastPage = Math.max(1, Math.ceil(bookings.length / CUSTOMER_BOOKINGS_PER_PAGE));
  const current = Math.min(Math.max(1, page), lastPage);
  const start = (current - 1) * CUSTOMER_BOOKINGS_PER_PAGE;
  return {
    rows: bookings.slice(start, start + CUSTOMER_BOOKINGS_PER_PAGE),
    page: current,
    lastPage,
  };
}

/* ---------- The add / edit dialog (designs 00 and 01) ---------- */

/** Form field names (also the input ids, prefixed with `customer-`). */
export const CUSTOMER_FIELDS = [
  "username",
  "phone",
  "identity",
  "identityType",
  "nationality",
  "birthDate",
  "country",
  "address",
  "city",
  "hasTax",
  "company",
  "taxNumber",
  "neighborhood",
  "street",
  "buildingNum",
  "postalCode",
  "subNumber",
] as const;
export type CustomerField = (typeof CUSTOMER_FIELDS)[number];
export type CustomerValues = Partial<Record<CustomerField, string>>;

/** Backend field -> form field, for the backend's validation errors. */
export const CUSTOMER_BACKEND_FIELDS: Record<string, CustomerField> = {
  username: "username",
  phone: "phone",
  identity_residence: "identity",
  identity_type: "identityType",
  nationality: "nationality",
  date_of_birth: "birthDate",
  country: "country",
  full_address: "address",
  city: "city",
  company_name: "company",
  tax_number: "taxNumber",
  national_address_neighborhood: "neighborhood",
  national_address_street: "street",
  national_address_building_num: "buildingNum",
  national_address_postal_code: "postalCode",
  national_address_sub_number: "subNumber",
};

/** Fields the backend requires to add a customer (`AddCustomerRequest`). */
export const CUSTOMER_REQUIRED: readonly CustomerField[] = [
  "username",
  "phone",
  "identity",
  "identityType",
  "nationality",
  "country",
  "city",
];

export const CUSTOMER_FIELD_CODES = ["required", "too_long", "phone", "date"] as const;
export type CustomerFieldCode = (typeof CUSTOMER_FIELD_CODES)[number];
export type CustomerFieldError = { code: CustomerFieldCode } | { text: string };

export type CustomerFormState = {
  error?: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
  message?: string;
  fieldErrors?: Partial<Record<CustomerField, CustomerFieldError>>;
  values?: CustomerValues;
  seq?: number;
};

const TEXT_MAX = 255;
/** `phone` is `MaxLength(20)` on the backend. */
const PHONE_MAX = 20;

const SAUDI_MOBILE = /^(?:05|5|9665)(\d{8})$/;

/**
 * The phone as stored for tenant accounts: a Saudi mobile (`05…`, `5…`, `9665…`) becomes
 * `9665` + 8 digits (what the backend's own business routes store); other digits stay as they
 * are. Spaces, dashes and a leading `+` or `00` are dropped. Null when it is not digits.
 */
export function normalizeCustomerPhone(value: string): string | null {
  const digits = value.replace(/[\s-]/g, "").replace(/^(\+|00)/, "");
  if (!/^\d{5,20}$/.test(digits)) return null;
  const saudi = SAUDI_MOBILE.exec(digits);
  return saudi ? `9665${saudi[1]}` : digits;
}

/** The local part shown next to the `+966` prefix (`9665…` -> `5…`). */
export const localPhone = (phone: string | null) =>
  phone && /^9665\d{8}$/.test(phone) ? phone.slice(3) : (phone ?? "");

const get = (v: CustomerValues, key: CustomerField) => (v[key] ?? "").trim();

export type CheckedCustomer =
  | { ok: true; body: Record<string, string | null> }
  | { ok: false; fieldErrors: Partial<Record<CustomerField, { code: CustomerFieldCode }>> };

/**
 * The same checks as the backend DTO and the body sent. Adding needs every field of
 * CUSTOMER_REQUIRED; editing sends every field (an emptied optional field is cleared, a
 * required one cannot be emptied). "Has a tax number" makes the customer a company
 * (`type: company`) with its company name and tax number; off, they are cleared.
 */
export function checkCustomer(values: CustomerValues, editing: boolean): CheckedCustomer {
  const errors: Partial<Record<CustomerField, { code: CustomerFieldCode }>> = {};
  const hasTax = get(values, "hasTax") === "1";
  for (const field of CUSTOMER_FIELDS) {
    if (field === "hasTax" || field === "identityType" || field === "birthDate") continue;
    const value = get(values, field);
    if (value.length > (field === "phone" ? PHONE_MAX + 4 : TEXT_MAX)) {
      errors[field] = { code: "too_long" };
    }
  }
  for (const field of CUSTOMER_REQUIRED) {
    if (!get(values, field)) errors[field] = { code: "required" };
  }
  const phone = get(values, "phone");
  const normalized = phone ? normalizeCustomerPhone(phone) : null;
  if (phone && !normalized) errors.phone = { code: "phone" };
  const identityType = get(values, "identityType");
  if (identityType && identityType !== "identity" && identityType !== "residence") {
    errors.identityType = { code: "required" };
  }
  const birthDate = get(values, "birthDate");
  if (birthDate && !toDay(birthDate)) errors.birthDate = { code: "date" };
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };

  const optional = (field: CustomerField) => get(values, field) || (editing ? null : undefined);
  const body: Record<string, string | null | undefined> = {
    username: get(values, "username"),
    phone: normalized,
    identity_residence: get(values, "identity"),
    identity_type: identityType,
    nationality: get(values, "nationality"),
    country: get(values, "country"),
    city: get(values, "city"),
    type: hasTax ? "company" : "individual",
    full_address: optional("address"),
    // The backend takes a date of birth but cannot clear one.
    date_of_birth: birthDate || undefined,
    // The backend's update takes a text company name, not null: an empty one clears it.
    company_name:
      get(values, "company") && hasTax ? get(values, "company") : editing ? "" : undefined,
    tax_number: hasTax ? optional("taxNumber") : editing ? null : undefined,
    national_address_neighborhood: optional("neighborhood"),
    national_address_street: optional("street"),
    national_address_building_num: optional("buildingNum"),
    national_address_postal_code: optional("postalCode"),
    national_address_sub_number: optional("subNumber"),
  };
  const clean = Object.fromEntries(
    Object.entries(body).filter(
      (entry): entry is [string, string | null] => entry[1] !== undefined,
    ),
  );
  return { ok: true, body: clean };
}

/** The dialog's values for a record (empty to add). */
export function customerValues(record: CustomerRecord | null): CustomerValues {
  if (!record) return { identityType: "identity", hasTax: "0" };
  return {
    username: record.name ?? "",
    phone: localPhone(record.phone),
    identity: record.identity ?? "",
    identityType: record.identityType ?? "identity",
    nationality: record.nationality ?? "",
    birthDate: record.birthDate ?? "",
    country: record.country ?? "",
    address: record.address ?? "",
    city: record.city ?? "",
    hasTax: record.type === "company" || record.taxNumber ? "1" : "0",
    company: record.company ?? "",
    taxNumber: record.taxNumber ?? "",
    neighborhood: record.nationalAddress.neighborhood ?? "",
    street: record.nationalAddress.street ?? "",
    buildingNum: record.nationalAddress.buildingNum ?? "",
    postalCode: record.nationalAddress.postalCode ?? "",
    subNumber: record.nationalAddress.subNumber ?? "",
  };
}

/** What the "تحقق" (check) button found for a phone. */
export type PhoneCheck =
  | { state: "listed"; accountId: string | null }
  | { state: "account"; values: CustomerValues }
  | { state: "new" }
  | { state: "invalid" }
  | { state: "error" };

/**
 * A WithU tenant account (`search?phone=`) -> the dialog fields it can fill (the phone stays as
 * typed). Empty fields are left out so they do not wipe what the owner typed.
 */
export function valuesOfAccount(raw: unknown): CustomerValues {
  const record = toCustomerRecord(raw);
  if (!record) return {};
  const values = customerValues(record);
  delete values.phone;
  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => value && !(key === "hasTax" && value === "0")),
  );
}

const dateTimeFormats = new Map<string, Intl.DateTimeFormat>();

/**
 * A backend timestamp in app time (Asia/Riyadh) with Latin digits, like the design
 * ("26 أبريل 2026، 1:22 م" / "Apr 26, 2026, 1:22 PM"); "-" when it cannot be read.
 */
export function formatDateTime(value: string | null, locale: string): string {
  const date = value ? new Date(value.replace(/(\.\d{3})\d+Z$/, "$1Z")) : null;
  if (!date || Number.isNaN(date.getTime())) return "-";
  const tag = locale === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-US";
  let format = dateTimeFormats.get(tag);
  if (!format) {
    format = new Intl.DateTimeFormat(tag, {
      timeZone: "Asia/Riyadh",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    dateTimeFormats.set(tag, format);
  }
  return format.format(date);
}
