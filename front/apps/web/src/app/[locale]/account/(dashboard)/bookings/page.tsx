import { isLocale, type Locale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { MyBookingMenu } from "@/components/account/my-booking-menu";
import { PayNowButton } from "@/components/account/pay-now";
import { PaymentResultWindow } from "@/components/account/payment-result-window";
import { ReviewStayButton } from "@/components/account/review-stay";
import {
  MyBookingsEmpty,
  MyBookingsError,
  MyBookingsToolbar,
} from "@/components/account/my-bookings";
import { PaymentDueBanner } from "@/components/business/bookings/booking-banners";
import { NoticeBanner } from "@/components/business/customers/list-parts";
import { ExpandedBody, ExpandedSkeleton } from "@/components/business/bookings/booking-expanded";
import { BookingsCards } from "@/components/business/bookings/bookings-list";
import { BookingsSkeleton } from "@/components/business/bookings/bookings-table";
import { PageHeading } from "@/components/business/bookings/page-heading";
import { BookingResult } from "@/components/checkout/booking-result";
import { cancelModeOf, myBookingsHref, type MyBookingRow } from "@/lib/account/bookings";
import { getMyBooking, getMyBookings } from "@/lib/account/data";
import { REVIEWED_NOTICE } from "@/lib/account/stay-review";
import { parseFilters, parseSelected, type SearchParams } from "@/lib/business/query";
import type { BookingFilters } from "@/lib/business/types";
import { failureReasonOf, resultViewOf, retryChoiceOf } from "@/lib/stays/checkout";
import { getPaymentState, getResultBooking } from "@/lib/stays/checkout-data";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.nav" });
  return { title: t("bookings"), robots: { index: false } };
}

async function Expanded({ locale, id }: { locale: Locale; id: string }) {
  return <ExpandedBody result={await getMyBooking(locale, id)} side="guest" />;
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
  const due = await getTranslations("web.userDashboard.bookings.due");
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
      // «قيّم إقامتك» (design A07): a finished booking not reviewed yet, next to its price.
      lead={(b) => {
        const row = rows.get(b.id) as MyBookingRow;
        return row.canReview ? (
          <ReviewStayButton
            id={b.id}
            code={b.code}
            unit={row.reviewUnit}
            doneHref={myBookingsHref(filters, { notice: REVIEWED_NOTICE })}
          />
        ) : null;
      }}
      menu={(b) => {
        const row = rows.get(b.id) as MyBookingRow;
        return (
          <>
            {row.pay ? (
              <PayNowButton id={b.id} code={b.code} options={row.pay} unit={row.unitCard} />
            ) : null}
            <MyBookingMenu
              id={b.id}
              code={b.code}
              canCancel={row.canCancel}
              mode={cancelModeOf(row)}
            />
          </>
        );
      }}
      // Waiting for the payment (design 00): what to do, and the time left by the server's clock.
      notice={(b) => {
        const row = rows.get(b.id) as MyBookingRow;
        return row.status === "payment_pending" && typeof row.paymentDueIn === "number" ? (
          <PaymentDueBanner
            seconds={row.paymentDueIn}
            title={due(row.fromRequest ? "acceptedTitle" : "waitingTitle")}
            body={due("body")}
          />
        ) : null;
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
 * The payment result window (designs 03-05) when the provider sent the guest back here
 * (`?reservation_id=&payment_id=&choice=`, the return URL of "ادفع الآن"): confirming (read again
 * every few seconds), confirmed, or failed with "إعادة المحاولة" (back here again). Nothing for
 * another user's or an unknown booking.
 */
async function PaymentWindow({
  locale,
  query,
  closeHref,
}: {
  locale: Locale;
  query: SearchParams;
  closeHref: string;
}) {
  const reservationId = one(query.reservation_id);
  const paymentId = one(query.payment_id);
  if (!reservationId) return null;
  const [read, paid] = await Promise.all([
    getResultBooking(locale, reservationId),
    paymentId ? getPaymentState(locale, paymentId) : Promise.resolve("missing" as const),
  ]);
  if (read.state !== "ok") return null;
  const view = resultViewOf(read.booking, paid);
  if (view === "requested") return null;
  const payment = typeof paid === "object" ? paid : null;
  return (
    <PaymentResultWindow closeHref={closeHref} labelledBy="payment-result-title">
      <BookingResult
        view={view}
        booking={read.booking}
        retry={retryChoiceOf(one(query.choice) || null, payment, read.booking)}
        reason={payment ? failureReasonOf(payment.failureReason) : null}
        back="bookings"
        headingId="payment-result-title"
      />
    </PaymentResultWindow>
  );
}

/**
 * "حجوزاتي" (design user-dashboard bookings 00-02): the user's own bookings as cards with a
 * status strip, search, the status filter, a card that expands (`?booking=`, design 01) and the
 * ⋮ menu (details, cancel). Every filter is a URL search param, so the list renders on the server.
 * A booking waiting for its payment shows "ادفع الآن" and its countdown; the payment's result
 * opens here in a window.
 */
export default async function MyBookingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseFilters(query);
  const expanded = parseSelected(query);
  const t = await getTranslations("web.userDashboard.nav");
  const review = await getTranslations("web.userDashboard.bookings.review");

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeading title={t("bookings")} trail={[{ label: t("bookings") }]} />
      {one(query.notice) === REVIEWED_NOTICE ? (
        <NoticeBanner notice={REVIEWED_NOTICE} failed={false} text={review("sent")} />
      ) : null}
      <MyBookingsToolbar filters={filters} />
      <Suspense key={myBookingsHref(filters)} fallback={<BookingsSkeleton />}>
        <Results locale={locale} filters={filters} expanded={expanded} />
      </Suspense>
      <Suspense fallback={null}>
        <PaymentWindow
          locale={locale}
          query={query}
          closeHref={myBookingsHref(filters, { booking: expanded })}
        />
      </Suspense>
    </div>
  );
}
