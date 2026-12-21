import "server-only";
import type { Locale } from "@withu/i18n";
import { businessClient, getData } from "./data";
import {
  facilityDataOf,
  reviewsPageOf,
  reviewsQuery,
  type FacilityResult,
  type ReviewFilters,
  type ReviewsResult,
} from "./reviews";

/** The reviews of the owner's units (route in ./reviews.ts). View only. */
export async function getUnitReviews(locale: Locale, f: ReviewFilters): Promise<ReviewsResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(
    client,
    "/api/v1/business/review/unitWithFiltersAndSearch",
    reviewsQuery(f),
  );
  const page = result.ok ? reviewsPageOf(result.data, locale) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

/**
 * Facility reviews ("تقييم المنشأة"): the whole list with its average and count. The backend
 * (GET /api/v1/business/my_reviews) returns everything at once, so search and paging happen in
 * the page. View only.
 */
export async function getFacilityReviews(locale: Locale): Promise<FacilityResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, "/api/v1/business/my_reviews", "");
  const data = result.ok ? facilityDataOf(result.data, locale) : null;
  return data ? { state: "ok", ...data } : { state: "error" };
}
