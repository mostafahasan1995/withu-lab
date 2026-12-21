import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FailureBox } from "@/components/business/purchases/form-fields";
import { PageHeader } from "@/components/business/purchases/list-parts";
import { StockingForm } from "@/components/business/inventory-stocking/stocking-form";
import { STOCKING_PATH } from "@/lib/business/stocking";
import { getStockingLookups } from "@/lib/business/stocking-data";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.stocking.form" });
  return { title: t("newTitle"), robots: { index: false } };
}

/** Create a stock count (design A28 01): POST business/ERP/Inventory/stocking (multipart). */
export default async function NewStockingPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.stocking");
  const lookups = await getStockingLookups(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeader title={t("form.newTitle")} parent={{ label: t("parent"), href: STOCKING_PATH }} />
      {lookups ? (
        <StockingForm lookups={lookups} back={STOCKING_PATH} cancelHref={STOCKING_PATH} />
      ) : (
        <FailureBox title={t("form.failure.lookups")} />
      )}
    </div>
  );
}
