import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListHeader } from "@/components/business/customers/list-parts";
import { InvoiceForm } from "@/components/business/e-invoices/invoice-form";
import { today } from "@/lib/business/data";
import { eInvoicesHref } from "@/lib/business/e-invoices";
import { getInvoiceChoices } from "@/lib/business/e-invoices-data";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.eInvoices" });
  return { title: t("form.title"), robots: { index: false } };
}

/** "اضافة فاتورة" (design business-invoices 1). Guarded by the business layout. */
export default async function NewEInvoicePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.eInvoices");
  const choices = await getInvoiceChoices(locale);
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader
        title={t("form.title")}
        crumbs={[{ label: t("title"), href: eInvoicesHref }, { label: t("form.title") }]}
        back={{ href: eInvoicesHref, label: t("details.back") }}
      />
      {choices.state === "ok" ? (
        <InvoiceForm
          customers={choices.customers}
          products={choices.products}
          taxes={choices.taxes}
          today={today()}
        />
      ) : (
        <p role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {t("form.choicesError")}
        </p>
      )}
    </div>
  );
}
