import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { InvoiceProblem } from "@/components/business/purchases/invoice-details";
import { FailureBox } from "@/components/business/purchases/form-fields";
import { InvoiceForm } from "@/components/business/purchases/invoice-form";
import { PageHeader } from "@/components/business/purchases/list-parts";
import {
  PURCHASES_PATH,
  draftOfInvoice,
  editInvoicePath,
  isEditable,
} from "@/lib/business/purchases";
import { getInvoice, getPurchaseLookups } from "@/lib/business/purchases-data";

type Props = { params: Promise<{ locale: string; invoiceId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.purchases.form" });
  return { title: t("editTitle"), robots: { index: false } };
}

/**
 * Edit a purchase invoice: the add page (design business-purchases 03) with the invoice's
 * values, saved with PUT accountingInvoice/purchases/:id. Only until a payment was made on it.
 */
export default async function EditPurchasePage({ params }: Props) {
  const { locale, invoiceId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.purchases");
  const [result, lookups] = await Promise.all([
    getInvoice(locale, invoiceId),
    getPurchaseLookups(locale),
  ]);
  const purchase = result.state === "ok" && result.invoice.type === "purchase";

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeader
        title={t("form.editTitle")}
        parent={{ label: t("parent"), href: PURCHASES_PATH }}
      />
      {result.state !== "ok" || !purchase ? (
        <InvoiceProblem
          state={result.state === "error" ? "error" : "not_found"}
          retryHref={editInvoicePath(invoiceId)}
        />
      ) : !isEditable(result.invoice) ? (
        <InvoiceProblem state="locked" retryHref={editInvoicePath(invoiceId)} />
      ) : lookups ? (
        <InvoiceForm
          kind="purchases"
          id={result.invoice.id}
          initial={draftOfInvoice(result.invoice)}
          lookups={lookups}
          back={PURCHASES_PATH}
          cancelHref={PURCHASES_PATH}
        />
      ) : (
        <FailureBox title={t("form.failure.lookups")} />
      )}
    </div>
  );
}
