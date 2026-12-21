import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HrAdjustPage } from "@/components/business/hr-adjustments/hr-page";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.hrAdjustments.deductions" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's employee deductions (design hr-deductions): search, columns, pages, print / Excel / copy, and the add / edit /
 * delete dialogs. Guarded by the business layout.
 */
export default async function BusinessDeductionsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  return <HrAdjustPage kind="deductions" locale={locale} query={await searchParams} />;
}
