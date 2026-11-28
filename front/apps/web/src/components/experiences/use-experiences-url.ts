"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { type ExperienceFilters, experienceFiltersToParams } from "@/lib/experiences/filters";

/**
 * Moves the experiences page to a new view or page by changing the URL (the server renders the
 * results). The search bar's params are kept unless `base` replaces them.
 */
export function useExperiencesUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const current = useSearchParams();
  const [pending, startTransition] = useTransition();

  const hrefOf = useCallback(
    (filters: ExperienceFilters, base?: URLSearchParams) => {
      const query = experienceFiltersToParams(
        filters,
        base ?? new URLSearchParams(current.toString()),
      );
      const text = query.toString();
      return text ? `${pathname}?${text}` : pathname;
    },
    [current, pathname],
  );

  const go = useCallback(
    (filters: ExperienceFilters, base?: URLSearchParams) => {
      startTransition(() => router.push(hrefOf(filters, base), { scroll: false }));
    },
    [hrefOf, router],
  );

  return { go, hrefOf, pending };
}
