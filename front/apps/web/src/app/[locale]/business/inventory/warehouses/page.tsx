import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListHeader } from "@/components/business/customers/list-parts";
import { WarehouseDialog } from "@/components/business/warehouses/warehouse-dialog";
import {
  WarehouseDeleteDialog,
  WarehousesCard,
  WarehousesError,
  WarehousesNotice,
  WarehousesToolbar,
} from "@/components/business/warehouses/warehouses-list";
import type { SearchParams } from "@/lib/business/query";
import {
  parseWarehouseDialog,
  parseWarehouseFilters,
  parseWarehouseNotice,
} from "@/lib/business/warehouses";
import { getCityOptions, getWarehouse, getWarehouses } from "@/lib/business/warehouses-data";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.warehouses" });
  return { title: t("meta"), robots: { index: false } };
}

/**
 * The owner's warehouses (design business-warehouses 00): search, columns, pages, the
 * "Products" / "Invoices" buttons, and the add / edit / delete dialogs (01-03). Every choice
 * is a URL search param (see src/lib/business/warehouses.ts). Guarded by the business layout.
 */
export default async function BusinessWarehousesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseWarehouseFilters(query);
  const notice = parseWarehouseNotice(query);
  const dialog = parseWarehouseDialog(query);
  const t = await getTranslations("web.business.warehouses");
  const formOpen = dialog?.type === "add" || dialog?.type === "edit";
  const [result, editing, cities] = await Promise.all([
    getWarehouses(locale, filters),
    dialog?.type === "edit" ? getWarehouse(locale, dialog.id) : null,
    formOpen ? getCityOptions(locale) : [],
  ]);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader title={t("title")} crumbs={[{ label: t("title") }]} />
      {notice ? <WarehousesNotice notice={notice} /> : null}
      {editing && editing.state !== "ok" ? <WarehousesNotice notice="not_found" /> : null}
      <WarehousesToolbar filters={filters} />
      {result.state === "error" ? (
        <WarehousesError filters={filters} />
      ) : (
        <WarehousesCard list={result} filters={filters} />
      )}
      {dialog?.type === "add" ? (
        <WarehouseDialog filters={filters} record={null} cities={cities} />
      ) : null}
      {editing?.state === "ok" ? (
        <WarehouseDialog filters={filters} record={editing.warehouse.record} cities={cities} />
      ) : null}
      {dialog?.type === "delete" ? (
        <WarehouseDeleteDialog id={dialog.id} filters={filters} />
      ) : null}
    </div>
  );
}
