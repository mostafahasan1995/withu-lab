import { cn } from "@withu/ui";
import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BookingResult } from "@/components/checkout/booking-result";
import { ResultMissing } from "@/components/checkout/result-missing";
import { siteContainer } from "@/components/site/container";
import { myBookingHref } from "@/lib/account/routes";
import { loginHref } from "@/lib/login-routes";
import { getResultBooking } from "@/lib/stays/checkout-data";
import { viewerToken } from "@/lib/stays/stay-data";

type Query = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Query> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.bookingResult.meta" });
  return { title: t("requested"), robots: { index: false } };
}

/**
 * "تم إرسال طلبك للمضيف" (/[locale]/booking/requested?reservation_id=): after "طلب حجز" of a unit
 * that books on request. Nothing is paid now; once the host accepts, the booking shows "ادفع الآن"
 * in My Bookings. A booking that no longer waits for the host opens its details page.
 */
export default async function RequestSentPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const raw = query.reservation_id;
  const reservationId = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  if (!(await viewerToken())) {
    const next = `/${locale}/booking/requested?reservation_id=${encodeURIComponent(reservationId)}`;
    redirect(loginHref(locale, "user", next));
  }
  const read = await getResultBooking(locale, reservationId);
  if (read.state !== "ok") {
    return (
      <main className={cn(siteContainer, "flex-1 py-16")}>
        <ResultMissing state={read.state} />
      </main>
    );
  }
  if (read.booking.status !== "pending") redirect(`/${locale}${myBookingHref(read.booking.id)}`);
  return (
    <main className={cn(siteContainer, "flex-1 py-10 sm:py-16")}>
      <BookingResult view="requested" booking={read.booking} retry="full" reason={null} />
    </main>
  );
}
