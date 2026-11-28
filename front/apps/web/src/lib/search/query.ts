import { type DateRange, isIsoDate } from "./calendar";
import { defaultGuests, guestKinds, type Guests, parseGuests } from "./guests";

export type SearchState = {
  /** City name as the backend stores it (`displayActiveUnits?city=`). */
  city: string;
  dates: DateRange;
  guests: Guests;
};

/**
 * Query string of the stays/experiences search. Names follow the backend where it has them
 * (`city`, `startDate`, `endDate`); guest kinds are kept apart so the results page can show them
 * again (the backend's `num_person_guest` is adults + children). Empty and default values are left out.
 */
export function searchParamsOf({ city, dates, guests }: SearchState): URLSearchParams {
  const params = new URLSearchParams();
  const name = city.trim();
  if (name) params.set("city", name);
  if (dates.start) params.set("startDate", dates.start);
  if (dates.start && dates.end) params.set("endDate", dates.end);
  for (const kind of guestKinds) {
    if (guests[kind] !== defaultGuests[kind]) params.set(kind, String(guests[kind]));
  }
  return params;
}

/** `path?query`, or just `path` when nothing was chosen. */
export function searchHref(path: string, state: SearchState): string {
  const query = searchParamsOf(state).toString();
  return query ? `${path}?${query}` : path;
}

/** Reads the search bar's choices back from the query string (the stays page prefills with it). */
export function parseSearch(read: (key: string) => string | null | undefined): SearchState {
  const start = read("startDate");
  const end = read("endDate");
  const validStart = isIsoDate(start) ? start : null;
  const validEnd = validStart && isIsoDate(end) && end > validStart ? end : null;
  return {
    city: (read("city") ?? "").trim().slice(0, 100),
    dates: { start: validStart, end: validEnd },
    guests: parseGuests((kind) => read(kind)),
  };
}
