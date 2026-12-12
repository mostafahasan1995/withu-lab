import { cn } from "@withu/ui";
import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BookingResult } from "@/components/checkout/booking-result";
import { ResultMissing } from "@/components/checkout/result-missing";
import { siteContainer } from "@/components/site/container";
import { loginHref } from "@/lib/login-routes";
import {
  failureReasonOf,
  resultStateOf,
  retryChoiceOf,
  type PaymentState,
} from "@/lib/stays/checkout";
import { getPaymentState, getResultBooking } from "@/lib/stays/checkout-data";
import { viewerToken } from "@/lib/stays/stay-data";

type Query = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Query> };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.bookingResult.meta" });
  return { title: t("payment"), robots: { index: false } };
}

/**
 * Where the payment provider sends the guest back (/[locale]/booking/payment?reservation_id=
 * &payment_id=&choice=, the return URL of `add` / `complete`): pending while the provider has not
 * confirmed (the page renders again every few seconds), success once the booking is confirmed,
 * failed (try again with the same choice) or cancelled. Only the user's own booking is shown.
 */
export default async function PaymentResultPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const reservationId = one(query.reservation_id);
  const paymentId = one(query.payment_id);
  if (!(await viewerToken())) {
    const next = new URLSearchParams({ reservation_id: reservationId, payment_id: paymentId });
    if (one(query.choice)) next.set("choice", one(query.choice));
    redirect(loginHref(locale, "user", `/${locale}/booking/payment?${next.toString()}`));
  }
  const [read, paid] = await Promise.all([
    getResultBooking(locale, reservationId),
    paymentId ? getPaymentState(locale, paymentId) : Promise.resolve("missing" as const),
  ]);
  if (read.state !== "ok") {
    return (
      <main className={cn(siteContainer, "flex-1 py-16")}>
        <ResultMissing state={read.state} />
      </main>
    );
  }
  const booking = read.booking;
  // A payment of another booking is not this page's.
  const payment: PaymentState | null = typeof paid === "object" ? paid : null;
  const state =
    booking.status === "pending"
      ? "requested"
      : paid === "error" && booking.status === "payment_pending"
        ? "pending"
        : resultStateOf(booking, payment);
  return (
    <main className={cn(siteContainer, "flex-1 py-10 sm:py-16")}>
      <BookingResult
        view={state}
        booking={booking}
        retry={retryChoiceOf(one(query.choice) || null, payment, booking)}
        reason={payment ? failureReasonOf(payment.failureReason) : null}
      />
    </main>
  );
}
