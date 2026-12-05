"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { PrinterIcon } from "@/components/business/bookings/booking-icons";
import { KebabIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { bulkFormId } from "@/components/business/pricing/bulk";
import type { HrAdjustKind } from "@/lib/business/hr-adjustments";
import { CopyIcon, SheetIcon } from "./hr-icons";

/** The page's rows as text, in the shown columns' order. */
export type ExportTable = {
  headers: string[];
  rows: { id: string; cells: string[] }[];
  /** File name of the Excel file, without the extension. */
  fileName: string;
};

const item =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** The ticked rows of the page, or every row when none is ticked. */
function chosenRows(kind: HrAdjustKind, table: ExportTable) {
  const ticked = new Set(
    Array.from(
      document.querySelectorAll<HTMLInputElement>(
        `input[data-bulk][form="${bulkFormId(kind)}"]:checked`,
      ),
    ).map((box) => box.value),
  );
  return ticked.size ? table.rows.filter((row) => ticked.has(row.id)) : table.rows;
}

const csvCell = (value: string) =>
  /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

/** CSV with a BOM, so Excel opens the Arabic text as UTF-8. */
export function toCsv(headers: string[], rows: string[][]): string {
  return `﻿${[headers, ...rows].map((line) => line.map(csvCell).join(",")).join("\r\n")}`;
}

/** Tab separated, so it pastes into a spreadsheet as columns. */
export function toTsv(headers: string[], rows: string[][]): string {
  const clean = (value: string) => value.replace(/[\t\r\n]+/g, " ");
  return [headers, ...rows].map((line) => line.map(clean).join("\t")).join("\n");
}

/**
 * The ⋮ menu next to "Add" (design 03): print the list, download it as an Excel (CSV) file or
 * copy it. The ticked rows only, or the whole page when none is ticked.
 */
export function ExportMenu({ kind, table }: { kind: HrAdjustKind; table: ExportTable }) {
  const t = useTranslations("web.business.hrAdjustments.common.export");
  const [note, setNote] = useState("");

  const download = () => {
    const rows = chosenRows(kind, table).map((row) => row.cells);
    const blob = new Blob([toCsv(table.headers, rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${table.fileName}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const copy = async () => {
    const rows = chosenRows(kind, table).map((row) => row.cells);
    try {
      await navigator.clipboard.writeText(toTsv(table.headers, rows));
      setNote(t("copied"));
    } catch {
      setNote(t("copyFailed"));
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Dropdown
        testId="export"
        summaryLabel={t("label")}
        summaryClassName="size-11 justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-accent"
        panelClassName="end-0"
        summary={<KebabIcon className="size-5" />}
      >
        <ul className="flex flex-col">
          <li>
            <button
              type="button"
              className={item}
              data-export="print"
              onClick={() => window.print()}
            >
              <PrinterIcon className="size-4 text-muted-foreground" />
              {t("print")}
            </button>
          </li>
          <li>
            <button type="button" className={item} data-export="excel" onClick={download}>
              <SheetIcon className="size-4 text-muted-foreground" />
              {t("excel")}
            </button>
          </li>
          <li>
            <button type="button" className={item} data-export="copy" onClick={() => void copy()}>
              <CopyIcon className="size-4 text-muted-foreground" />
              {t("copy")}
            </button>
          </li>
        </ul>
      </Dropdown>
      <span
        role="status"
        aria-live="polite"
        data-export-note
        className="text-xs text-muted-foreground"
      >
        {note}
      </span>
    </div>
  );
}
