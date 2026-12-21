"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { primaryLink } from "@/components/business/properties/parts";
import { DownloadIcon } from "./payment-icons";

/**
 * "تحميل الإشعار": print the payment receipt. The details page renders a print-only receipt
 * (`hidden print:block`) and hides everything else for print (`print:hidden`), so the browser's
 * print dialog produces a clean, correctly shaped Arabic PDF ("Save as PDF").
 */
export function DownloadReceiptButton() {
  const t = useTranslations("web.business.payments.details");
  return (
    <button
      type="button"
      data-download-receipt
      onClick={() => window.print()}
      className={cn(primaryLink, "h-11 w-full justify-center")}
    >
      <DownloadIcon className="size-4" />
      {t("download")}
    </button>
  );
}
