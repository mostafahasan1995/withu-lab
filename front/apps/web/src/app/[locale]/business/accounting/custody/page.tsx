import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CustodyPage } from "@/components/business/entries-custody/custody-page";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.entriesCustody.custody" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's custody list (design business-custody): search, columns, pages, print / Excel /
 * copy, the add dialog (`?add=1`) and a details link per row. Guarded by the business layout.
 */
export default async function BusinessCustodyPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  return <CustodyPage locale={locale} query={await searchParams} />;
}
