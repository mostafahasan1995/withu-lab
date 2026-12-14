import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListError, ListHeader } from "@/components/business/customers/list-parts";
import {
  WarehouseInfo,
  WarehouseInvoices,
  WarehouseProducts,
  WarehouseTabs,
} from "@/components/business/warehouses/warehouse-details";
import type { SearchParams } from "@/lib/business/query";
import { parseWarehouseTab, warehouseHref, warehousesHref } from "@/lib/business/warehouses";
import {
  getWarehouse,
  getWarehouseInvoices,
  getWarehousePurchases,
} from "@/lib/business/warehouses-data";

type Props = {
  params: Promise<{ locale: string; warehouseId: string }>;
  searchParams: Promise<SearchParams>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.warehouses.details" });
  return { title: t("meta"), robots: { index: false } };
}

/**
 * One warehouse (the list's "تفاصيل", "المنتجات" and "الفواتير"): its details, its products
 * (`?tab=products`, default), or the sales e-invoices and purchase invoices with them
 * (`?tab=invoices`, pages `page` and `ppage`).
 */
export default async function BusinessWarehousePage({ params, searchParams }: Props) {
  const { locale, warehouseId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const { tab, page, ppage } = parseWarehouseTab(await searchParams);
  const t = await getTranslations("web.business.warehouses");
  const invoicesTab = tab === "invoices";
  const [result, sales, purchases] = await Promise.all([
    getWarehouse(locale, warehouseId),
    invoicesTab ? getWarehouseInvoices(locale, warehouseId, page) : null,
    invoicesTab ? getWarehousePurchases(locale, warehouseId, ppage) : null,
  ]);
  if (result.state === "not_found") notFound();

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader
        title={result.state === "ok" ? result.warehouse.record.name : t("details.title")}
        back={{ href: warehousesHref, label: t("details.back") }}
        crumbs={[{ label: t("title"), href: warehousesHref }, { label: t("details.title") }]}
      />
      {result.state === "ok" ? (
        <>
          <WarehouseInfo warehouse={result.warehouse} />
          <WarehouseTabs id={warehouseId} tab={tab} />
          {/* Re-mounted per tab, so the new tab's content fades in. */}
          <div key={tab} className="tab-panel flex flex-col gap-6" data-tab-panel>
            {sales && purchases ? (
              <WarehouseInvoices
                id={warehouseId}
                sales={sales}
                purchases={purchases}
                page={page}
                ppage={ppage}
              />
            ) : (
              <WarehouseProducts warehouse={result.warehouse} page={page} />
            )}
          </div>
        </>
      ) : (
        <ListError
          title={t("details.error")}
          retryHref={warehouseHref(warehouseId, tab, page, ppage)}
        />
      )}
    </div>
  );
}
