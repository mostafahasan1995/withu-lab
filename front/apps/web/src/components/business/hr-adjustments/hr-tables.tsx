import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { tones } from "@/components/business/panel";
import { bodyCell, headCell, RowMenu } from "@/components/business/pricing/promo-list";
import { SelectAll } from "@/components/business/pricing/select-all";
import { bulkFormId } from "@/components/business/pricing/bulk";
import {
  advanceStatusOf,
  type AdvanceRow,
  type AdvanceStatus,
  type BonusRow,
  type DeductionRow,
  type HrAdjustRow,
} from "@/lib/business/hr-adjustment-rows";
import {
  hrAdjustHref,
  type HrAdjustColumn,
  type HrAdjustFilters,
  type HrAdjustKind,
  type HrAdjustPage,
} from "@/lib/business/hr-adjustments";
import type { ExportTable } from "./export-menu";
import { HrCard, HrToolbar } from "./hr-list";

/** One column of a list: its key (for "Columns"), the cell and the same value as text (export). */
type Column<Row> = {
  key: HrAdjustColumn;
  cell: (row: Row) => ReactNode;
  text: (row: Row) => string;
  /** Free text (names): wraps, so the table keeps inside its card. */
  wrap?: boolean;
};

const amountFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const fixedFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dash = (value: string | null) => value ?? "-";

const statusTone: Record<AdvanceStatus, string> = {
  upcoming: tones.info,
  repaying: tones.attention,
  done: tones.success,
};

/** The columns of a list, in the design's order (design 03 of each folder). */
function useColumns(kind: HrAdjustKind): Column<HrAdjustRow>[] {
  const t = useTranslations("web.business.hrAdjustments");
  // Bonuses and deductions: "10 SAR"; advances: "10.00 SAR" (as in each design).
  const money = (value: number | null, fixed = false) =>
    value === null
      ? "-"
      : `${(fixed ? fixedFormat : amountFormat).format(value)} ${t("common.currency")}`;
  const moneyCell = (value: number | null, fixed = false) => (
    <span dir="ltr" className="font-bold text-foreground">
      {money(value, fixed)}
    </span>
  );
  const ltr = (value: string | null) => <span dir="ltr">{dash(value)}</span>;

  const number: Column<HrAdjustRow> = {
    key: "number",
    cell: (r) => (
      <span dir="ltr" className="font-bold text-primary">
        {r.number ? `#${r.number}` : "-"}
      </span>
    ),
    text: (r) => (r.number ? `#${r.number}` : "-"),
  };
  const employee: Column<HrAdjustRow> = {
    key: "employee",
    cell: (r) => <span className="font-bold text-foreground">{dash(r.employeeName)}</span>,
    text: (r) => dash(r.employeeName),
    wrap: true,
  };
  const jobTitle: Column<HrAdjustRow> = {
    key: "jobTitle",
    cell: (r) => dash(r.jobTitle),
    text: (r) => dash(r.jobTitle),
    wrap: true,
  };
  const phone: Column<HrAdjustRow> = {
    key: "phone",
    cell: (r) => ltr(r.phone),
    text: (r) => dash(r.phone),
  };
  const date: Column<HrAdjustRow> = {
    key: "date",
    cell: (r) => ltr(r.date),
    text: (r) => dash(r.date),
  };
  const fixed = kind === "advances";
  const amount: Column<HrAdjustRow> = {
    key: "amount",
    cell: (r) => moneyCell(r.amount, fixed),
    text: (r) => money(r.amount, fixed),
  };

  if (kind === "advances") {
    const advance = (r: HrAdjustRow) => r as AdvanceRow;
    return [
      number,
      employee,
      jobTitle,
      phone,
      amount,
      {
        key: "monthly",
        cell: (r) => moneyCell(advance(r).monthly, true),
        text: (r) => money(advance(r).monthly, true),
      },
      date,
      {
        key: "status",
        cell: (r) => {
          const status = advanceStatusOf(advance(r));
          return status ? (
            <span
              data-status={status}
              className={cn(
                "inline-flex rounded-full px-2.5 py-1 text-xs font-bold",
                statusTone[status],
              )}
            >
              {t(`advances.status.${status}`)}
            </span>
          ) : (
            "-"
          );
        },
        text: (r) => {
          const status = advanceStatusOf(advance(r));
          return status ? t(`advances.status.${status}`) : "-";
        },
      },
    ];
  }

  const typeLabel = (r: HrAdjustRow) =>
    t(`${kind}.types.${(r as BonusRow | DeductionRow).type}` as never);
  const type: Column<HrAdjustRow> = {
    key: "type",
    cell: (r) => <span className="font-bold text-foreground">{typeLabel(r)}</span>,
    text: typeLabel,
  };
  return kind === "bonuses"
    ? [employee, jobTitle, phone, amount, type, date]
    : [number, employee, jobTitle, phone, amount, type, date];
}

/**
 * Toolbar and list card of a list with its table: select column, the shown columns and the row
 * menu (edit, delete). The ⋮ menu exports the same shown columns.
 */
export function HrAdjustList({
  kind,
  list,
  filters,
}: {
  kind: HrAdjustKind;
  list: HrAdjustPage<HrAdjustRow>;
  filters: HrAdjustFilters;
}) {
  const t = useTranslations("web.business.hrAdjustments");
  const shown = useColumns(kind).filter((column) => !filters.hide.includes(column.key));
  const label = (r: HrAdjustRow) => r.employeeName ?? r.number ?? "";
  const exportTable: ExportTable = {
    headers: shown.map((column) => t(`${kind}.columns.${column.key}` as never)),
    rows: list.rows.map((r) => ({ id: r.id, cells: shown.map((column) => column.text(r)) })),
    fileName: `${t(`${kind}.title`)}-${list.page}`,
  };

  return (
    <>
      <HrToolbar kind={kind} filters={filters} exportTable={exportTable} />
      <HrCard kind={kind} list={list} filters={filters}>
        <table className="w-full min-w-[60rem] border-collapse" data-hr-table={kind}>
          <thead className="bg-muted">
            <tr>
              <th scope="col" className={cn(headCell, "w-10 ps-5 lg:ps-6 print:hidden")}>
                <SelectAll kind={kind} label={t("common.selectAll")} />
              </th>
              {shown.map((column) => (
                <th key={column.key} scope="col" className={headCell}>
                  {t(`${kind}.columns.${column.key}` as never)}
                </th>
              ))}
              <th scope="col" className={cn(headCell, "w-16 pe-5 lg:pe-6 print:hidden")}>
                {t("common.columns.actions")}
              </th>
            </tr>
          </thead>
          <tbody>
            {list.rows.map((r) => (
              <tr key={r.id} data-row={r.id} className="border-b border-border last:border-b-0">
                <td className={cn(bodyCell, "ps-5 lg:ps-6 print:hidden")}>
                  <input
                    type="checkbox"
                    name="selected"
                    value={r.id}
                    form={bulkFormId(kind)}
                    data-bulk="true"
                    aria-label={t("common.select", { name: label(r) })}
                    className="size-4 cursor-pointer rounded border-border accent-primary"
                  />
                </td>
                {shown.map((column) => (
                  <td
                    key={column.key}
                    data-cell={column.key}
                    className={cn(
                      bodyCell,
                      column.wrap && "min-w-28 max-w-56 whitespace-normal break-words",
                    )}
                  >
                    {column.cell(r)}
                  </td>
                ))}
                <td className={cn(bodyCell, "pe-5 lg:pe-6 print:hidden")}>
                  <RowMenu
                    testId={`actions-${r.id}`}
                    label={t("common.actionsLabel", { name: label(r) })}
                    editHref={hrAdjustHref(kind, filters, { dialog: { type: "edit", id: r.id } })}
                    deleteHref={hrAdjustHref(kind, filters, {
                      dialog: { type: "delete", id: r.id },
                    })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </HrCard>
    </>
  );
}
