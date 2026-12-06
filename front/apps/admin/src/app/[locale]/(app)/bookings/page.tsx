import { isLocale, type Locale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { ExpandedBody, ExpandedSkeleton } from "@/components/bookings/booking-expanded";
import {
  BookingsCards,
  BookingsEmpty,
  BookingsError,
  BookingsSkeleton,
} from "@/components/bookings/bookings-list";
import { BookingsToolbar } from "@/components/bookings/bookings-toolbar";
import { PageHeading } from "@/components/bookings/page-heading";
import { pageMetadata } from "@/components/shell/empty-page";
import { getBookingFull, getBookings } from "@/lib/bookings/data";
import { bookingsHref, parseFilters, parseSelected, type SearchParams } from "@/lib/bookings/query";
import type { BookingFilters } from "@/lib/bookings/types";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export const generateMetadata = pageMetadata("bookings");

async function Expanded({ locale, id }: { locale: Locale; id: string }) {
  return <ExpandedBody result={await getBookingFull(locale, id)} />;
}

async function Results({
  locale,
  filters,
  expanded,
}: {
  locale: Locale;
  filters: BookingFilters;
  expanded: string | null;
}) {
  const result = await getBookings(locale, filters);
  if (result.state === "error") return <BookingsError filters={filters} />;
  if (result.rows.length === 0) return <BookingsEmpty filters={filters} />;
  return (
    <BookingsCards
      list={result}
      filters={filters}
      expanded={expanded}
      details={
        expanded ? (
          <Suspense key={expanded} fallback={<ExpandedSkeleton />}>
            <Expanded locale={locale} id={expanded} />
          </Suspense>
        ) : null
      }
    />
  );
}

/**
 * Admin bookings (design admin-bookings): search by booking number or tenant name, order, cards
 * with a status strip, the ⋮ menu (details, cancel, delete) and a card that expands
 * (`?booking=`). Every filter is a URL search param, so the list renders on the server.
 */
export default async function BookingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseFilters(query);
  const expanded = parseSelected(query);
  const t = await getTranslations("admin.bookings");

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeading title={t("title")} trail={[{ label: t("title") }]} />
      <BookingsToolbar filters={filters} />
      {/* A new search shows the skeleton; expanding a card keeps the list on screen. */}
      <Suspense key={bookingsHref(filters)} fallback={<BookingsSkeleton />}>
        <Results locale={locale} filters={filters} expanded={expanded} />
      </Suspense>
    </div>
  );
}
