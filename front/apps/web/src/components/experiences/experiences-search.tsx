"use client";

import { SearchBar } from "@/components/search/search-bar";
import type { SearchCity } from "@/lib/catalog/types";
import type { ExperienceFilters } from "@/lib/experiences/filters";
import { type SearchState, searchParamsOf } from "@/lib/search/query";
import { useExperiencesUrl } from "./use-experiences-url";

/** The search bar of the experiences page: one date, prefilled from the URL; keeps the view. */
export function ExperiencesSearch({
  cities,
  initial,
  filters,
}: {
  cities: SearchCity[];
  initial: SearchState;
  filters: ExperienceFilters;
}) {
  const { go } = useExperiencesUrl();
  return (
    <SearchBar
      cities={cities}
      initial={initial}
      tabs={false}
      kind="experiences"
      onSearch={(state) => go({ ...filters, page: 1 }, searchParamsOf(state))}
    />
  );
}
