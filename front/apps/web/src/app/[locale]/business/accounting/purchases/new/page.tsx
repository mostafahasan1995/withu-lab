import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FailureBox } from "@/components/business/purchases/form-fields";
import { InvoiceForm } from "@/components/business/purchases/invoice-form";
import { PageHeader } from "@/components/business/purchases/list-parts";
import { PURCHASES_PATH } from "@/lib/business/purchases";
import { getPurchaseLookups } from "@/lib/business/purchases-data";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.purchases.form" });
  return { title: t("newTitle"), robots: { index: false } };
}

/** Add a purchase invoice (design business-purchases 03): POST accountingInvoice/purchases. */
export default async function NewPurchasePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.purchases");
  const lookups = await getPurchaseLookups(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeader
        title={t("form.newTitle")}
        parent={{ label: t("parent"), href: PURCHASES_PATH }}
      />
      {lookups ? (
        <InvoiceForm
          kind="purchases"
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
