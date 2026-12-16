import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { api } from "@/lib/auth";
import {
  citiesOf,
  getRealSearchCities,
  getSearchCities,
  isRow,
  num,
  type Row,
  rowsOf,
  signal,
  str,
  toStay,
  translatedConfig,
} from "@/lib/catalog/home-data";
import type {
  FilterOption,
  SearchCity,
  StayFilterOptions,
  StayListing,
  StaysPage,
} from "@/lib/catalog/types";
import { mediaSrc } from "@/lib/media";
import type { SearchState } from "@/lib/search/query";
import { apiQueryOf, applyClientFilters, filterMockStays, PAGE_SIZE } from "@/lib/stays/api-query";
import type { FacilityGroup, RoomKind, StayFilters } from "@/lib/stays/filters";
import { mockStayFilterOptions, mockStayListings } from "@/mocks/stays";

/**
 * Data of the stays page. Real backend data (GET /displayActiveUnits) when it has active units.
 * Only when the backend answers that it has none, the mock in src/mocks/stays.ts is shown instead,
 * filtered here the way the backend would. When the backend fails, the page shows an error state
 * (never the mock). The source is decided once per request, so the filter choices and the results
 * always come from the same side.
 */

type Source = StaysPage["source"];

/** `count` of a GET /displayActiveUnits?get_count=1 answer; null when the body is not one. */
export function unitCountOf(body: unknown): number | null {
  return isRow(body) && isRow(body.data) ? num(body.data.count) : null;
}

/**
 * GET /displayActiveUnits?get_count=1: "api" with at least one active unit, "mock" with none,
 * "error" when the call fails (network, timeout, non-2xx or an unexpected body).
 */
const catalogSource = cache(async (locale: Locale): Promise<Source> => {
  try {
    const { data, response } = await api(locale).GET("/api/v1/displayActiveUnits", {
      params: { query: {} as never },
      querySerializer: () => "get_count=1",
      signal: signal(),
    });
    const count = response.ok ? unitCountOf(data) : null;
    if (count === null) return "error";
    return count > 0 ? "api" : "mock";
  } catch {
    return "error";
  }
});

/** translatedConfig `features[].type` -> panel group. */
const featureGroup: Record<string, FacilityGroup> = {
  feature: "amenities",
  exceptional_feature: "features",
  safety_element: "safety",
};

/** translatedConfig `main_info[].name` (English) -> room counter. */
const mainInfoNames: Array<[RoomKind, RegExp]> = [
  ["bedrooms", /bed\s*rooms?/i],
  ["bathrooms", /bath\s*rooms?/i],
  ["kitchens", /kitchens?/i],
  ["livingRooms", /living/i],
  ["balconies", /balcon/i],
  ["guestRooms", /guest/i],
  ["floors", /floors?/i],
  ["parking", /parking/i],
];

const optionsOf = (rows: Row[]): FilterOption[] =>
  rows.flatMap((row) => {
    const id = str(row.id);
    const label = str(row.name);
    return id && label ? [{ id, label }] : [];
  });

/** Property types (translatedConfig `categories`) with their icon (`image`, a storage path). */
export const categoryOptionsOf = (rows: Row[]): FilterOption[] =>
  rows.flatMap((row) => {
    const id = str(row.id);
    const label = str(row.name);
    return id && label ? [{ id, label, icon: mediaSrc(row.image) }] : [];
  });

const listOf = (config: Row | null, key: string): Row[] =>
  Array.isArray(config?.[key]) ? (config[key] as unknown[]).filter(isRow) : [];

const noFilterOptions: StayFilterOptions = {
  types: [],
  amenities: [],
  features: [],
  safety: [],
  mainInfo: {},
};

/** Choices of the filter panel: translatedConfig categories, features and main_info. */
export const getStayFilterOptions = cache(async (locale: Locale): Promise<StayFilterOptions> => {
  const source = await catalogSource(locale);
  if (source === "mock") return mockStayFilterOptions(locale);
  if (source === "error") return noFilterOptions;
  const config = await translatedConfig(locale);
  const features = listOf(config, "features");
  const group = (g: FacilityGroup) =>
    optionsOf(features.filter((f) => featureGroup[String(f.type)] === g));
  const mainInfo: StayFilterOptions["mainInfo"] = {};
  for (const row of listOf(config, "main_info")) {
    const id = str(row.id);
    const name = str(row.name) ?? "";
    const kind = mainInfoNames.find(([, re]) => re.test(name))?.[0];
    if (id && kind && !mainInfo[kind]) mainInfo[kind] = id;
  }
  return {
    types: categoryOptionsOf(listOf(config, "categories")),
    amenities: group("amenities"),
    features: group("features"),
    safety: group("safety"),
    mainInfo,
  };
});

/** A unit of GET /displayActiveUnits as a stay of the grid, the map and its list. */
export function toListing(row: Row, locale: Locale): StayListing | null {
  const stay = toStay(row, locale);
  if (!stay) return null;
  const property = isRow(row.property) ? row.property : {};
  const location = isRow(property.location) ? property.location : {};
  const placeText = isRow(location.translated_data) ? location.translated_data : {};
  const category = isRow(row.category) ? row.category : {};
  // Coordinates are text columns on the backend.
  const lat = num(location.lat);
  const lng = num(location.lng);
  const valid = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return {
    ...stay,
    city: str(placeText.city) ?? str(location.city) ?? "",
    district: str(placeText.neighborhood) ?? str(location.neighborhood) ?? "",
    typeLabel: str(category.name) ?? "",
    latitude: valid ? lat : null,
    longitude: valid ? lng : null,
  };
}

/** The search bar's destinations: the backend's cities; the mock ones only next to mock stays. */
export async function getStayCities(locale: Locale): Promise<SearchCity[]> {
  return (await catalogSource(locale)) === "mock"
    ? getSearchCities(locale)
    : getRealSearchCities(locale);
}

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/**
 * The backend filters `city` against the city written on the property (as typed, usually Arabic),
 * while the picker shows the city names translated into the page's language. A picked city is
 * sent under its stored name (same id in `stored`); anything else is sent as typed.
 */
export function storedCityName(city: string, shown: SearchCity[], stored: SearchCity[]): string {
  const name = city.trim();
  const picked = name ? shown.find((c) => sameName(c.name, name)) : undefined;
  return (picked && stored.find((c) => c.id === picked.id)?.name) || name;
}

/** Cities as stored (not translated): GET /public/cities, all rows. */
async function storedCities(locale: Locale): Promise<SearchCity[]> {
  try {
    const { data, response } = await api(locale).GET("/api/v1/public/cities", {
      params: { query: {} as never },
      querySerializer: () => "per_page=0",
      signal: signal(),
    });
    return response.ok ? citiesOf(rowsOf(data)) : [];
  } catch {
    return [];
  }
}

/** `city` of the search query; the stored names are only fetched for a city of the picker. */
async function cityOfQuery(locale: Locale, city: string): Promise<string> {
  const name = city.trim();
  if (!name) return name;
  const shown = await getRealSearchCities(locale);
  if (!shown.some((c) => sameName(c.name, name))) return name;
  return storedCityName(name, shown, await storedCities(locale));
}

const failed: StaysPage = { stays: [], total: 0, page: 1, pageCount: 1, source: "error" };

/**
 * A page of GET /displayActiveUnits (Laravel-style pager: `data`, `total`, `current_page`,
 * `last_page`) as a page of stays; null when the body is not a pager.
 */
export function stayPageOf(
  body: unknown,
  locale: Locale,
  requested: number,
  perPage: number,
): StaysPage | null {
  const pager = isRow(body) && isRow(body.data) ? body.data : null;
  if (!pager || !Array.isArray(pager.data)) return null;
  const stays = rowsOf(body)
    .map((row) => toListing(row, locale))
    .filter((s): s is StayListing => s !== null);
  const total = num(pager.total) ?? stays.length;
  return {
    stays,
    total,
    page: num(pager.current_page) ?? requested,
    pageCount: Math.max(1, num(pager.last_page) ?? Math.ceil(total / perPage)),
    source: "api",
  };
}

/** One page of results for the page's filters and the search bar's choices. */
export async function searchStays(
  locale: Locale,
  filters: StayFilters,
  search: SearchState,
): Promise<StaysPage> {
  const perPage = PAGE_SIZE[filters.view];
  const source = await catalogSource(locale);
  if (source === "error") return failed;
  if (source === "api") {
    try {
      const options = await getStayFilterOptions(locale);
      const city = await cityOfQuery(locale, search.city);
      const load = async (page: number): Promise<StaysPage> => {
        const query = apiQueryOf({ ...filters, page }, { ...search, city }, options).toString();
        const { data, response } = await api(locale).GET("/api/v1/displayActiveUnits", {
          params: { query: {} as never },
          querySerializer: () => query,
          signal: signal(),
        });
        const result = response.ok ? stayPageOf(data, locale, page, perPage) : null;
        if (!result) throw new Error(`displayActiveUnits answered ${response.status}`);
        return result;
      };
      let result = await load(filters.page);
      // Past the last page (an old link, or fewer results now): show the last page instead.
      if (!result.stays.length && result.total > 0 && result.page > result.pageCount) {
        result = await load(result.pageCount);
      }
      return { ...result, stays: applyClientFilters(result.stays, filters) };
    } catch {
      // The backend failed for this query: an error state, not mock results.
      return failed;
    }
  }

  const all = filterMockStays(mockStayListings(locale), (s) => s.facts, filters, search);
  const pageCount = Math.max(1, Math.ceil(all.length / perPage));
  const page = Math.min(filters.page, pageCount);
  const stays = all
    .slice((page - 1) * perPage, page * perPage)
    // Drop the mock-only facts before they reach the client components.
    .map((mock) => {
      const stay: StayListing & { facts?: unknown } = { ...mock };
      delete stay.facts;
      return stay as StayListing;
    });
  return { stays, total: all.length, page, pageCount, source: "mock" };
}
