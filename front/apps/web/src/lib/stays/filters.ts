/**
 * State of the stays page (view, page, sort and the filter panel) and its URL form.
 * Everything lives in the query string so a link reproduces the same results; default values are
 * left out. The search bar's own params (city, dates, guests) are read by src/lib/search.
 */

export const views = ["grid", "map"] as const;
export type View = (typeof views)[number];

export const sorts = ["newest", "priceAsc", "priceDesc", "rating"] as const;
export type Sort = (typeof sorts)[number];

export const furnishings = ["furnished", "unfurnished"] as const;
export type Furnishing = (typeof furnishings)[number];

/** Booking options of the panel; all on (the default) means no filter. */
export const bookingKinds = ["instant", "request", "hourly"] as const;
export type BookingKind = (typeof bookingKinds)[number];

/** "Basic information" counters, in the panel's order. 0 = any. */
export const roomKinds = [
  "balconies",
  "kitchens",
  "livingRooms",
  "bathrooms",
  "bedrooms",
  "guestRooms",
  "floors",
  "parking",
] as const;
export type RoomKind = (typeof roomKinds)[number];
export const ROOM_MAX = 10;

/** Checkbox groups of the panel; values are backend facility ids. */
export const facilityGroups = ["amenities", "features", "safety"] as const;
export type FacilityGroup = (typeof facilityGroups)[number];

export type StayFilters = {
  view: View;
  page: number;
  sort: Sort;
  furnishing: Furnishing | null;
  /** Property type id (backend category, `category_id`); null = any type. */
  type: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  /** Minimum count per room kind; 0 = any. */
  rooms: Record<RoomKind, number>;
  facilities: Record<FacilityGroup, string[]>;
  booking: BookingKind[];
};

export const PRICE_MAX = 5000;

const noRooms = Object.fromEntries(roomKinds.map((k) => [k, 0])) as Record<RoomKind, number>;

export const defaultFilters: StayFilters = {
  view: "grid",
  page: 1,
  sort: "newest",
  furnishing: null,
  type: null,
  minPrice: null,
  maxPrice: null,
  rooms: noRooms,
  facilities: { amenities: [], features: [], safety: [] },
  booking: [...bookingKinds],
};

/** Every key this module writes; the search params of src/lib/search are left alone. */
export const filterKeys = [
  "view",
  "page",
  "sort",
  "furnishing",
  "type",
  "minPrice",
  "maxPrice",
  ...roomKinds,
  ...facilityGroups,
  "booking",
] as const;

type Read = (key: string) => string | null | undefined;

const oneOf = <T extends string>(list: readonly T[], raw: string | null | undefined): T | null =>
  list.includes(raw as T) ? (raw as T) : null;

function int(raw: string | null | undefined, min: number, max: number): number | null {
  if (raw == null || !/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n < min ? null : Math.min(n, max);
}

/** Comma list of ids: trimmed, de-duplicated, safe characters only, at most 50. */
function ids(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const out = raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[\w-]{1,64}$/.test(s));
  return [...new Set(out)].slice(0, 50);
}

/** URL -> state. Unknown or invalid values fall back to the defaults. */
export function parseFilters(read: Read): StayFilters {
  const minPrice = int(read("minPrice"), 0, PRICE_MAX);
  let maxPrice = int(read("maxPrice"), 0, PRICE_MAX);
  if (minPrice != null && maxPrice != null && maxPrice < minPrice) maxPrice = null;
  const booking = ids(read("booking")).filter((b): b is BookingKind =>
    bookingKinds.includes(b as BookingKind),
  );
  return {
    view: oneOf(views, read("view")) ?? defaultFilters.view,
    page: int(read("page"), 1, 10_000) ?? 1,
    sort: oneOf(sorts, read("sort")) ?? defaultFilters.sort,
    furnishing: oneOf(furnishings, read("furnishing")),
    type: ids(read("type"))[0] ?? null,
    minPrice: minPrice || null,
    maxPrice,
    rooms: Object.fromEntries(roomKinds.map((k) => [k, int(read(k), 0, ROOM_MAX) ?? 0])) as Record<
      RoomKind,
      number
    >,
    facilities: {
      amenities: ids(read("amenities")),
      features: ids(read("features")),
      safety: ids(read("safety")),
    },
    // An empty or invalid list means "all", never "none" (that would hide every stay).
    booking: booking.length ? bookingKinds.filter((b) => booking.includes(b)) : [...bookingKinds],
  };
}

/** Reads from a Next.js `searchParams` object (first value of repeated keys). */
export function readerOf(params: Record<string, string | string[] | undefined>): Read {
  return (key) => {
    const v = params[key];
    return Array.isArray(v) ? v[0] : v;
  };
}

/** State -> URL. Writes only non-default values into `base` (a copy), keeping other params. */
export function filtersToParams(
  filters: StayFilters,
  base: URLSearchParams = new URLSearchParams(),
): URLSearchParams {
  const params = new URLSearchParams(base);
  for (const key of filterKeys) params.delete(key);
  const set = (key: string, value: string | number | null) => {
    if (value !== null && value !== "") params.set(key, String(value));
  };
  if (filters.view !== "grid") set("view", filters.view);
  if (filters.page > 1) set("page", filters.page);
  if (filters.sort !== "newest") set("sort", filters.sort);
  set("furnishing", filters.furnishing);
  set("type", filters.type);
  if (filters.minPrice) set("minPrice", filters.minPrice);
  set("maxPrice", filters.maxPrice);
  for (const k of roomKinds) if (filters.rooms[k] > 0) set(k, filters.rooms[k]);
  for (const g of facilityGroups) set(g, filters.facilities[g].join(","));
  if (filters.booking.length && filters.booking.length < bookingKinds.length) {
    set("booking", filters.booking.join(","));
  }
  return params;
}

/** Number of panel filters in use (badge on the filters button). View, page and sort excluded. */
export function activeFilterCount(f: StayFilters): number {
  return (
    (f.furnishing ? 1 : 0) +
    (f.type ? 1 : 0) +
    (f.minPrice || f.maxPrice != null ? 1 : 0) +
    roomKinds.filter((k) => f.rooms[k] > 0).length +
    facilityGroups.reduce((n, g) => n + f.facilities[g].length, 0) +
    (f.booking.length < bookingKinds.length ? 1 : 0)
  );
}

/** Same filters with the panel part reset (view and sort kept, back to page 1). */
export function clearPanel(f: StayFilters): StayFilters {
  return { ...defaultFilters, view: f.view, sort: f.sort };
}
