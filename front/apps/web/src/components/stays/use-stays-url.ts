"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { filtersToParams, type StayFilters } from "@/lib/stays/filters";

/**
 * Moves the stays page to new filters by changing the URL (the server renders the results).
 * Other params (the search bar's city, dates, guests) are kept unless `base` replaces them.
 */
export function useStaysUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const current = useSearchParams();
  const [pending, startTransition] = useTransition();

  const hrefOf = useCallback(
    (filters: StayFilters, base?: URLSearchParams) => {
      const query = filtersToParams(filters, base ?? new URLSearchParams(current.toString()));
      const text = query.toString();
      return text ? `${pathname}?${text}` : pathname;
    },
    [current, pathname],
  );

  const go = useCallback(
    (filters: StayFilters, base?: URLSearchParams) => {
      startTransition(() => router.push(hrefOf(filters, base), { scroll: false }));
    },
    [hrefOf, router],
  );

  /** Renders the same URL again on the server (the "try again" of the error state). */
  const refresh = useCallback(() => startTransition(() => router.refresh()), [router]);

  return { go, hrefOf, pending, refresh };
}
