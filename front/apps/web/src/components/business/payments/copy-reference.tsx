"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CopyIcon } from "./payment-icons";

/** The transfer reference with a copy button ("الرقم المرجعي للتحويل", design A16 details). */
export function CopyReference({ value }: { value: string }) {
  const t = useTranslations("web.business.payments.details");
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-2" dir="ltr">
      <button
        type="button"
        data-copy-reference
        aria-label={t("copy")}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* clipboard not available */
          }
        }}
        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CopyIcon className="size-4" />
      </button>
      <span className="font-bold text-foreground">{value}</span>
      {copied ? (
        <span data-copied className="text-xs font-medium text-success">
          {t("copied")}
        </span>
      ) : null}
    </span>
  );
}
