import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PlanDialog } from "@/components/business/hr-records/hr-dialogs";
import {
  HrCard,
  HrDeleteDialog,
  HrError,
  HrNoticeBanner,
  HrPageHeader,
  HrToolbar,
} from "@/components/business/hr-records/hr-list";
import { PlansTable } from "@/components/business/hr-records/hr-tables";
import { exportBody } from "@/lib/business/hr-cells";
import {
  HR_COLUMNS,
  parseHrDialog,
  parseHrFilters,
  parseHrNotice,
  type HrColumn,
} from "@/lib/business/hr-records";
import { getAccountOptions, getPlans } from "@/lib/business/hr-records-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.hrPayroll.insurance" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * Social insurance plans ("التأمينات الاجتماعية", design hr-insurance): search, columns, the ⋮
 * export menu, pages, the add / edit dialog (accounts from the owner's chart of accounts) and
 * the delete dialog. Guarded by the business layout.
 */
export default async function BusinessInsurancePage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseHrFilters("insurance", query);
  const notice = parseHrNotice(query);
  const dialog = parseHrDialog("insurance", query);
  const t = await getTranslations("web.business");
  const editing = dialog?.type === "add" || dialog?.type === "edit";
  const [result, accounts] = await Promise.all([
    getPlans(locale, filters),
    editing ? getAccountOptions(locale) : Promise.resolve([]),
  ]);
  const editRow =
    dialog?.type === "edit" && result.state === "ok"
      ? (result.rows.find((row) => row.id === dialog.id) ?? null)
      : null;
  const columns = (HR_COLUMNS.insurance as readonly HrColumn[]).filter(
    (c) => !filters.hide.includes(c),
  );
  const exportData =
    result.state === "ok"
      ? {
          head: columns.map((c) => t(`hrPayroll.insurance.columns.${c}`)),
          body: exportBody("insurance", result.rows, columns, {
            currency: t("currencyShort"),
            reason: (reason) => reason,
          }),
          fileName: t("hrPayroll.insurance.fileName"),
        }
      : undefined;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <HrPageHeader kind="insurance" />
      {notice ? <HrNoticeBanner kind="insurance" notice={notice} /> : null}
      <HrToolbar
        kind="insurance"
        filters={filters}
        addLabel={t("hrPayroll.insurance.add")}
        exportData={exportData}
      />
      {result.state === "error" ? (
        <HrError kind="insurance" filters={filters} />
      ) : (
        <HrCard
          kind="insurance"
          list={result}
          filters={filters}
          addLabel={t("hrPayroll.insurance.add")}
        >
          <PlansTable rows={result.rows} filters={filters} />
        </HrCard>
      )}
      {dialog?.type === "add" ? (
        <PlanDialog filters={filters} row={null} accounts={accounts} />
      ) : null}
      {editRow ? <PlanDialog filters={filters} row={editRow} accounts={accounts} /> : null}
      {dialog?.type === "delete" ? (
        <HrDeleteDialog kind="insurance" id={dialog.id} filters={filters} />
      ) : null}
    </div>
  );
}
