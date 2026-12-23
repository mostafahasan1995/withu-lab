import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { StatementView } from "@/components/business/account-statement/statement-view";
import { parseStatementFilters } from "@/lib/business/account-statement";
import { getAccountStatement } from "@/lib/business/account-statement-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.accountStatement" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's account statement ("كشف الحسابات", design A15): a read-only report with four summary
 * tiles, a filters + export toolbar and a table with a totals row. Every choice is a URL search
 * param (src/lib/business/account-statement.ts). Guarded by the business layout.
 *
 * The single search box matches a phone OR a booking number: the backend compares each exactly, so
 * if the text is a Saudi mobile it is sent as `phone` (normalised to the stored `9665…` form),
 * otherwise as `unique_reservation` (see `statementSearchParams`).
 */
export default async function AccountStatementPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const filters = parseStatementFilters(await searchParams);
  const result = await getAccountStatement(locale, filters);
  return <StatementView result={result} filters={filters} />;
}
