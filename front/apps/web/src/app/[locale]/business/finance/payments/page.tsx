import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PaymentsPage } from "@/components/business/payments/payments-page";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.payments" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's customer payments list (design A16): search, pages and a details link per row.
 * Guarded by the business layout.
 */
export default async function BusinessPaymentsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  return <PaymentsPage locale={locale} query={await searchParams} />;
}
