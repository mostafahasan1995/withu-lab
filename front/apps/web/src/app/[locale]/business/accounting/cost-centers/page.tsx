import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CostCenterDialog } from "@/components/business/cost-centers/cost-center-dialog";
import {
  CostCenterDeleteDialog,
  CostCentersCard,
  CostCentersError,
  CostCentersNotice,
  CostCentersToolbar,
} from "@/components/business/cost-centers/cost-centers-list";
import { PageHeader } from "@/components/business/purchases/list-parts";
import {
  parseCostCenterDialog,
  parseCostCenterFilters,
  parseCostCenterNotice,
} from "@/lib/business/cost-centers";
import { getCostCenter, getCostCenters } from "@/lib/business/cost-centers-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.costCenters" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's cost centers (design A26): search, columns, add / edit dialog, the ⋮ menu, row and
 * bulk delete. Every choice is a URL search param (src/lib/business/cost-centers.ts). Guarded by
 * the business layout.
 */
export default async function CostCentersPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseCostCenterFilters(query);
  const notice = parseCostCenterNotice(query);
  const dialog = parseCostCenterDialog(query);
  const t = await getTranslations("web.business.costCenters");
  const result = await getCostCenters(locale, filters);
  const editing = dialog?.type === "edit";
  // The row being edited is usually on the shown page; otherwise it is looked up.
  const edited = editing
    ? ((result.state === "ok" ? result.rows.find((row) => row.id === dialog.id) : undefined) ??
      (await getCostCenter(locale, dialog.id)))
    : null;

  return (
    <div className="group/cost-centers mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeader title={t("title")} />
      {notice ? <CostCentersNotice notice={notice} filters={filters} /> : null}
      <CostCentersToolbar filters={filters} rows={result.state === "ok" ? result.rows : []} />
      {result.state === "error" ? (
        <CostCentersError filters={filters} />
      ) : (
        <CostCentersCard list={result} filters={filters} />
      )}
      {dialog?.type === "add" || editing ? (
        <CostCenterDialog filters={filters} editing={editing} row={edited} />
      ) : null}
      {dialog?.type === "delete" ? (
        <CostCenterDeleteDialog ids={dialog.ids} filters={filters} />
      ) : null}
    </div>
  );
}
