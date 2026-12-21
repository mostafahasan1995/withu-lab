import type { RoomKind } from "@/lib/stays/filters";

/** View models of the public catalogue, shared by the home, stays and experiences pages. */

/** A stay type card ("Chalets", "Villas", ...). */
export type StayCategory = {
  /** Backend id; used as `category_id` in the stays search. */
  id: string;
  title: string;
  description: string;
  image: string;
};

/** A city offered by the destination picker. */
export type SearchCity = {
  id: string;
  /** Name as the backend stores it; sent as `city` in the search. */
  name: string;
  image: string | null;
};

export type StayFurnishing = "furnished" | "unfurnished" | null;

export type StaySummary = {
  id: string;
  title: string;
  /** "City, district". */
  location: string;
  image: string;
  /** Average review, 0 when there are no reviews. */
  rating: number;
  reviewCount: number;
  currency: string;
  pricePerNight: number;
  /** Total of the stay incl. fees; equals one night when no dates were given. */
  totalPrice: number;
  furnishing: StayFurnishing;
};

export type ExperienceSummary = {
  id: string;
  title: string;
  image: string;
  durationHours: number;
  rating: number;
  reviewCount: number;
  currency: string;
  pricePerPerson: number;
  /** ISO date-time of the next session; drives the countdown. */
  startsAt: string;
};

/** A stay of the stays page: the card data plus what the map, the list and the filters need. */
export type StayListing = StaySummary & {
  /** "City · district · type" line of the map list. */
  city: string;
  district: string;
  typeLabel: string;
  latitude: number | null;
  longitude: number | null;
};

/** One choice of the filter panel (property type, amenity, ...). */
export type FilterOption = {
  id: string;
  label: string;
  /** Property types only: the category's own icon (`image`), when the backend has one. */
  icon?: string | null;
};

/** Choices of the filter panel. */
export type StayFilterOptions = {
  types: FilterOption[];
  amenities: FilterOption[];
  features: FilterOption[];
  safety: FilterOption[];
  /** Backend `main_info` id per room counter, where the backend has one (bedrooms, ...). */
  mainInfo: Partial<Record<RoomKind, string>>;
};

export type StaysPage = {
  stays: StayListing[];
  total: number;
  page: number;
  pageCount: number;
  /**
   * "api": real units from the backend; "mock": the backend answered but has no active units yet;
   * "error": the backend failed (the page shows an error, never the mock).
   */
  source: "api" | "mock" | "error";
};

/** An experience of the experiences page: the card data plus what the map and its list need. */
export type ExperienceListing = ExperienceSummary & {
  city: string;
  latitude: number | null;
  longitude: number | null;
};

export type ExperiencesPage = {
  experiences: ExperienceListing[];
  total: number;
  page: number;
  pageCount: number;
  /** Always "mock" for now: the backend has no public experiences route yet. */
  source: "api" | "mock";
};
