"use client";

import { useState } from "react";
import { KebabIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { PrinterIcon } from "@/components/business/bookings/booking-icons";
import { csvOf, tsvOf } from "@/lib/business/hr-cells";
import { CopyIcon, SheetIcon } from "./hr-icons";

const item =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The list's ⋮ menu (design: طباعة / ملف اكسل / نسخ): print the page (the shell and the tools
 * are hidden in print), download the shown rows and columns as a CSV file Excel opens, or copy
 * them as tab-separated text (pastes into a sheet as cells).
 */
export function ExportMenu({
  head,
  body,
  fileName,
  labels,
}: {
  head: string[];
  body: string[][];
  /** Without the extension. */
  fileName: string;
  labels: { menu: string; print: string; excel: string; copy: string; copied: string };
}) {
  const [copied, setCopied] = useState(false);

  const download = () => {
    const blob = new Blob([csvOf(head, body)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${fileName}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tsvOf(head, body));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex items-center gap-2 print:hidden">
      <Dropdown
        testId="export"
        summaryLabel={labels.menu}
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
              {labels.print}
            </button>
          </li>
          <li>
            <button type="button" className={item} data-export="excel" onClick={download}>
              <SheetIcon className="size-4 text-muted-foreground" />
              {labels.excel}
            </button>
          </li>
          <li>
            <button type="button" className={item} data-export="copy" onClick={copy}>
              <CopyIcon className="size-4 text-muted-foreground" />
              {labels.copy}
            </button>
          </li>
        </ul>
      </Dropdown>
      <span role="status" aria-live="polite" className="text-xs font-medium text-success">
        {copied ? labels.copied : ""}
      </span>
    </div>
  );
}
