import { isLocale, type Locale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { MyBookingMenu } from "@/components/account/my-booking-menu";
import { PayNowButton } from "@/components/account/pay-now";
import {
  MyBookingsEmpty,
  MyBookingsError,
  MyBookingsToolbar,
} from "@/components/account/my-bookings";
import { ExpandedBody, ExpandedSkeleton } from "@/components/business/bookings/booking-expanded";
import { BookingsCards } from "@/components/business/bookings/bookings-list";
import { BookingsSkeleton } from "@/components/business/bookings/bookings-table";
import { PageHeading } from "@/components/business/bookings/page-heading";
import { cancelModeOf, myBookingsHref, type MyBookingRow } from "@/lib/account/bookings";
import { getMyBooking, getMyBookings } from "@/lib/account/data";
import { parseFilters, parseSelected, type SearchParams } from "@/lib/business/query";
import type { BookingFilters } from "@/lib/business/types";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.nav" });
  return { title: t("bookings"), robots: { index: false } };
}

async function Expanded({ locale, id }: { locale: Locale; id: string }) {
  return <ExpandedBody result={await getMyBooking(locale, id)} />;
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
  const result = await getMyBookings(locale, filters);
  const status = await getTranslations("web.userDashboard.bookings.statusUser");
  if (result.state === "error") return <MyBookingsError filters={filters} />;
  if (result.rows.length === 0) return <MyBookingsEmpty filters={filters} />;
  const rows = new Map(result.rows.map((row) => [row.id, row]));
  return (
    <BookingsCards
      list={result}
      filters={filters}
      expanded={expanded}
      hrefOf={myBookingsHref}
      statusLabel={(s) => status(s)}
      menu={(b) => {
        const row = rows.get(b.id) as MyBookingRow;
        return (
          <>
            {row.pay ? <PayNowButton id={b.id} code={b.code} options={row.pay} /> : null}
            <MyBookingMenu
              id={b.id}
              code={b.code}
              canCancel={row.canCancel}
              mode={cancelModeOf(row)}
            />
          </>
        );
      }}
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
 * "حجوزاتي" (design user-dashboard bookings 00-02): the user's own bookings as cards with a
 * status strip, search, the status filter, a card that expands (`?booking=`, design 01) and the
 * ⋮ menu (details, cancel). Every filter is a URL search param, so the list renders on the server.
 */
export default async function MyBookingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseFilters(query);
  const expanded = parseSelected(query);
  const t = await getTranslations("web.userDashboard.nav");

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeading title={t("bookings")} trail={[{ label: t("bookings") }]} />
      <MyBookingsToolbar filters={filters} />
      <Suspense key={myBookingsHref(filters)} fallback={<BookingsSkeleton />}>
        <Results locale={locale} filters={filters} expanded={expanded} />
      </Suspense>
    </div>
  );
}
