import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { api } from "@/lib/auth";
import { env } from "@/env";
import { type HomeSliders, slidersOf } from "@/lib/catalog/banners";
import type { ExperienceSummary, SearchCity, StayCategory, StaySummary } from "@/lib/catalog/types";
import { unitCoverOf } from "@/lib/media";
import { mockCities, mockExperiences, mockStays } from "@/mocks/home";

/**
 * Data of the home page. Every function returns view models; real backend data where a public
 * route has it, otherwise the temporary mocks in src/mocks/home.ts (same return types, so the
 * pages do not change when the mock goes away). A backend error never breaks the page.
 */

const TIMEOUT_MS = 4000;
export const signal = () => AbortSignal.timeout(TIMEOUT_MS);

/**
 * Swagger types most query params of these routes as an empty `Object`, so typed values do not
 * fit. The backend reads them as strings.
 */
export const looseQuery = (query: Record<string, string>) => query as never;

export type Row = Record<string, unknown>;
export const isRow = (v: unknown): v is Row =>
  typeof v === "object" && v !== null && !Array.isArray(v);
export const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
export const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
/** `data` of the backend envelope, or of its pagination wrapper. */
export function rowsOf(body: unknown): Row[] {
  const data = isRow(body) ? body.data : undefined;
  const list = isRow(data) && Array.isArray(data.data) ? data.data : data;
  return Array.isArray(list) ? list.filter(isRow) : [];
}

/** Cached per request: categories and cities come from the same call. */
export const translatedConfig = cache(async (locale: Locale): Promise<Row | null> => {
  try {
    const { data } = await api(locale).GET("/api/v1/translatedConfig", {
      params: { header: { monetaryunit: "SAR" } as never },
      signal: signal(),
    });
    // Swagger has no response schema for this route.
    const body: unknown = data;
    return isRow(body) && isRow(body.data) ? body.data : null;
  } catch {
    return null;
  }
});

/**
 * Stay types with a design photo and text per known backend `unique_id`.
 * TODO: the backend has category images (relative storage paths) but none are uploaded yet and the
 * names are not translated, so known types use the design's photo and wording.
 */
const categoryArt: Record<string, { key: CategoryKey; image: string }> = {
  "1": { key: "chalet", image: "/mock/category-chalet.webp" },
  "2": { key: "apartment", image: "/mock/category-apartment.webp" },
  "3": { key: "villa", image: "/mock/category-villa.webp" },
  "4": { key: "resort", image: "/mock/category-resort.webp" },
};
export type CategoryKey = "chalet" | "apartment" | "villa" | "resort";
type CategoryText = (key: CategoryKey) => { title: string; description: string };

/** Real: GET /translatedConfig `categories` (falls back to the four design types offline). */
export async function getStayCategories(
  locale: Locale,
  text: CategoryText,
): Promise<StayCategory[]> {
  const config = await translatedConfig(locale);
  const rows = Array.isArray(config?.categories) ? config.categories.filter(isRow) : [];
  const fromApi = rows.flatMap((row): StayCategory[] => {
    const id = str(row.id);
    if (!id) return [];
    const art = categoryArt[String(row.unique_id)];
    const known = art ? text(art.key) : null;
    return [
      {
        id,
        title: known?.title ?? str(row.name) ?? "",
        description: known?.description ?? str(row.description) ?? "",
        image: art?.image ?? "/mock/category-chalet.webp",
      },
    ];
  });
  if (fromApi.length) return fromApi.slice(0, 4);
  return Object.values(categoryArt).map(({ key, image }) => ({ id: "", ...text(key), image }));
}

/** `id` + `name` rows (cities) as search bar choices. */
export function citiesOf(rows: unknown[]): SearchCity[] {
  return rows.filter(isRow).flatMap((row): SearchCity[] => {
    const id = str(row.id);
    const name = str(row.name);
    // TODO: city images are relative storage paths; show them once the storage URL is configured.
    return id && name ? [{ id, name, image: null }] : [];
  });
}

/** Real only: GET /translatedConfig `cities`, names in the page's language (may be empty). */
export async function getRealSearchCities(locale: Locale): Promise<SearchCity[]> {
  const config = await translatedConfig(locale);
  return citiesOf(Array.isArray(config?.cities) ? config.cities : []);
}

/** Real: GET /translatedConfig `cities`; mock while staging has none. */
export async function getSearchCities(locale: Locale): Promise<SearchCity[]> {
  const cities = await getRealSearchCities(locale);
  return cities.length ? cities : mockCities(locale);
}

/** Photo of a unit without any (the cards and the map list always show one). */
export const STAY_PLACEHOLDER = "/mock/stay-2.webp";

export function toStay(row: Row, locale: Locale): StaySummary | null {
  const id = str(row.id);
  if (!id) return null;
  const translated = isRow(row.translated_data) ? row.translated_data : {};
  const property = isRow(row.property) ? row.property : {};
  const location = isRow(property.location) ? property.location : {};
  const placeText = isRow(location.translated_data) ? location.translated_data : {};
  const rating = isRow(row.rating_details) ? row.rating_details : {};
  const price = isRow(row.price) ? row.price : {};
  const discount = isRow(row.discount_price) ? row.discount_price : {};
  const perNight = num(discount.price_after_discount) ?? num(price.price) ?? 0;
  const place = [
    str(placeText.city) ?? str(location.city),
    str(placeText.neighborhood) ?? str(location.neighborhood),
  ].filter(Boolean);
  return {
    id,
    title: str(translated.title) ?? str(row.title) ?? "",
    location: place.join(locale === "ar" ? "، " : ", "),
    // The cover (`main-image`), else the first gallery photo, through the same-origin /media proxy.
    image: unitCoverOf(row) ?? STAY_PLACEHOLDER,
    rating: num(rating.current_overall_rating) ?? 0,
    reviewCount: num(rating.total_reviewers) ?? 0,
    currency: "SAR",
    pricePerNight: perNight,
    totalPrice: num(discount.total) ?? perNight,
    // `units.furnished`: true / false, null when the owner did not say (older units).
    furnishing:
      row.furnished === true ? "furnished" : row.furnished === false ? "unfurnished" : null,
  };
}

/** Real: GET /displayActiveUnits (newest 4); mock while staging has no active units. */
export async function getFeaturedStays(locale: Locale): Promise<StaySummary[]> {
  try {
    const { data } = await api(locale).GET("/api/v1/displayActiveUnits", {
      params: { query: looseQuery({ per_page: "4", type: "day" }) },
      signal: signal(),
    });
    const stays = rowsOf(data)
      .map((row) => toStay(row, locale))
      .filter((s): s is StaySummary => s !== null);
    if (stays.length) return stays;
  } catch {
    // fall through to the mock
  }
  return mockStays(locale);
}

/** Mock only: the backend has no public experiences route yet. */
export async function getFeaturedExperiences(locale: Locale): Promise<ExperienceSummary[]> {
  return mockExperiences(locale, Date.now());
}

/**
 * Real only: GET /Banner/active, the home page's two sliders (`num_slider` 1 big, 2 small) in
 * the admin's order. Empty sliders on a backend error: the page keeps its hero then.
 */
export async function getHomeSliders(locale: Locale): Promise<HomeSliders> {
  try {
    const { data } = await api(locale).GET("/api/v1/Banner/active", { signal: signal() });
    return slidersOf(rowsOf(data), locale, env().APP_URL);
  } catch {
    return { big: [], small: [] };
  }
}
