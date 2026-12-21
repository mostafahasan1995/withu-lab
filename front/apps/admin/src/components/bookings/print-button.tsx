"use client";

import { PrinterIcon } from "./booking-icons";

/** Prints the booking page (the shell, the heading and the buttons are hidden in print). */
export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      data-print="true"
      className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground shadow-sm hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <PrinterIcon className="size-4" />
      {label}
    </button>
  );
}
