import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BookingDetailsPage } from "@/components/business/bookings/booking-details";
import { PageHeading } from "@/components/business/bookings/page-heading";
import { PrintButton } from "@/components/business/bookings/print-button";
import { Link } from "@/i18n/navigation";
import { getBookingFull } from "@/lib/business/data";
import { businessRoutes } from "@/lib/business/routes";

type Props = { params: Promise<{ locale: string; bookingId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, bookingId } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.bookings.page" });
  const result = await getBookingFull(locale, bookingId);
  return {
    title: result.state === "ok" ? t("metaTitle", { code: result.booking.code }) : t("title"),
    robots: { index: false },
  };
}

/** One booking (design 04), printable. Guarded by ../../layout.tsx. */
export default async function BookingPage({ params }: Props) {
  const { locale, bookingId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.bookings");
  const result = await getBookingFull(locale, bookingId);
  if (result.state === "not_found") notFound();

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6">
      <PageHeading
        title={t("title")}
        trail={[{ label: t("title"), href: businessRoutes.bookings }, { label: t("page.title") }]}
        actions={result.state === "ok" ? <PrintButton label={t("page.print")} /> : null}
      />
      {result.state === "ok" ? (
        <BookingDetailsPage booking={result.booking} />
      ) : (
        <section
          role="alert"
          data-state="error"
          className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
        >
          <p className="font-bold text-destructive">{t("page.error")}</p>
          <Link
            href={`${businessRoutes.bookings}/${bookingId}`}
            className="mt-2 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
          >
            {t("error.retry")}
          </Link>
        </section>
      )}
    </div>
  );
}
