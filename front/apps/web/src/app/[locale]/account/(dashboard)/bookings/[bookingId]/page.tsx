import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MyBookingPayment } from "@/components/account/my-booking-payment";
import { BookingDetailsPage } from "@/components/business/bookings/booking-details";
import { PageHeading } from "@/components/business/bookings/page-heading";
import { PrintButton } from "@/components/business/bookings/print-button";
import { Link } from "@/i18n/navigation";
import { accountRoutes, myBookingHref } from "@/lib/account/routes";
import { getResultBooking } from "@/lib/stays/checkout-data";

type Props = { params: Promise<{ locale: string; bookingId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, bookingId } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.bookings.page" });
  const result = await getResultBooking(locale, bookingId);
  return {
    title: result.state === "ok" ? t("metaTitle", { code: result.booking.code }) : t("title"),
    robots: { index: false },
  };
}

/**
 * One of the user's bookings (design user-dashboard bookings 03), printable: the lessor, the
 * guest, the unit and its dates, the rent lines, the money summary and the lessor's terms; above
 * it "ادفع الآن" while it waits for its payment, or what was paid and what is left. The lessor's
 * private notes are not shown. Another user's booking is not found (the backend answers 404).
 */
export default async function MyBookingPage({ params }: Props) {
  const { locale, bookingId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.userDashboard.bookings");
  const tn = await getTranslations("web.userDashboard.nav");
  const status = await getTranslations("web.userDashboard.bookings.statusUser");
  const result = await getResultBooking(locale, bookingId);
  if (result.state === "not_found") notFound();

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeading
        title={tn("bookings")}
        trail={[
          { label: tn("bookings"), href: accountRoutes.bookings },
          { label: t("page.title") },
        ]}
        actions={result.state === "ok" ? <PrintButton label={t("page.print")} /> : null}
      />
      {result.state === "ok" ? (
        <>
          <MyBookingPayment booking={result.booking} />
          <BookingDetailsPage
            booking={{ ...result.booking, notes: [] }}
            statusLabel={status(result.booking.status)}
          />
        </>
      ) : (
        <section
          role="alert"
          data-state="error"
          className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
        >
          <p className="font-bold text-destructive">{t("page.error")}</p>
          <Link
            href={myBookingHref(bookingId)}
            className="mt-2 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
          >
            {t("error.retry")}
          </Link>
        </section>
      )}
    </div>
  );
}
