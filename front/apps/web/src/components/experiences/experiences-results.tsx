"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { ExperienceCard } from "@/components/cards/experience-card";
import { GridIcon, MapIcon } from "@/components/site/icons";
import { Pagination } from "@/components/stays/pagination";
import type { ExperiencesPage } from "@/lib/catalog/types";
import type { ExperienceFilters, View } from "@/lib/experiences/filters";
import { ExperiencesMapView } from "./experiences-map-view";
import { useExperiencesUrl } from "./use-experiences-url";

/** "All travel experiences": the view switch, then the grid or the map, then the pages. */
export function ExperiencesResults({
  filters,
  results,
}: {
  filters: ExperienceFilters;
  results: ExperiencesPage;
}) {
  const t = useTranslations("web.experiences");
  const { go, hrefOf, pending } = useExperiencesUrl();
  const setView = (view: View) => go({ ...filters, view, page: 1 });

  return (
    <section aria-labelledby="experiences-results" className="mt-10 md:mt-[3.125rem]">
      <div className="flex items-center justify-between gap-4">
        <h2 id="experiences-results" className="text-xl font-bold md:text-2xl">
          {t("resultsTitle")}
        </h2>

        <div
          role="group"
          aria-label={t("toolbar.view")}
          className="flex h-11 items-center gap-1 rounded-xl border border-border bg-card p-1"
        >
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
      </div>

      <div
        aria-busy={pending}
        className={cn("mt-6 transition-opacity md:mt-[1.875rem]", pending && "opacity-60")}
      >
        {results.experiences.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border px-6 py-16 text-center">
            <p className="text-base font-bold">{t("empty")}</p>
            <p className="mt-2 text-sm text-muted-foreground">{t("emptyHint")}</p>
          </div>
        ) : filters.view === "map" ? (
          <ExperiencesMapView
            key={results.experiences.map((e) => e.id).join()}
            experiences={results.experiences}
            total={results.total}
          />
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 sm:gap-[1.1875rem] lg:grid-cols-4 lg:gap-y-[1.375rem]">
            {results.experiences.map((experience) => (
              <li key={experience.id} className="flex">
                <ExperienceCard experience={experience} className="w-full" />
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
    </section>
  );
}
