import type { Locale } from "@withu/i18n";
import type { HrAdjustRow } from "@/lib/business/hr-adjustment-rows";
import {
  parseHrAdjustDialog,
  parseHrAdjustFilters,
  parseHrAdjustNotice,
  type HrAdjustKind,
  type HrAdjustResult,
} from "@/lib/business/hr-adjustments";
import {
  getAdvances,
  getBonuses,
  getDeductions,
  getEmployeeOptions,
} from "@/lib/business/hr-adjustments-data";
import type { SearchParams } from "@/lib/business/query";
import { HrAdjustDialog } from "./hr-dialogs";
import { HrDeleteDialog, HrError, HrNoticeBanner, HrPageHeader, HrToolbar } from "./hr-list";
import { HrAdjustList } from "./hr-tables";

const readers: Record<
  HrAdjustKind,
  (
    locale: Locale,
    f: ReturnType<typeof parseHrAdjustFilters>,
  ) => Promise<HrAdjustResult<HrAdjustRow>>
> = { bonuses: getBonuses, deductions: getDeductions, advances: getAdvances };

/**
 * One pay-adjustment list page (bonuses, deductions or advances): title, notice, toolbar, the
 * list card and the dialog of the URL. Every choice is a URL search param (see
 * src/lib/business/hr-adjustments.ts). Guarded by the business layout.
 */
export async function HrAdjustPage({
  kind,
  locale,
  query,
}: {
  kind: HrAdjustKind;
  locale: Locale;
  query: SearchParams;
}) {
  const filters = parseHrAdjustFilters(kind, query);
  const notice = parseHrAdjustNotice(query);
  const dialog = parseHrAdjustDialog(query);
  const needsEmployees = dialog?.type === "add" || dialog?.type === "edit";
  const [result, employees] = await Promise.all([
    readers[kind](locale, filters),
    needsEmployees ? getEmployeeOptions(locale) : Promise.resolve([]),
  ]);
  const editRow =
    dialog?.type === "edit" && result.state === "ok"
      ? (result.rows.find((row) => row.id === dialog.id) ?? null)
      : null;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-hr-page={kind}>
      <HrPageHeader kind={kind} />
      {notice ? <HrNoticeBanner kind={kind} notice={notice} /> : null}
      {result.state === "error" ? (
        <>
          <HrToolbar kind={kind} filters={filters} exportTable={null} />
          <HrError kind={kind} filters={filters} />
        </>
      ) : (
        <HrAdjustList kind={kind} list={result} filters={filters} />
      )}
      {dialog?.type === "add" ? (
        <HrAdjustDialog kind={kind} filters={filters} row={null} employees={employees} />
      ) : null}
      {editRow ? (
        <HrAdjustDialog
          kind={kind}
          filters={filters}
          row={editRow as never}
          employees={employees}
        />
      ) : null}
      {dialog?.type === "delete" ? (
        <HrDeleteDialog kind={kind} id={dialog.id} filters={filters} />
      ) : null}
    </div>
  );
}
