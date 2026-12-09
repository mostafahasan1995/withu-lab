"use client";

import { cn } from "@withu/ui";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { formatNumber, Price } from "@/components/cards/price";
import { ChevronEndIcon, CloseIcon, StarIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";
import type { ExperienceListing } from "@/lib/catalog/types";

/** MapLibre is big and needs the browser: its own chunk, loaded when the map view opens. */
const PriceMap = dynamic(() => import("@/components/map/price-map"), {
  ssr: false,
  loading: () => <MapLoading />,
});

function MapLoading() {
  const t = useTranslations("web.experiences.map");
  return (
    <div className="flex size-full items-center justify-center bg-muted text-sm text-muted-foreground">
      {t("loading")}
    </div>
  );
}

const experienceHref = (id: string) => `${routes.experiences}/${encodeURIComponent(id)}`;

/**
 * Map view: experiences list on the inline-start side, map on the other; a click on a row or a
 * pin selects the experience (highlighted row, purple pin, small card on the map).
 */
export function ExperiencesMapView({
  experiences,
  total,
}: {
  experiences: ExperienceListing[];
  total: number;
}) {
  const t = useTranslations("web.experiences");
  const tc = useTranslations("web.cards");
  const [selectedId, setSelectedId] = useState<string | null>(experiences[0]?.id ?? null);
  const selected = experiences.find((e) => e.id === selectedId) ?? null;
  const onSelect = useCallback((id: string | null) => setSelectedId(id), []);
  const pins = useMemo(
    () => experiences.map((e) => ({ ...e, price: e.pricePerPerson })),
    [experiences],
  );

  return (
    <div className="grid gap-4 lg:h-[47.5rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.58fr)]">
      <section
        aria-labelledby="experiences-map-title"
        className="order-2 flex min-h-0 flex-col overflow-hidden rounded-3xl border border-border bg-card lg:order-none"
      >
        <header className="border-b border-border px-6 pt-6 pb-5">
          <p className="text-xs font-bold text-primary">{t("map.eyebrow")}</p>
          <h2 id="experiences-map-title" className="mt-2 text-lg font-bold">
            {t("map.title")}
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {t("map.hint")}
            <span className="sr-only"> ({t("count", { count: total })})</span>
          </p>
        </header>
        <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
          {experiences.map((experience) => {
            const active = experience.id === selectedId;
            return (
              <li key={experience.id}>
                <div
                  className={cn(
                    "relative flex items-center gap-4 border-s-[0.1875rem] py-3.5 ps-5 pe-5 transition-colors",
                    active ? "border-primary bg-accent" : "border-transparent hover:bg-muted",
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedId(experience.id)}
                    className="flex min-w-0 flex-1 items-center gap-4 text-start focus-visible:outline-none"
                  >
                    <span className="relative size-[5.25rem] shrink-0 overflow-hidden rounded-xl bg-muted">
                      <Image
                        src={experience.image}
                        alt=""
                        fill
                        sizes="(min-width: 1440px) 5.83vw, 84px"
                        className="absolute inset-0 size-full object-cover"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-bold">{experience.title}</span>
                      <span className="mt-1 block truncate text-sm text-muted-foreground">
                        {tc("hours", { count: experience.durationHours })}
                      </span>
                      <Price
                        className="mt-1"
                        amount={experience.pricePerPerson}
                        currency={experience.currency}
                        unit={tc("perPerson")}
                      />
                    </span>
                  </button>
                  <div className="flex shrink-0 flex-col items-end justify-between self-stretch py-1">
                    <Link
                      href={experienceHref(experience.id)}
                      aria-label={t("map.open", { title: experience.title })}
                      className="flex size-8 items-center justify-center rounded-lg text-primary transition-colors hover:bg-accent-strong"
                    >
                      <ChevronEndIcon className="size-4" />
                    </Link>
                    <p
                      dir="ltr"
                      className="flex items-center gap-1 text-sm font-medium"
                      aria-label={tc("rating", { rating: experience.rating })}
                    >
                      <StarIcon className="size-3.5 text-highlight" />
                      {formatNumber(experience.rating)}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="relative order-1 h-[26.25rem] overflow-hidden rounded-3xl bg-muted lg:order-none lg:h-auto">
        <PriceMap
          pins={pins}
          unit={tc("perPerson")}
          labels={{
            label: t("map.label"),
            zoomIn: t("map.zoomIn"),
            zoomOut: t("map.zoomOut"),
            fit: t("map.fit"),
          }}
          selectedId={selectedId}
          onSelect={onSelect}
        />
        {selected ? (
          <div className="absolute start-4 bottom-4 z-10 w-[min(21.25rem,calc(100%-5.5rem))] md:start-6 md:bottom-6">
            <article className="relative flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5 shadow-xl">
              <span className="relative size-[4.75rem] shrink-0 overflow-hidden rounded-xl bg-muted">
                <Image
                  src={selected.image}
                  alt=""
                  fill
                  sizes="(min-width: 1440px) 5.28vw, 76px"
                  className="absolute inset-0 size-full object-cover"
                />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-bold">{selected.title}</h3>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {tc("hours", { count: selected.durationHours })}
                </p>
                <Price
                  className="mt-1"
                  amount={selected.pricePerPerson}
                  currency={selected.currency}
                  unit={tc("perPerson")}
                />
              </div>
              <Link
                href={experienceHref(selected.id)}
                aria-label={t("map.open", { title: selected.title })}
                className="flex size-[2.125rem] shrink-0 items-center justify-center self-end rounded-lg bg-accent text-primary transition-colors hover:bg-accent-strong"
              >
                <ChevronEndIcon className="size-4" />
              </Link>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label={t("map.close")}
                title={t("map.close")}
                className="absolute -end-2 -top-2 flex size-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm hover:text-foreground"
              >
                <CloseIcon className="size-3" />
              </button>
            </article>
          </div>
        ) : null}
      </div>
    </div>
  );
}
