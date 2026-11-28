import type { ExperienceListing } from "@/lib/catalog/types";
import { bookingGuests, defaultGuests } from "@/lib/search/guests";
import type { SearchState } from "@/lib/search/query";

/**
 * State of the experiences page (view and page) and its URL form. Default values are left out of
 * the URL. The search bar's own params (city, date, guests) are read by src/lib/search.
 */

export const views = ["grid", "map"] as const;
export type View = (typeof views)[number];

export type ExperienceFilters = { view: View; page: number };

export const defaultExperienceFilters: ExperienceFilters = { view: "grid", page: 1 };

/** Results per page: 3 rows of 4 cards in the grid; the map shows more pins at once. */
export const EXPERIENCES_PAGE_SIZE = { grid: 12, map: 50 } as const;

type Read = (key: string) => string | null | undefined;

/** URL -> state. Unknown or invalid values fall back to the defaults. */
export function parseExperienceFilters(read: Read): ExperienceFilters {
  const view = read("view");
  const page = read("page");
  return {
    view: views.includes(view as View) ? (view as View) : defaultExperienceFilters.view,
    page: page && /^\d{1,9}$/.test(page) && Number(page) >= 1 ? Math.min(Number(page), 10_000) : 1,
  };
}

/** State -> URL. Writes only non-default values into `base` (a copy), keeping other params. */
export function experienceFiltersToParams(
  filters: ExperienceFilters,
  base: URLSearchParams = new URLSearchParams(),
): URLSearchParams {
  const params = new URLSearchParams(base);
  params.delete("view");
  params.delete("page");
  if (filters.view !== "grid") params.set("view", filters.view);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params;
}

/** Extra facts of a mock experience, so the mock can be searched like a backend would. */
export type MockExperienceFacts = {
  /** City name as the search bar sends it. */
  city: string;
  maxGuests: number;
  /** Weekdays it runs on, 0 = Sunday (UTC). */
  weekdays: number[];
};

/**
 * The search bar's choices over the mock: same city, runs on the chosen date, takes the guests.
 * `facts` is looked up per experience.
 */
export function filterMockExperiences<T extends ExperienceListing>(
  experiences: T[],
  facts: (experience: T) => MockExperienceFacts,
  search: SearchState,
): T[] {
  const city = search.city.trim().toLocaleLowerCase();
  const weekday = search.dates.start
    ? new Date(`${search.dates.start}T00:00:00Z`).getUTCDay()
    : null;
  const guests = bookingGuests(search.guests);
  const anyGuests = guests === bookingGuests(defaultGuests);
  return experiences.filter((experience) => {
    const f = facts(experience);
    if (city && f.city.toLocaleLowerCase() !== city) return false;
    if (weekday !== null && !f.weekdays.includes(weekday)) return false;
    if (!anyGuests && f.maxGuests < guests) return false;
    return true;
  });
}
