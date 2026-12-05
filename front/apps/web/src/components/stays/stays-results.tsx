"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { ListingCard } from "@/components/cards/listing-card";
import { ChevronDownIcon, FilterIcon, GridIcon, MapIcon } from "@/components/site/icons";
import type { StayFilterOptions, StaysPage } from "@/lib/catalog/types";
import {
  activeFilterCount,
  clearPanel,
  type Furnishing,
  type Sort,
  sorts,
  type StayFilters,
  type View,
} from "@/lib/stays/filters";
import { FilterDrawer } from "./filter-drawer";
import { Pagination } from "./pagination";
import { StaysMapView } from "./stays-map-view";
import { useStaysUrl } from "./use-stays-url";

const box =
  "flex h-11 items-center rounded-xl border border-border bg-card transition-colors duration-(--duration-fast)";

/** "All stays": toolbar (view, furnishing chips, filters, sort), then the grid or the map. */
export function StaysResults({
  filters,
  options,
  results,
}: {
  filters: StayFilters;
  options: StayFilterOptions;
  results: StaysPage;
}) {
  const t = useTranslations("web.stays");
  const { go, hrefOf, pending, refresh } = useStaysUrl();
  const [drawer, setDrawer] = useState(false);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const active = activeFilterCount(filters);

  const setView = (view: View) => go({ ...filters, view, page: 1 });
  const setFurnishing = (furnishing: Furnishing | null) => go({ ...filters, furnishing, page: 1 });

  return (
    <section
      aria-labelledby="stays-results"
      data-source={results.source}
      className="mt-10 md:mt-[3.125rem]"
    >
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <h2 id="stays-results" className="text-xl font-bold md:text-2xl">
          {t("resultsTitle")}
        </h2>

        <div className="flex flex-wrap items-center gap-2.5 md:gap-3">
          <div role="group" aria-label={t("toolbar.view")} className={cn(box, "gap-1 p-1")}>
            {(
              [
                ["grid", GridIcon],
                ["map", MapIcon],
              ] as const
            ).map(([view, Icon]) => (
              <button
                key={view}
                type="button"
                aria-pressed={filters.view === view}
                aria-label={t(`toolbar.${view}`)}
                title={t(`toolbar.${view}`)}
                onClick={() => setView(view)}
                className={cn(
                  "flex size-[2.125rem] items-center justify-center rounded-lg transition-colors",
                  filters.view === view
                    ? "bg-accent-strong/70 text-primary"
                    : "text-muted-foreground hover:text-primary",
                )}
              >
                <Icon className="size-5" strokeWidth={1.5} />
              </button>
            ))}
          </div>

          <div role="group" aria-label={t("toolbar.furnishing")} className="flex gap-2.5 md:gap-3">
            {(
              [
                ["all", null],
                ["furnished", "furnished"],
                ["unfurnished", "unfurnished"],
              ] as const
            ).map(([key, value]) => {
              const on = filters.furnishing === value;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFurnishing(value)}
                  className={cn(
                    box,
                    "min-w-[5.25rem] justify-center px-4 text-xs font-bold lg:w-[8.75rem]",
                    on
                      ? "border-primary/50 bg-accent-strong/70 text-primary"
                      : "text-muted-foreground hover:border-border-strong",
                  )}
                >
                  {t(`toolbar.${key}`)}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setDrawer(true)}
            aria-haspopup="dialog"
            className={cn(
              box,
              "gap-2 px-4 text-xs font-medium text-muted-foreground hover:border-border-strong",
            )}
          >
            <FilterIcon className="size-4" strokeWidth={1.75} />
            {t("toolbar.filters")}
            {active ? (
              <span
                className="flex size-5 items-center justify-center rounded-full bg-primary text-[0.625rem] font-bold text-primary-foreground"
                aria-label={t("toolbar.activeFilters", { count: active })}
              >
                {active}
              </span>
            ) : null}
          </button>

          <label
            className={cn(
              box,
              "relative gap-2 ps-4 pe-9 text-xs text-muted-foreground hover:border-border-strong",
            )}
          >
            <span className="sr-only">{t("toolbar.sort")}</span>
            <select
              value={filters.sort}
              onChange={(e) => go({ ...filters, sort: e.target.value as Sort, page: 1 })}
              className="h-full cursor-pointer appearance-none bg-transparent font-medium text-foreground focus:outline-none"
            >
              {sorts.map((s) => (
                <option key={s} value={s}>
                  {t(`toolbar.sorts.${s}`)}
                </option>
              ))}
            </select>
            <ChevronDownIcon
              className="pointer-events-none absolute end-3 size-4"
              strokeWidth={1.75}
            />
          </label>
        </div>
      </div>

      <div
        aria-busy={pending}
        className={cn("mt-6 transition-opacity md:mt-[1.875rem]", pending && "opacity-60")}
      >
        {results.source === "error" ? (
          <div
            role="alert"
            className="rounded-3xl border border-dashed border-border px-6 py-16 text-center"
          >
            <p className="text-base font-bold">{t("error")}</p>
            <p className="mt-2 text-sm text-muted-foreground">{t("errorHint")}</p>
            <button
              type="button"
              onClick={refresh}
              className="mt-5 h-11 rounded-xl bg-accent px-5 text-sm font-bold text-primary hover:bg-accent-strong"
            >
              {t("retry")}
            </button>
          </div>
        ) : results.stays.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border px-6 py-16 text-center">
            <p className="text-base font-bold">{t("empty")}</p>
            <p className="mt-2 text-sm text-muted-foreground">{t("emptyHint")}</p>
            {active ? (
              <button
                type="button"
                onClick={() => go(clearPanel(filters))}
                className="mt-5 h-11 rounded-xl bg-accent px-5 text-sm font-bold text-primary hover:bg-accent-strong"
              >
                {t("clearAll")}
              </button>
            ) : null}
          </div>
        ) : filters.view === "map" ? (
          <StaysMapView
            key={results.stays.map((s) => s.id).join()}
            stays={results.stays}
            total={results.total}
          />
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 sm:gap-[1.1875rem] lg:grid-cols-4 lg:gap-y-[1.375rem]">
            {results.stays.map((stay, i) => (
              <li key={stay.id} className="flex">
                <ListingCard stay={stay} className="w-full" priority={i < 4} />
              </li>
            ))}
          </ul>
        )}

        <Pagination
          className="mt-10"
          page={results.page}
          count={results.pageCount}
          hrefOf={(page) => hrefOf({ ...filters, page })}
        />
      </div>

      {drawer ? (
        <FilterDrawer
          filters={filters}
          options={options}
          onClose={closeDrawer}
          onApply={(next) => {
            setDrawer(false);
            go(next);
          }}
        />
      ) : null}
    </section>
  );
}
