import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  StockingDetailsView,
  StockingProblem,
} from "@/components/business/inventory-stocking/stocking-details";
import { PageHeader } from "@/components/business/purchases/list-parts";
import { getAccountOptions } from "@/lib/business/hr-records-data";
import { STOCKING_PATH } from "@/lib/business/stocking";
import { getStocking } from "@/lib/business/stocking-data";

type Props = { params: Promise<{ locale: string; stockingId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.stocking.details" });
  return { title: t("title"), robots: { index: false } };
}

/** One stock count of the owner (design A28 02): details, products and the "اعتماد" button. */
export default async function StockingDetailPage({ params }: Props) {
  const { locale, stockingId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.stocking");
  const [result, accounts] = await Promise.all([
    getStocking(locale, stockingId),
    getAccountOptions(locale),
  ]);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeader title={t("details.title")} parent={{ label: t("parent"), href: STOCKING_PATH }} />
      {result.state === "ok" ? (
        <StockingDetailsView stocking={result.stocking} accounts={accounts} back={STOCKING_PATH} />
      ) : (
        <StockingProblem state={result.state} id={stockingId} />
      )}
    </div>
  );
}
