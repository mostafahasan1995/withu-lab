import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { api } from "@/lib/auth";
import {
  isRow,
  num,
  type Row,
  rowsOf,
  signal,
  str,
  toStay,
  translatedConfig,
} from "@/lib/catalog/home-data";
import type { FilterOption, StayFilterOptions, StayListing, StaysPage } from "@/lib/catalog/types";
import type { SearchState } from "@/lib/search/query";
import { apiQueryOf, applyClientFilters, filterMockStays, PAGE_SIZE } from "@/lib/stays/api-query";
import type { FacilityGroup, RoomKind, StayFilters } from "@/lib/stays/filters";
import { mockStayFilterOptions, mockStayListings } from "@/mocks/stays";

/**
 * Data of the stays page. Real backend data when it has active units; otherwise (staging today)
 * the mock in src/mocks/stays.ts, filtered here the way the backend would. The source is decided
 * once per request, so the filter choices and the results always come from the same side.
 */

type Source = "api" | "mock";

/** "api" when GET /displayActiveUnits?get_count=1 reports at least one active unit. */
const catalogSource = cache(async (locale: Locale): Promise<Source> => {
  try {
    const { data } = await api(locale).GET("/api/v1/displayActiveUnits", {
      params: { query: {} as never },
      querySerializer: () => "get_count=1",
      signal: signal(),
    });
    const body: unknown = data;
    const count = isRow(body) && isRow(body.data) ? num(body.data.count) : null;
    return count && count > 0 ? "api" : "mock";
  } catch {
    return "mock";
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

const listOf = (config: Row | null, key: string): Row[] =>
  Array.isArray(config?.[key]) ? (config[key] as unknown[]).filter(isRow) : [];

/** Choices of the filter panel: translatedConfig categories, features and main_info. */
export const getStayFilterOptions = cache(async (locale: Locale): Promise<StayFilterOptions> => {
  if ((await catalogSource(locale)) === "mock") return mockStayFilterOptions(locale);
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
    types: optionsOf(listOf(config, "categories")),
    amenities: group("amenities"),
    features: group("features"),
    safety: group("safety"),
    mainInfo,
  };
});

function toListing(row: Row, locale: Locale): StayListing | null {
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

/** One page of results for the page's filters and the search bar's choices. */
export async function searchStays(
  locale: Locale,
  filters: StayFilters,
  search: SearchState,
): Promise<StaysPage> {
  const perPage = PAGE_SIZE[filters.view];
  if ((await catalogSource(locale)) === "api") {
    try {
      const options = await getStayFilterOptions(locale);
      const query = apiQueryOf(filters, search, options).toString();
      const { data } = await api(locale).GET("/api/v1/displayActiveUnits", {
        params: { query: {} as never },
        querySerializer: () => query,
        signal: signal(),
      });
      const body: unknown = data;
      const pager = isRow(body) && isRow(body.data) ? body.data : {};
      const stays = rowsOf(data)
        .map((row) => toListing(row, locale))
        .filter((s): s is StayListing => s !== null);
      const total = num(pager.total) ?? stays.length;
      return {
        stays: applyClientFilters(stays, filters),
        total,
        page: num(pager.current_page) ?? filters.page,
        pageCount: Math.max(1, num(pager.last_page) ?? Math.ceil(total / perPage)),
        source: "api",
      };
    } catch {
      // The backend failed for this query: show the empty state rather than mock results.
      return { stays: [], total: 0, page: 1, pageCount: 1, source: "api" };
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
