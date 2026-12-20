"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ListingCard } from "@/components/cards/listing-card";
import { cardRow, cardRowItem } from "@/components/site/card-row";
import { siteContainer } from "@/components/site/container";
import { FilterIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { SectionHeader } from "@/components/site/section-header";
import { Link } from "@/i18n/navigation";
import type { StaySummary } from "@/lib/catalog/types";

const filters = ["all", "furnished", "unfurnished"] as const;
type Filter = (typeof filters)[number];

/** "Places worth discovering": furnishing chips over a grid of stay cards. */
export function FeaturedStays({ stays, className }: { stays: StaySummary[]; className?: string }) {
  const t = useTranslations("web.home.featured");
  const [filter, setFilter] = useState<Filter>("all");
  const shown = filter === "all" ? stays : stays.filter((s) => s.furnishing === filter);

  const chips = (
    <div className="flex flex-wrap items-center gap-2 md:gap-4">
      <div role="group" aria-label={t("filtersLabel")} className="flex gap-2">
        {filters.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={cn(
              "h-[2.1875rem] min-w-[5.75rem] rounded-lg border px-4 text-xs font-bold transition-colors duration-(--duration-fast) lg:w-[8.75rem]",
              filter === key
                ? "border-primary/50 bg-accent-strong/70 text-primary"
                : "border-border bg-card text-foreground hover:border-border-strong",
            )}
          >
            {t(key)}
          </button>
        ))}
      </div>
      <Link
        href={routes.stays}
        className="flex h-[2.3125rem] items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-medium text-foreground transition-colors hover:border-border-strong"
      >
        <FilterIcon className="size-4" strokeWidth={1.75} />
        {t("moreFilters")}
      </Link>
    </div>
  );

  return (
    <section
      aria-labelledby="home-featured"
      className={cn(siteContainer, "pt-16 lg:pt-[6.25rem]", className)}
    >
      <SectionHeader id="home-featured" eyebrow={t("eyebrow")} title={t("title")} aside={chips} />
      {shown.length ? (
        <ul className={cn(cardRow, "mt-8 md:mt-10")}>
          {shown.map((stay) => (
            <li key={stay.id} className={cardRowItem}>
              <ListingCard stay={stay} className="w-full" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-10 rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          {t("empty")}
        </p>
      )}
    </section>
  );
}
