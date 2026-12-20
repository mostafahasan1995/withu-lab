import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { OwnerBookingBanner } from "@/components/business/bookings/booking-banners";
import { BookingDetailsPage } from "@/components/business/bookings/booking-details";
import { PageHeading } from "@/components/business/bookings/page-heading";
import { EditBooking } from "@/components/business/bookings/edit-booking";
import { PrintButton } from "@/components/business/bookings/print-button";
import { RequestActions } from "@/components/business/bookings/request-actions";
import { Link } from "@/i18n/navigation";
import { editValuesOf, isEditable } from "@/lib/business/booking-edit";
import { getBookingFull } from "@/lib/business/data";
import { isOpenRequest } from "@/lib/business/requests";
import { businessRoutes } from "@/lib/business/routes";

type Props = { params: Promise<{ locale: string; bookingId: string }> };

/** Not cancelled and its check-out still ahead (the backend checks it again). */
const editable = (booking: Parameters<typeof isEditable>[0]) => isEditable(booking, Date.now());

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

/**
 * One booking (design "booking details v2"), printable. Guarded by ../../layout.tsx. A request
 * that waits for the owner has "قبول" / "رفض" (design A-12); a refusal or the time left to pay is
 * noted above the details.
 */
export default async function BookingPage({ params }: Props) {
  const { locale, bookingId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.bookings");
  const result = await getBookingFull(locale, bookingId);
  if (result.state === "not_found") notFound();

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeading
        title={t("title")}
        trail={[{ label: t("title"), href: businessRoutes.bookings }, { label: t("page.title") }]}
        actions={
          result.state === "ok" ? (
            <>
              {isOpenRequest(result.booking) ? (
                <RequestActions
                  className="print:hidden"
                  booking={{ ...result.booking, hourly: result.booking.rentType === "hour" }}
                />
              ) : null}
              {/* Print first (the start side), then the outline "تعديل" beside it, as designed. */}
              <PrintButton label={t("page.print")} />
              {editable(result.booking) ? (
                <EditBooking
                  id={result.booking.id}
                  start={editValuesOf(result.booking)}
                  hourly={result.booking.rentType === "hour"}
                  datesAllowed={result.booking.source === "reception"}
                />
              ) : null}
            </>
          ) : null
        }
      />
      {result.state === "ok" ? (
        <>
          <OwnerBookingBanner booking={result.booking} />
          <BookingDetailsPage booking={result.booking} />
        </>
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
