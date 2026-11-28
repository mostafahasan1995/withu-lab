import { isLocale, type Locale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import {
  BookingDrawerBody,
  DrawerFrame,
  DrawerSkeleton,
} from "@/components/business/bookings/booking-drawer";
import { BookingsFilters } from "@/components/business/bookings/bookings-filters";
import {
  BookingsEmpty,
  BookingsError,
  BookingsSkeleton,
  BookingsTable,
} from "@/components/business/bookings/bookings-table";
import { SampleBadge } from "@/components/business/panel";
import { getBooking, getBookings } from "@/lib/business/data";
import { bookingsHref, parseFilters, parseSelected, type SearchParams } from "@/lib/business/query";
import type { BookingFilters } from "@/lib/business/types";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("bookings"), robots: { index: false } };
}

async function Results({
  locale,
  filters,
  selected,
}: {
  locale: Locale;
  filters: BookingFilters;
  selected: string | null;
}) {
  const result = await getBookings(locale, filters);
  if (result.state === "error") return <BookingsError filters={filters} />;
  return (
    <div data-source={result.source} className="flex flex-col gap-3">
      {result.source === "mock" ? (
        <div className="flex">
          <SampleBadge />
        </div>
      ) : null}
      {result.rows.length === 0 ? (
        <BookingsEmpty filters={filters} />
      ) : (
        <BookingsTable list={result} filters={filters} selected={selected} />
      )}
    </div>
  );
}

async function Details({
  locale,
  id,
  retryHref,
}: {
  locale: Locale;
  id: string;
  retryHref: string;
}) {
  return <BookingDrawerBody result={await getBooking(locale, id)} retryHref={retryHref} />;
}

/**
 * The owner's bookings: status and date filters, pages, and a details drawer. View only.
 * Every filter is a URL search param, so the list renders on the server. Guarded by ../layout.tsx.
 */
export default async function BusinessBookingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseFilters(query);
  const selected = parseSelected(query);
  const t = await getTranslations("web.business.bookings");
  const listHref = bookingsHref(filters);

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

      <BookingsFilters filters={filters} />

      {/* A new filter shows the skeleton; opening a booking keeps the list on screen. */}
      <Suspense key={listHref} fallback={<BookingsSkeleton />}>
        <Results locale={locale} filters={filters} selected={selected} />
      </Suspense>

      {selected ? (
        <DrawerFrame closeHref={listHref}>
          <Suspense key={selected} fallback={<DrawerSkeleton />}>
            <Details
              locale={locale}
              id={selected}
              retryHref={bookingsHref(filters, { booking: selected })}
            />
          </Suspense>
        </DrawerFrame>
      ) : null}
    </div>
  );
}
