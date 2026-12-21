"use client";

import { cn } from "@withu/ui";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { FilterDrawer } from "@/components/stays/filter-drawer";
import { useStaysUrl } from "@/components/stays/use-stays-url";
import { Link, useRouter } from "@/i18n/navigation";
import type { FilterOption, StayFilterOptions } from "@/lib/catalog/types";
import { defaultFilters, filtersToParams, type StayFilters } from "@/lib/stays/filters";
import { siteContainer } from "./container";
import { ChevronEndIcon, ChevronStartIcon, HomeIcon, LayersIcon, SlidersIcon } from "./icons";
import { routes } from "./nav";

type Props = {
  /** The property types of the stays filters (translatedConfig `categories`). */
  categories: FilterOption[];
  options: StayFilterOptions;
  /**
   * The stays page passes its filters: a chip changes `type` and keeps the rest of the URL.
   * Without them (home) a chip opens the stays page with that type only.
   */
  filters?: StayFilters;
};

/** `/stays` with only these filters (the home page's chips and filter panel). */
const staysHref = (filters: StayFilters) => {
  const query = filtersToParams(filters).toString();
  return query ? `${routes.stays}?${query}` : routes.stays;
};

const iconBox =
  "flex size-[2.4375rem] shrink-0 items-center justify-center rounded-[0.625rem] border border-border text-primary";
const roundButton =
  "flex size-[1.9375rem] shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-accent disabled:cursor-default disabled:text-muted-foreground disabled:opacity-50 disabled:hover:bg-card";

/**
 * Categories row under the header (design B01, home and stays list): «الكل» and the real property
 * types with their icon (one neutral icon when a type has none). A chip filters the stays list by
 * that type through the URL (`?type=<id>`, shareable); «الكل» clears it. The arrows scroll the
 * row; «عوامل التصفية» opens the stays filter panel.
 */
export function CategoriesRow({ categories, options, filters }: Props) {
  const t = useTranslations("web.categoriesRow");
  const router = useRouter();
  const { go, hrefOf } = useStaysUrl();
  const scroller = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: true });
  const [drawer, setDrawer] = useState(false);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const active = filters?.type ?? null;

  const hrefFor = (type: string | null) =>
    filters ? hrefOf({ ...filters, type, page: 1 }) : staysHref({ ...defaultFilters, type });

  // Which arrows can move (in RTL `scrollLeft` runs from 0 down to negative values).
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const at = Math.abs(el.scrollLeft);
    setEdges({ atStart: at <= 1, atEnd: at + el.clientWidth >= el.scrollWidth - 1 });
  }, []);

  useEffect(() => {
    const el = scroller.current;
    measure();
    el?.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  /** `1` = towards the end of the row (left in Arabic), `-1` = back towards its start. */
  const scroll = (towards: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: towards * (rtl ? -1 : 1) * el.clientWidth * 0.8, behavior: "smooth" });
  };

  const chip = (type: string | null, label: string, icon: ReactNode) => {
    const on = type === active;
    return (
      <li key={type ?? "all"} className="shrink-0">
        <Link
          href={hrefFor(type)}
          scroll={false}
          aria-current={on ? "true" : undefined}
          data-category={type ?? "all"}
          className={cn(
            "flex h-12 items-center gap-2.5 rounded-xl text-sm whitespace-nowrap transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            on
              ? "bg-accent ps-1 pe-3.5 font-bold text-primary"
              : "font-semibold text-foreground hover:text-primary",
          )}
        >
          <span className={cn(iconBox, on ? "bg-card" : "bg-muted/60")}>{icon}</span>
          {label}
        </Link>
      </li>
    );
  };

  return (
    <div className="border-b border-border bg-card" data-categories-row>
      <div className={cn(siteContainer, "flex h-[5.5625rem] items-center gap-4 lg:gap-6")}>
        <nav aria-label={t("label")} className="min-w-0 flex-1">
          <ul
            ref={scroller}
            className="flex items-center gap-6 overflow-x-auto scroll-smooth [scrollbar-width:none] lg:gap-9 [&::-webkit-scrollbar]:hidden"
          >
            {chip(null, t("all"), <LayersIcon className="size-5" strokeWidth={1.75} />)}
            {categories.map((c) =>
              chip(
                c.id,
                c.label,
                c.icon ? (
                  <Image
                    src={c.icon}
                    alt=""
                    width={22}
                    height={22}
                    className="size-[1.375rem] object-contain"
                  />
                ) : (
                  <HomeIcon className="size-5" strokeWidth={1.75} />
                ),
              ),
            )}
          </ul>
        </nav>

        <span aria-hidden="true" className="hidden h-8 w-px shrink-0 bg-border md:block" />
        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <button
            type="button"
            onClick={() => scroll(-1)}
            disabled={edges.atStart}
            aria-label={t("previous")}
            title={t("previous")}
            data-categories-scroll="previous"
            className={roundButton}
          >
            <ChevronStartIcon className="size-4" strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={() => scroll(1)}
            disabled={edges.atEnd}
            aria-label={t("next")}
            title={t("next")}
            data-categories-scroll="next"
            className={roundButton}
          >
            <ChevronEndIcon className="size-4" strokeWidth={2} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setDrawer(true)}
          aria-haspopup="dialog"
          data-categories-filters
          className="flex h-[2.4375rem] shrink-0 items-center gap-2 rounded-[0.625rem] border border-border bg-card px-3 text-sm font-bold whitespace-nowrap text-foreground transition-colors hover:border-border-strong sm:px-4"
        >
          <SlidersIcon className="size-[1.125rem]" strokeWidth={1.75} />
          <span className="sr-only sm:not-sr-only">{t("filters")}</span>
        </button>
      </div>

      {drawer ? (
        <FilterDrawer
          filters={filters ?? defaultFilters}
          options={options}
          onClose={closeDrawer}
          onApply={(next) => {
            setDrawer(false);
            if (filters) go(next);
            else router.push(staysHref(next));
          }}
        />
      ) : null}
    </div>
  );
}
