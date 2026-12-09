import { isLocale, type Locale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import {
  BookingDrawerBody,
  DrawerFrame,
  DrawerSkeleton,
} from "@/components/bookings/booking-drawer";
import { BookingsFilters } from "@/components/bookings/bookings-filters";
import {
  BookingsEmpty,
  BookingsError,
  BookingsSkeleton,
  BookingsTable,
} from "@/components/bookings/bookings-table";
import { pageMetadata } from "@/components/shell/empty-page";
import { getBooking, getBookings } from "@/lib/bookings/data";
import { bookingsHref, parseFilters, parseSelected, type SearchParams } from "@/lib/bookings/query";
import type { BookingFilters } from "@/lib/bookings/types";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export const generateMetadata = pageMetadata("bookings");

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
    // Mounted afresh for each status tab (the Suspense below is keyed by the list URL): fades in.
    <div data-source={result.source} className="tab-panel" data-tab-panel>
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
 * Admin bookings: search, status and date filters, pages, and a details drawer. View only.
 * Every filter is a URL search param, so the list renders on the server.
 */
export default async function BookingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseFilters(query);
  const selected = parseSelected(query);
  const t = await getTranslations("admin.bookings");
  const listHref = bookingsHref(filters);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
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
