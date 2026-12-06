import "@/components/bookings/booking-print.css";
import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BookingDetailsPage } from "@/components/bookings/booking-details";
import { PageHeading } from "@/components/bookings/page-heading";
import { PrintButton } from "@/components/bookings/print-button";
import { routes } from "@/components/shell/nav";
import { Link } from "@/i18n/navigation";
import { getBookingFull } from "@/lib/bookings/data";
import { bookingHref } from "@/lib/bookings/query";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "admin.bookings.page" });
  const result = await getBookingFull(locale, id);
  return {
    title: result.state === "ok" ? t("metaTitle", { code: result.booking.code }) : t("title"),
  };
}

/**
 * One booking (design admin-bookings-4), printable: the print button prints the card only
 * (booking-print.css). The design's "edit" button is not here: the admin has no edit route.
 */
export default async function BookingPage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("admin.bookings");
  const result = await getBookingFull(locale, id);
  if (result.state === "not_found") notFound();

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeading
        title={t("title")}
        trail={[{ label: t("title"), href: routes.bookings }, { label: t("page.title") }]}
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
            href={bookingHref(id)}
            className="mt-2 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
          >
            {t("page.retry")}
          </Link>
        </section>
      )}
    </div>
  );
}
