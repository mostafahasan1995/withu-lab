import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/business/purchases/list-parts";
import { SupplierDialog } from "@/components/business/suppliers/supplier-dialog";
import {
  SupplierDeleteDialog,
  SuppliersCard,
  SuppliersError,
  SuppliersNotice,
  SuppliersToolbar,
} from "@/components/business/suppliers/suppliers-list";
import type { SearchParams } from "@/lib/business/query";
import {
  parseSupplierDialog,
  parseSupplierFilters,
  parseSupplierNotice,
} from "@/lib/business/suppliers";
import { getSupplier, getSuppliers } from "@/lib/business/suppliers-data";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.suppliers" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's suppliers (design business-suppliers): search, columns, add / edit dialog, the ⋮
 * menu, row and bulk delete. Every choice is a URL search param (src/lib/business/suppliers.ts).
 * Guarded by the business layout.
 */
export default async function SuppliersPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseSupplierFilters(query);
  const notice = parseSupplierNotice(query);
  const dialog = parseSupplierDialog(query);
  const t = await getTranslations("web.business.suppliers");
  const result = await getSuppliers(locale, filters);
  const editing = dialog?.type === "edit";
  // The row being edited is usually on the shown page; otherwise it is looked up.
  const edited = editing
    ? ((result.state === "ok" ? result.rows.find((row) => row.id === dialog.id) : undefined) ??
      (await getSupplier(locale, dialog.id)))
    : null;

  return (
    <div className="group/suppliers mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeader title={t("title")} />
      {notice ? <SuppliersNotice notice={notice} filters={filters} /> : null}
      <SuppliersToolbar filters={filters} rows={result.state === "ok" ? result.rows : []} />
      {result.state === "error" ? (
        <SuppliersError filters={filters} />
      ) : (
        <SuppliersCard list={result} filters={filters} />
      )}
      {dialog?.type === "add" || editing ? (
        <SupplierDialog filters={filters} editing={editing} row={edited} />
      ) : null}
      {dialog?.type === "delete" ? (
        <SupplierDeleteDialog ids={dialog.ids} filters={filters} />
      ) : null}
    </div>
  );
}
