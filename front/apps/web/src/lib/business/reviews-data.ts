import "server-only";
import type { Locale } from "@withu/i18n";
import { businessClient, getData } from "./data";
import { reviewsPageOf, reviewsQuery, type ReviewFilters, type ReviewsResult } from "./reviews";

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
