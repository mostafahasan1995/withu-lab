import { routes } from "@/components/shell/nav";
import { riyadhDayOf } from "@/lib/bookings/format";
import { mediaSrc } from "@/lib/media";

/**
 * Units waiting for the admin's approval (QA B12: since units go live only after approval, this
 * page lets them go live). Pure: used by the page, its server actions and the tests.
 * Backend (withunew-back src/catalog/units/admin-units.controller.ts, admin token):
 * - GET /admin/unit/notAccepted?page=&per_page=   units with status `wait`, newest first
 * - GET /admin/unit/show/:id                     one unit with its photos
 * - PUT /admin/unit/acceptUnit/:id               { status: accepted | refused, message }
 *   accepted -> the unit is active (public); refused -> status `refuse`; the owner is notified.
 * The backend has no admin list of every unit by status, so the page lists the waiting ones.
 */

export const PER_PAGE = 10;
const MAX_PAGE = 100_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The longest refusal reason sent to the owner. */
export const REASON_MAX = 1000;

export const isUuid = (value: string) => UUID.test(value);

type Row = Record<string, unknown>;
export const isRow = (v: unknown): v is Row =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null;
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const nameOf = (v: unknown): string | null => (isRow(v) ? str(v.name) : str(v));

export type PendingUnit = {
  id: string;
  /** System number (`unique_id`). */
  code: string | null;
  title: string;
  property: string | null;
  owner: string | null;
  city: string | null;
  /** The day the owner added it, in Riyadh (`YYYY-MM-DD`); only the list has it. */
  createdAt: string | null;
  /** Same-origin URL of the cover, or null. */
  cover: string | null;
};

export type UnitDetails = PendingUnit & {
  ownerPhone: string | null;
  address: string | null;
  category: string | null;
  unitType: string | null;
  price: { amount: number; per: "day" | "hour" } | null;
  guests: number | null;
  deposit: number | null;
  checkIn: string | null;
  checkOut: string | null;
  reservationType: "auto" | "request" | null;
  description: string | null;
  photos: string[];
};

export type PendingList = {
  rows: PendingUnit[];
  total: number;
  page: number;
  lastPage: number;
};

export type ListResult = { state: "ok"; list: PendingList } | { state: "error" };
export type DetailsResult =
  { state: "ok"; unit: UnitDetails } | { state: "not_found" } | { state: "error" };

/** `property.user` of the backend: a business user (`name`, else first + last name). */
function ownerOf(user: unknown): { name: string | null; phone: string | null } {
  if (!isRow(user)) return { name: null, phone: null };
  const full = [str(user.first_name), str(user.last_name)].filter(Boolean).join(" ");
  return {
    name: str(user.name) ?? str(user.username) ?? (full || null),
    phone: str(user.phone),
  };
}

/** One row of `notAccepted` (or the unit of `show`) -> the table row; null without an id. */
export function toPendingUnit(row: unknown): PendingUnit | null {
  if (!isRow(row)) return null;
  const id = str(row.id);
  if (!id || !isUuid(id)) return null;
  const property = isRow(row.property) ? row.property : null;
  const location = property && isRow(property.location) ? property.location : null;
  return {
    id,
    code: str(row.unique_id),
    title: str(row.title) ?? str(row.name) ?? "-",
    property: property ? str(property.name) : null,
    owner: ownerOf(property?.user).name,
    city: location ? (str(location.city) ?? nameOf(location.city_name)) : null,
    createdAt: riyadhDayOf(str(row.created_at)),
    cover: mediaSrc(row["main-image"]),
  };
}

const photoOf = (image: unknown): string | null =>
  mediaSrc(isRow(image) ? (image.image ?? image.path ?? image.url) : image);

/** `show/:id` -> the details of the dialog; null when the answer is not a unit. */
export function toUnitDetails(row: unknown): UnitDetails | null {
  const base = toPendingUnit(row);
  if (!base || !isRow(row)) return null;
  const property = isRow(row.property) ? row.property : null;
  const location = property && isRow(property.location) ? property.location : null;
  const price = isRow(row.price) ? row.price : null;
  const amount = price ? num(price.price) : null;
  const per = price?.type === "hour" ? "hour" : "day";
  const images = Array.isArray(row.images) ? row.images : [];
  const photos = [
    ...new Set([base.cover, ...images.map(photoOf)].filter((src): src is string => src !== null)),
  ];
  const address = location
    ? [str(location.neighborhood), str(location.street), str(location.building)]
        .filter(Boolean)
        .join("، ") || null
    : null;
  const reservation = str(row.reservation_type);
  return {
    ...base,
    ownerPhone: ownerOf(property?.user).phone,
    address,
    category: nameOf(row.category),
    unitType: nameOf(row.unit_type),
    price: amount !== null ? { amount, per } : null,
    guests: num(row.num_person_guest),
    deposit: num(row.deposit),
    checkIn: str(row.access_time)?.slice(0, 5) ?? null,
    checkOut: str(row.leaving_time)?.slice(0, 5) ?? null,
    reservationType: reservation === "auto" || reservation === "request" ? reservation : null,
    description: str(row.description),
    photos,
  };
}

/** A Laravel page (`{ data, total, current_page, last_page }`) or a plain list -> the list. */
export function toPendingList(data: unknown, page: number): PendingList | null {
  const rows = Array.isArray(data)
    ? data
    : isRow(data) && Array.isArray(data.data)
      ? data.data
      : null;
  if (!rows) return null;
  const units = rows.map(toPendingUnit).filter((u): u is PendingUnit => u !== null);
  const meta = isRow(data) ? data : {};
  const lastPage = Math.max(1, num(meta.last_page) ?? 1);
  return {
    rows: units,
    total: num(meta.total) ?? units.length,
    page: Math.min(Math.max(1, num(meta.current_page) ?? page), lastPage),
    lastPage,
  };
}

export type SearchParams = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export type PropertiesNotice = "accepted" | "refused";
export const isNotice = (v: string): v is PropertiesNotice => v === "accepted" || v === "refused";

/** URL search params -> the page, the open unit (`?unit=`) and the notice of the last decision. */
export function parseQuery(params: SearchParams): {
  page: number;
  unit: string | null;
  notice: PropertiesNotice | null;
} {
  const page = Number.parseInt(first(params.page), 10);
  const unit = first(params.unit).trim();
  const notice = first(params.notice);
  return {
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
    unit: isUuid(unit) ? unit : null,
    notice: isNotice(notice) ? notice : null,
  };
}

/** The page's URL with its search params (page 1 and empty values are left out). */
export function propertiesHref(
  extra: { page?: number; unit?: string; notice?: PropertiesNotice } = {},
): string {
  const params = new URLSearchParams();
  if (extra.page && extra.page > 1) params.set("page", String(extra.page));
  if (extra.unit) params.set("unit", extra.unit);
  if (extra.notice) params.set("notice", extra.notice);
  const query = params.toString();
  return query ? `${routes.properties}?${query}` : routes.properties;
}

/** Body of `acceptUnit`: the decision and the note to the owner (the backend needs `message`). */
export function decisionBody(
  decision: "accepted" | "refused",
  reason: string,
): { status: "accepted" | "refused"; message: string } {
  return {
    status: decision,
    message: decision === "refused" ? reason.trim().slice(0, REASON_MAX) : "",
  };
}
