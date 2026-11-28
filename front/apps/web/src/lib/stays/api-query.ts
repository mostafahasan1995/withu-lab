import type { StayFilterOptions, StayListing } from "@/lib/catalog/types";
import { bookingGuests, defaultGuests } from "@/lib/search/guests";
import type { SearchState } from "@/lib/search/query";
import {
  bookingKinds,
  facilityGroups,
  PRICE_MAX,
  roomKinds,
  type RoomKind,
  type StayFilters,
} from "./filters";

/** Results per page: 3 rows of 4 cards in the grid; the map shows more pins at once. */
export const PAGE_SIZE = { grid: 12, map: 50 } as const;

/**
 * Query string of GET /displayActiveUnits for the page's filters (backend: withunew-back,
 * src/catalog/search/unit-search.service.ts). Notes on the backend's rules:
 * - arrays are `key[]=a&key[]=b`; "", "0" and "false" count as "not set";
 * - `min_price` / `max_price` only apply together, so a missing end is filled in;
 * - `feature_ids[]` matches units with ANY of the ids;
 * - room counts go as parallel `main_info_id[]` / `main_info_count[]` (count >= n);
 * - `reservation_type` is `auto` (instant) or `request`; `type` is the price type `day` / `hour`;
 * - there is no sort param except `asc` (oldest first); the default is newest first.
 * What the backend cannot filter is listed by `clientOnlyFilters` and applied by `applyClientFilters`.
 */
export function apiQueryOf(
  filters: StayFilters,
  search: SearchState,
  options: Pick<StayFilterOptions, "mainInfo">,
): URLSearchParams {
  const q = new URLSearchParams();
  q.set("page", String(filters.page));
  q.set("per_page", String(PAGE_SIZE[filters.view]));

  const city = search.city.trim();
  if (city) q.set("city", city);
  if (search.dates.start && search.dates.end) {
    q.set("startDate", search.dates.start);
    q.set("endDate", search.dates.end);
  }

  if (filters.type) q.set("category_id", filters.type);

  if (filters.minPrice || filters.maxPrice != null) {
    // "0" would read as "not set" on the backend, so the open lower end is the smallest price.
    q.set("min_price", String(filters.minPrice || 0.01));
    q.set("max_price", String(filters.maxPrice ?? PRICE_MAX * 1000));
  }

  for (const kind of roomKinds) {
    const id = options.mainInfo[kind];
    if (id && filters.rooms[kind] > 0) {
      q.append("main_info_id[]", id);
      q.append("main_info_count[]", String(filters.rooms[kind]));
    }
  }

  for (const group of facilityGroups) {
    for (const id of filters.facilities[group]) q.append("feature_ids[]", id);
  }

  const on = new Set(filters.booking);
  if (on.size < bookingKinds.length) {
    const daily = on.has("instant") || on.has("request");
    if (!on.has("hourly")) q.set("type", "day");
    else if (!daily) q.set("type", "hour");
    if (on.has("instant") !== on.has("request")) {
      q.set("reservation_type", on.has("instant") ? "auto" : "request");
    }
  }
  return q;
}

/** Filters the backend has no param for; applied to the returned page by `applyClientFilters`. */
export function clientOnlyFilters(
  filters: StayFilters,
  options: Pick<StayFilterOptions, "mainInfo">,
): string[] {
  const out: string[] = [];
  if (filters.furnishing) out.push("furnishing");
  for (const kind of roomKinds) {
    if (filters.rooms[kind] > 0 && !options.mainInfo[kind]) out.push(kind);
  }
  if (filters.sort !== "newest") out.push("sort");
  return out;
}

/** Extra facts of a mock stay, so the mock can be filtered like the backend would. */
export type MockStayFacts = {
  typeId: string;
  rooms: Record<RoomKind, number>;
  facilityIds: string[];
  booking: { reservation: "auto" | "request"; priceType: "day" | "hour" };
  maxGuests: number;
  city: string;
};

const byPrice = (a: StayListing, b: StayListing) => a.pricePerNight - b.pricePerNight;

/** Sorts that the backend cannot do (price, rating). Stable; "newest" keeps the given order. */
export function sortStays<T extends StayListing>(stays: T[], sort: StayFilters["sort"]): T[] {
  const list = [...stays];
  if (sort === "priceAsc") list.sort(byPrice);
  if (sort === "priceDesc") list.sort((a, b) => byPrice(b, a));
  if (sort === "rating") list.sort((a, b) => b.rating - a.rating);
  return list;
}

/**
 * The backend's filters, re-done over the mock (used while staging has no units), plus the
 * client-only ones. `facts` is looked up per stay id.
 */
export function filterMockStays<T extends StayListing>(
  stays: T[],
  facts: (stay: T) => MockStayFacts,
  filters: StayFilters,
  search: SearchState,
): T[] {
  const city = search.city.trim().toLocaleLowerCase();
  const guests = bookingGuests(search.guests);
  const wantedFacilities = facilityGroups.flatMap((g) => filters.facilities[g]);
  const on = new Set(filters.booking);
  const filtered = stays.filter((stay) => {
    const f = facts(stay);
    if (city && f.city.toLocaleLowerCase() !== city) return false;
    if (filters.type && f.typeId !== filters.type) return false;
    if (filters.furnishing && stay.furnishing !== filters.furnishing) return false;
    if (filters.minPrice && stay.pricePerNight < filters.minPrice) return false;
    if (filters.maxPrice != null && stay.pricePerNight > filters.maxPrice) return false;
    if (roomKinds.some((k) => f.rooms[k] < filters.rooms[k])) return false;
    if (wantedFacilities.length && !wantedFacilities.some((id) => f.facilityIds.includes(id))) {
      return false;
    }
    const kind =
      f.booking.priceType === "hour"
        ? "hourly"
        : f.booking.reservation === "auto"
          ? "instant"
          : "request";
    if (!on.has(kind)) return false;
    // The guests changed from the default: the stay must take at least that many people.
    if (guests !== bookingGuests(defaultGuests) && f.maxGuests < guests) return false;
    return true;
  });
  return sortStays(filtered, filters.sort);
}

/** Client-only filters over a page of real units (furnishing is unknown there, so kept). */
export function applyClientFilters<T extends StayListing>(stays: T[], filters: StayFilters): T[] {
  const kept = filters.furnishing
    ? stays.filter((s) => s.furnishing === null || s.furnishing === filters.furnishing)
    : stays;
  return sortStays(kept, filters.sort);
}
