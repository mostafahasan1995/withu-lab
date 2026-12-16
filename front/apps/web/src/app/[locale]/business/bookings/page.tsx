import { isLocale, type Locale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { ExpandedBody, ExpandedSkeleton } from "@/components/business/bookings/booking-expanded";
import { BookingsCards } from "@/components/business/bookings/bookings-list";
import {
  BookingsEmpty,
  BookingsError,
  BookingsSkeleton,
} from "@/components/business/bookings/bookings-table";
import { BookingsToolbar } from "@/components/business/bookings/bookings-toolbar";
import { PageHeading } from "@/components/business/bookings/page-heading";
import { RequestActions } from "@/components/business/bookings/request-actions";
import { getBookingFull, getBookings } from "@/lib/business/data";
import { isOpenRequest } from "@/lib/business/requests";
import { bookingsHref, parseFilters, parseSelected, type SearchParams } from "@/lib/business/query";
import type { BookingFilters } from "@/lib/business/types";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("bookings"), robots: { index: false } };
}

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
      // An open request shows "قبول" / "رفض" once its card is expanded (design A-12 01).
      lead={(b, open) =>
        open && isOpenRequest(b) ? (
          <RequestActions booking={{ ...b, hourly: b.duration?.unit === "hours" }} />
        ) : null
      }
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
 * The owner's bookings (design 00/01): search, order, cards with a status strip, a row menu
 * (details, cancel, delete) and a card that expands (`?booking=`). Every filter is a URL search
 * param, so the list renders on the server. Guarded by ../layout.tsx. Requests (design A-12): an
 * expanded request has "قبول" / "رفض"; the expanded card notes a refusal or the time left to pay.
 */
export default async function BusinessBookingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseFilters(query);
  const expanded = parseSelected(query);
  const t = await getTranslations("web.business.bookings");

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
