"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { PrinterIcon } from "@/components/business/bookings/booking-icons";
import { KebabIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { toCsv, toTsv } from "@/components/business/hr-adjustments/export-menu";
import { CopyIcon, SheetIcon } from "@/components/business/hr-adjustments/hr-icons";

/** The page's rows as text, in the shown columns' order. */
export type EcExportTable = {
  headers: string[];
  rows: string[][];
  /** File name of the Excel file, without the extension. */
  fileName: string;
};

const item =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The ⋮ menu of the toolbar (journal entries design 00): print the list, download the page as
 * an Excel (CSV, UTF-8 BOM) file or copy it (tab separated).
 */
export function EcExportMenu({ table }: { table: EcExportTable }) {
  const t = useTranslations("web.business.entriesCustody.common.export");
  const [note, setNote] = useState("");

  const download = () => {
    const blob = new Blob([toCsv(table.headers, table.rows)], {
      type: "text/csv;charset=utf-8",
    });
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
    try {
      await navigator.clipboard.writeText(toTsv(table.headers, table.rows));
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
