import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/business/purchases/list-parts";
import {
  StockingCard,
  StockingDeleteDialog,
  StockingError,
  StockingNoticeBar,
  StockingToolbar,
} from "@/components/business/inventory-stocking/stocking-list";
import {
  parseStockingDelete,
  parseStockingFilters,
  parseStockingNotice,
} from "@/lib/business/stocking";
import { getStockings } from "@/lib/business/stocking-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.stocking" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's stock counts (design A28 00): search, status filter, columns, add, the ⋮ menu
 * (view / delete), the delete dialog (`?delete=<id>`) and pages. Guarded by the business layout.
 */
export default async function StockingPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseStockingFilters(query);
  const notice = parseStockingNotice(query);
  const deleting = parseStockingDelete(query);
  const t = await getTranslations("web.business.stocking");
  const result = await getStockings(locale, filters);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeader title={t("title")} />
      {notice ? <StockingNoticeBar notice={notice} filters={filters} /> : null}
      <StockingToolbar filters={filters} />
      {result.state === "error" ? (
        <StockingError filters={filters} />
      ) : (
        <StockingCard list={result} filters={filters} />
      )}
      {deleting ? <StockingDeleteDialog id={deleting} filters={filters} /> : null}
    </div>
  );
}
