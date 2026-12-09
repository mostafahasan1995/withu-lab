import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  InvoiceDetailsView,
  InvoiceProblem,
} from "@/components/business/purchases/invoice-details";
import { PageHeader } from "@/components/business/purchases/list-parts";
import { PURCHASES_PATH, RETURNED_PATH, invoicePath } from "@/lib/business/purchases";
import { getAccountOptions } from "@/lib/business/hr-records-data";
import { getInvoice, getProductOptions } from "@/lib/business/purchases-data";

type Props = { params: Promise<{ locale: string; invoiceId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.purchases.details" });
  return { title: t("title"), robots: { index: false } };
}

/** One purchase or returned invoice of the owner, read only (GET accountingInvoice/purchases/:id). */
export default async function InvoicePage({ params }: Props) {
  const { locale, invoiceId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.purchases");
  // Names of the lines' products and accounts only (the API allows 60 calls a minute).
  const [result, products, accounts] = await Promise.all([
    getInvoice(locale, invoiceId),
    getProductOptions(locale),
    getAccountOptions(locale),
  ]);
  const returned = result.state === "ok" && result.invoice.type === "returned";
  const parentId = returned ? result.invoice.parent : null;
  const parent = parentId ? await getInvoice(locale, parentId) : null;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeader
        title={t("details.title")}
        parent={
          returned
            ? { label: t("returned.title"), href: RETURNED_PATH }
            : { label: t("parent"), href: PURCHASES_PATH }
        }
      />
      {result.state === "ok" ? (
        <InvoiceDetailsView
          invoice={result.invoice}
          parentNumber={parent?.state === "ok" ? parent.invoice.number : null}
          products={products ?? []}
          accounts={accounts}
        />
      ) : (
        <InvoiceProblem state={result.state} retryHref={invoicePath(invoiceId)} />
      )}
    </div>
  );
}
