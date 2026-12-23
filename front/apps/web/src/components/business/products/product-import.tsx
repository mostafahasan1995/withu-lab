"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useRef } from "react";
import { outlineLink } from "@/components/business/properties/parts";
import { EXCEL_ACCEPT } from "@/lib/business/products-excel";
import {
  importProductsAction,
  type ProductImportState,
} from "@/lib/business/products-excel-actions";
import { UploadIcon } from "./product-icons";

const NS = "web.business.productList.excel";

/**
 * "استيراد EXCEL": a button that opens the file picker, then submits the chosen `.xlsx` to the
 * import server action (which refreshes the list with a notice). A refusal shows under the button.
 */
export function ProductsImport({ back }: { back: string }) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, action, pending] = useActionState<ProductImportState, FormData>(
    importProductsAction,
    {},
  );
  return (
    <form ref={formRef} action={action} data-import="products" className="flex flex-col gap-1">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      <input
        ref={inputRef}
        type="file"
        name="file"
        accept={EXCEL_ACCEPT}
        className="sr-only"
        data-import-file="products"
        onChange={(event) => {
          if (event.target.files?.length) formRef.current?.requestSubmit();
        }}
      />
      <button
        type="button"
        disabled={pending}
        aria-busy={pending || undefined}
        data-import-open="products"
        onClick={() => inputRef.current?.click()}
        className={cn(outlineLink, "h-11 px-5 disabled:opacity-60")}
      >
        <UploadIcon className="size-4" />
        {pending ? t("importing") : t("import")}
      </button>
      {state.error ? (
        <span role="alert" className="text-xs text-destructive" data-import-error>
          {state.message ?? t(`error.${state.error}`)}
        </span>
      ) : null}
    </form>
  );
}
