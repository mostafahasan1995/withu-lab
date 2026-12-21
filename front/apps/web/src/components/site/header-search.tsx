"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { SearchBar } from "@/components/search/search-bar";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { SearchCity } from "@/lib/catalog/types";
import { guestKinds } from "@/lib/search/guests";
import { parseSearch, type SearchState, searchParamsOf } from "@/lib/search/query";
import { routes } from "./nav";

/** Query keys the search writes (the stays page's filters are kept on a new search there). */
const SEARCH_KEYS = ["city", "startDate", "endDate", ...guestKinds] as const;

/**
 * `/stays?…` for a header search. On the stays page the page's own filters (category, price, …)
 * stay and the page goes back to 1; anywhere else it is a fresh search.
 */
export function headerSearchHref(state: SearchState, current: URLSearchParams | null): string {
  const query = new URLSearchParams(current ?? undefined);
  for (const key of [...SEARCH_KEYS, "page"]) query.delete(key);
  for (const [key, value] of searchParamsOf(state)) query.set(key, value);
  const text = query.toString();
  return text ? `${routes.stays}?${text}` : routes.stays;
}

/** The header pill, prefilled from the URL on the stays page. */
function HeaderSearchFromUrl({ cities, className }: { cities: SearchCity[]; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const onStays = pathname === routes.stays;
  const initial = onStays ? parseSearch((key) => params.get(key)) : undefined;
  // Drawn anew when the URL's search changes (back / forward, the page's own bar).
  const key = onStays ? searchParamsOf(initial as SearchState).toString() : "";
  return (
    <SearchBar
      key={key}
      variant="pill"
      cities={cities}
      initial={initial}
      className={className}
      onSearch={(state) =>
        router.push(headerSearchHref(state, onStays ? new URLSearchParams(params) : null))
      }
    />
  );
}

/**
 * Header search pill «أي مكان | أي اسبوع | الضيوف»: the search bar's popups (cities, dates,
 * guests) in a compact form; the round button opens the stays page with the choices.
 */
export function HeaderSearch({ cities, className }: { cities: SearchCity[]; className?: string }) {
  return (
    <Suspense fallback={<SearchBar variant="pill" cities={cities} className={className} />}>
      <HeaderSearchFromUrl cities={cities} className={className} />
    </Suspense>
  );
}
