import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListHeader } from "@/components/business/customers/list-parts";
import { InvoiceDetails } from "@/components/business/e-invoices/invoice-details";
import { InvoiceNoticeBanner } from "@/components/business/e-invoices/invoice-list";
import { eInvoicesHref } from "@/lib/business/e-invoices";
import { getInvoice } from "@/lib/business/e-invoices-data";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.eInvoices" });
  return { title: t("details.title"), robots: { index: false } };
}

/** One invoice ("تفاصيل" in the row menu; no design screen): header, customer, lines, totals. */
export default async function BusinessEInvoicePage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.eInvoices");
  const result = await getInvoice(locale, id);
  const title =
    result.state === "ok" && result.invoice.number
      ? t("details.titleNumber", { number: result.invoice.number })
      : t("details.title");
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader
        title={title}
        crumbs={[{ label: t("title"), href: eInvoicesHref }, { label: t("details.title") }]}
        back={{ href: eInvoicesHref, label: t("details.back") }}
      />
      {result.state === "ok" ? (
        <InvoiceDetails invoice={result.invoice} />
      ) : result.state === "not_found" ? (
        <InvoiceNoticeBanner notice="not_found" />
      ) : (
        <p role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {t("error")}
        </p>
      )}
    </div>
  );
}
