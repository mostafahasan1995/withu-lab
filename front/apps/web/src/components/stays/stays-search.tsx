"use client";

import { SearchBar } from "@/components/search/search-bar";
import type { SearchCity } from "@/lib/catalog/types";
import { type SearchState, searchParamsOf } from "@/lib/search/query";
import type { StayFilters } from "@/lib/stays/filters";
import { useStaysUrl } from "./use-stays-url";

/** The search bar of the stays page: prefilled from the URL; a new search keeps the filters. */
export function StaysSearch({
  cities,
  initial,
  filters,
  className,
}: {
  cities: SearchCity[];
  initial: SearchState;
  filters: StayFilters;
  className?: string;
}) {
  const { go } = useStaysUrl();
  return (
    <SearchBar
      cities={cities}
      initial={initial}
      tabs={false}
      className={className}
      onSearch={(state) => go({ ...filters, page: 1 }, searchParamsOf(state))}
    />
  );
}
