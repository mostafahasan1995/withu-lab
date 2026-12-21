import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BusinessCalendar } from "@/components/business/calendar/business-calendar";
import { CalendarIcon } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import { calendarHref, parseCalendarParams } from "@/lib/business/calendar";
import { getCalendar } from "@/lib/business/calendar-data";
import type { SearchParams } from "@/lib/business/query";
import { businessRoutes } from "@/lib/business/routes";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.calendar" });
  return { title: t("metaTitle"), robots: { index: false } };
}

/**
 * The business calendar ("التقويم", designs business-calendar 0-6): one unit's month with the
 * price of each day, its blocked and booked days, and the unit's settings. `?unit=&month=` pick
 * the unit (default: the first) and the month (default: this month). Another owner's unit is a
 * 404 (the backend answers 404). Guarded by the business layout.
 */
export default async function BusinessCalendarPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const { unit, month } = parseCalendarParams(await searchParams);
  const result = await getCalendar(locale, unit, month);
  if (result.state === "not_found") notFound();
  const t = await getTranslations("web.business.calendar");

  return (
    <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-6">
      <h1 className="sr-only">{t("title")}</h1>
      {result.state === "ok" ? (
        <BusinessCalendar
          key={`${result.calendar.unit.id}|${result.calendar.month}`}
          units={result.units}
          calendar={result.calendar}
        />
      ) : (
        <section
          className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card px-6 py-16 text-center text-card-foreground shadow-sm"
          data-calendar-state={result.state}
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
            <CalendarIcon className="size-6" />
          </span>
          <h2 className="text-base font-bold text-foreground">
            {result.state === "empty" ? t("empty.title") : t("error.title")}
          </h2>
          {result.state === "empty" ? (
            <p className="max-w-sm text-sm text-muted-foreground">{t("empty.text")}</p>
          ) : null}
          <Link
            href={result.state === "empty" ? businessRoutes.properties : calendarHref(unit, month)}
            className="mt-2 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {result.state === "empty" ? t("empty.action") : t("error.retry")}
          </Link>
        </section>
      )}
    </div>
  );
}
