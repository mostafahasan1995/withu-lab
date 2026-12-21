import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { RowMenu } from "@/components/business/pricing/promo-list";
import { cellOf, type CellLabels, type HrRowOf } from "@/lib/business/hr-cells";
import {
  HR_COLUMNS,
  hrHref,
  type HrColumn,
  type HrFilters,
  type HrKind,
} from "@/lib/business/hr-records";
import type { BenefitReason } from "@/lib/business/hr-records-rows";
import { bodyCell, headCell } from "./hr-list";

/**
 * The tables of the HR record lists. Every cell's text comes from src/lib/business/hr-cells.ts
 * (the same text the ⋮ export copies). Hidden columns (`?hide=`) are left out.
 */

const NS = "web.business.hrPayroll";

/** Columns shown in bold dark text (names and amounts), like the design. */
const STRONG = new Set<HrColumn>([
  "employee",
  "duration",
  "salary",
  "transport",
  "housing",
  "commission",
  "delayAmount",
  "overtimeAmount",
  "rewards",
  "discounts",
  "socialInsurance",
  "advances",
  "pledges",
  "net",
  "reason",
  "amount",
  "note",
  "name",
  "employeeShare",
  "companyShare",
  "deductionsAccount",
  "expensesAccount",
]);
/** Latin values kept in `dir="ltr"` inside the RTL table. */
const LTR = new Set<HrColumn>([
  "date",
  "entry",
  "exit",
  "duration",
  "salary",
  "transport",
  "housing",
  "commission",
  "delayTime",
  "delayAmount",
  "workHours",
  "overtime",
  "overtimeAmount",
  "rewards",
  "discounts",
  "socialInsurance",
  "advances",
  "pledges",
  "net",
  "number",
  "amount",
  "employeeShare",
  "companyShare",
]);

/** The cell labels of the tables and the export (currency and reason names). */
export function useCellLabels(): CellLabels {
  const t = useTranslations("web.business");
  return {
    currency: t("currencyShort"),
    reason: (reason: BenefitReason) => t(`hrPayroll.entitlements.reasons.${reason}`),
  };
}

function Table<K extends HrKind>({
  kind,
  rows,
  filters,
  idOf,
  menu,
}: {
  kind: K;
  rows: HrRowOf[K][];
  filters: HrFilters;
  idOf: (row: HrRowOf[K]) => string;
  /** Insurance: the ⋮ menu of a row (edit / delete). */
  menu?: boolean;
}) {
  const t = useTranslations(NS);
  const labels = useCellLabels();
  // The message keys of the list (a plain HrKind, not the generic one).
  const list: HrKind = kind;
  const columns = (HR_COLUMNS[kind] as readonly HrColumn[]).filter(
    (c) => !filters.hide.includes(c),
  );
  return (
    <table className="w-full min-w-full text-sm" data-hr-table={kind}>
      <thead className="border-b border-border bg-muted/40">
        <tr>
          {columns.map((column) => (
            <th key={column} scope="col" className={headCell}>
              {t(`${list}.columns.${column}`)}
            </th>
          ))}
          {menu ? (
            <th scope="col" className={cn(headCell, "w-16 print:hidden")}>
              {t("common.columns.actions")}
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {rows.map((row) => {
          const id = idOf(row);
          const text = (column: HrColumn) => cellOf(kind, row, column, labels);
          return (
            <tr key={id} data-row={id} className="hover:bg-muted/30">
              {columns.map((column) => (
                <td
                  key={column}
                  data-cell={column}
                  className={cn(
                    bodyCell,
                    STRONG.has(column) && "font-bold text-foreground",
                    column === "number" && "font-bold text-primary",
                    column === "note" && "max-w-60 truncate",
                    (column === "deductionsAccount" || column === "expensesAccount") &&
                      "max-w-52 truncate",
                  )}
                  title={
                    column === "note" ||
                    column === "deductionsAccount" ||
                    column === "expensesAccount"
                      ? text(column)
                      : undefined
                  }
                >
                  {LTR.has(column) ? <span dir="ltr">{text(column)}</span> : text(column)}
                </td>
              ))}
              {menu ? (
                <td className={cn(bodyCell, "print:hidden")}>
                  <RowMenu
                    testId={`actions-${id}`}
                    label={t("common.rowActions", { name: text("name") })}
                    editHref={hrHref(kind, filters, { dialog: { type: "edit", id } })}
                    deleteHref={hrHref(kind, filters, { dialog: { type: "delete", id } })}
                  />
                </td>
              ) : null}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export const AttendanceTable = (props: { rows: HrRowOf["attendance"][]; filters: HrFilters }) => (
  <Table kind="attendance" idOf={(row) => row.id} {...props} />
);

export const SalariesTable = (props: { rows: HrRowOf["salaries"][]; filters: HrFilters }) => (
  <Table kind="salaries" idOf={(row) => row.employeeId} {...props} />
);

export const BenefitsTable = (props: { rows: HrRowOf["entitlements"][]; filters: HrFilters }) => (
  <Table kind="entitlements" idOf={(row) => row.id} {...props} />
);

export const PlansTable = (props: { rows: HrRowOf["insurance"][]; filters: HrFilters }) => (
  <Table kind="insurance" idOf={(row) => row.id} menu {...props} />
);
