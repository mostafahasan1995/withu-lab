import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductDetailsDialog } from "@/components/business/products/product-details";
import { ProductDeleteDialog, ProductDialog } from "@/components/business/products/product-dialog";
import {
  ProductsCard,
  ProductsError,
  ProductsNoticeBar,
  ProductsToolbar,
} from "@/components/business/products/product-list";
import { PageHeader } from "@/components/business/purchases/list-parts";
import {
  parseProductDialog,
  parseProductFilters,
  parseProductNotice,
} from "@/lib/business/products";
import { getProduct, getProductChoices, getProducts } from "@/lib/business/products-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.productList" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's products ("المنتجات", QA B18; no design: the look of the product settings lists):
 * search, columns, the table, pages and the add / edit / delete dialogs. Every choice is a URL
 * search param (src/lib/business/products.ts). Guarded by the business layout.
 */
export default async function ProductsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseProductFilters(query);
  const notice = parseProductNotice(query);
  const dialog = parseProductDialog(query);
  const t = await getTranslations("web.business.productList");
  const tb = await getTranslations("web.business");
  const editing = dialog?.type === "edit";
  const viewing = dialog?.type === "view";
  const open = dialog?.type === "add" || editing;
  const [result, choices] = await Promise.all([
    getProducts(locale, filters),
    open ? getProductChoices(locale) : null,
  ]);
  const rowOf = (id: string) =>
    (result.state === "ok" ? result.rows.find((row) => row.id === id) : undefined) ?? null;
  // Edit reads the full product (the list row carries no combined-product components), falling back
  // to the shown page's row if the lookup fails.
  const edited = editing ? ((await getProduct(locale, dialog.id)) ?? rowOf(dialog.id)) : null;
  // The details modal needs the full product (purchase unit, account, tax names), so always read it.
  const viewed = viewing ? await getProduct(locale, dialog.id) : null;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-page="products">
      <PageHeader title={t("title")} />
      {notice ? <ProductsNoticeBar notice={notice} filters={filters} /> : null}
      <ProductsToolbar filters={filters} />
      {result.state === "error" ? (
        <ProductsError filters={filters} />
      ) : (
        <ProductsCard list={result} filters={filters} />
      )}
      {open ? (
        <ProductDialog filters={filters} editing={editing} row={edited} choices={choices} />
      ) : null}
      {viewing ? (
        <ProductDetailsDialog row={viewed} filters={filters} currency={tb("currencyShort")} />
      ) : null}
      {dialog?.type === "delete" ? <ProductDeleteDialog id={dialog.id} filters={filters} /> : null}
    </div>
  );
}
