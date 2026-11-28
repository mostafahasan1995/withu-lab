import "server-only";
import type { Locale } from "@withu/i18n";
import type { ExperienceListing, ExperiencesPage } from "@/lib/catalog/types";
import {
  EXPERIENCES_PAGE_SIZE,
  type ExperienceFilters,
  filterMockExperiences,
} from "@/lib/experiences/filters";
import type { SearchState } from "@/lib/search/query";
import { mockExperienceListings } from "@/mocks/experiences";

/**
 * Data of the experiences page.
 * TODO: mock only. The backend has no public experiences route yet; once it has one, call it here
 * (as stays-data.ts does for units) and keep the same return type, so the page does not change.
 */
export async function searchExperiences(
  locale: Locale,
  filters: ExperienceFilters,
  search: SearchState,
): Promise<ExperiencesPage> {
  const perPage = EXPERIENCES_PAGE_SIZE[filters.view];
  const all = filterMockExperiences(
    mockExperienceListings(locale, Date.now()),
    (e) => e.facts,
    search,
  );
  const pageCount = Math.max(1, Math.ceil(all.length / perPage));
  const page = Math.min(filters.page, pageCount);
  const experiences = all
    .slice((page - 1) * perPage, page * perPage)
    // Drop the mock-only facts before they reach the client components.
    .map((mock) => {
      const experience: ExperienceListing & { facts?: unknown } = { ...mock };
      delete experience.facts;
      return experience as ExperienceListing;
    });
  return { experiences, total: all.length, page, pageCount, source: "mock" };
}
