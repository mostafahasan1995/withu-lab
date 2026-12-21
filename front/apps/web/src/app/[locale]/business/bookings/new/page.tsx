import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BookingForm } from "@/components/business/bookings/new/booking-form";
import { PageHeading } from "@/components/business/bookings/page-heading";
import { ChevronEndIcon } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import { getBookingFormData } from "@/lib/business/bookings-backend";
import { businessRoutes } from "@/lib/business/routes";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.bookings.form" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner books one of their units for a customer at the reception (designs 05-07). The
 * units, payment methods and contract templates are read here; the form quotes and saves with
 * server actions (src/lib/business/bookings-actions.ts). Guarded by ../../layout.tsx.
 */
export default async function NewBookingPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.bookings");
  const data = await getBookingFormData(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeading
        title={t("form.title")}
        trail={[{ label: t("title"), href: businessRoutes.bookings }, { label: t("form.title") }]}
        back={
          <Link
            href={businessRoutes.bookings}
            aria-label={t("form.backToList")}
            className="flex size-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent"
          >
            {/* Back points to the start (right in Arabic), a chevron like the design. */}
            <ChevronEndIcon className="size-4 rotate-180 rtl:rotate-0" />
          </Link>
        }
      />
      {data ? (
        <BookingForm data={data} />
      ) : (
        <section
          role="alert"
          data-state="error"
          className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
        >
          <p className="font-bold text-destructive">{t("form.loadError")}</p>
          <Link
            href={`${businessRoutes.bookings}/new`}
            className="mt-2 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
          >
            {t("error.retry")}
          </Link>
        </section>
      )}
    </div>
  );
}
