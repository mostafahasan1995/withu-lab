import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListHeader } from "@/components/business/customers/list-parts";
import {
  InvoiceCard,
  InvoiceError,
  InvoiceNoticeBanner,
  InvoiceToolbar,
} from "@/components/business/e-invoices/invoice-list";
import { PayDialog } from "@/components/business/e-invoices/pay-dialog";
import { today } from "@/lib/business/data";
import {
  invoiceListHref,
  parseInvoiceFilters,
  parseInvoiceNotice,
  parsePayDialog,
} from "@/lib/business/e-invoices";
import { getInvoice, getInvoices, getPayDetails } from "@/lib/business/e-invoices-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.eInvoices" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's sales e-invoices (design business-invoices 0): search, columns, pages, the row
 * menu (details, record a payment) and the payment dialog (`?pay=<id>`). Guarded by the
 * business layout.
 */
export default async function BusinessEInvoicesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseInvoiceFilters(query);
  const notice = parseInvoiceNotice(query);
  const payId = parsePayDialog(query);
  const t = await getTranslations("web.business.eInvoices");
  const [result, pay, paying] = await Promise.all([
    getInvoices(locale, filters),
    payId ? getPayDetails(locale, payId) : null,
    payId ? getInvoice(locale, payId) : null,
  ]);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader title={t("title")} crumbs={[{ label: t("title") }]} />
      {notice ? <InvoiceNoticeBanner notice={notice} /> : null}
      {pay && pay.state !== "ok" ? <InvoiceNoticeBanner notice="not_found" /> : null}
      <InvoiceToolbar filters={filters} />
      {result.state === "error" ? (
        <InvoiceError filters={filters} />
      ) : (
        <InvoiceCard list={result} filters={filters} />
      )}
      {payId && pay?.state === "ok" ? (
        <PayDialog
          id={payId}
          number={paying?.state === "ok" ? paying.invoice.number : null}
          details={pay.details}
          today={today()}
          closeHref={invoiceListHref(filters)}
        />
      ) : null}
    </div>
  );
}
