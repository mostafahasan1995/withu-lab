"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useFormStatus } from "react-dom";
import { CheckIcon } from "@/components/business/contracts/contract-icons";
import { ImageIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { ErrorCard } from "@/components/business/purchases/list-parts";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/business/format";
import type { AccountOption } from "@/lib/business/hr-records-rows";
import { approveStockingAction } from "@/lib/business/stocking-actions";
import { labelClass } from "@/components/business/purchases/form-fields";
import { money2, stockingPath, type StockingDetails } from "@/lib/business/stocking";
import { BoxIcon } from "./stocking-icons";

/**
 * The detail / approve page (design A28 02): the count's data and its products (read only), the
 * مسودة badge and, for a draft, the "اعتماد" button that posts the approval (stock is adjusted
 * and the journal is booked by the backend).
 */

const NS = "web.business.stocking";

function ReadField({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2")}>
      <span className={labelClass}>{label}</span>
      <p className="min-h-11 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground">
        {value || "-"}
      </p>
    </div>
  );
}

function ApproveButton({ label, busy }: { label: string; busy: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      data-approve="stocking"
      className={cn(primaryLink, "h-11 px-8 disabled:opacity-60")}
    >
      <CheckIcon className="size-4" />
      {pending ? busy : label}
    </button>
  );
}

export function StockingDetailsView({
  stocking,
  accounts,
  back,
}: {
  stocking: StockingDetails;
  accounts: AccountOption[];
  back: string;
}) {
  const t = useTranslations(NS);
  const tf = useTranslations(`${NS}.form`);
  const locale = useLocale();
  const accountName = (id: string | null) => {
    const found = id ? accounts.find((a) => a.id === id) : null;
    return found ? found.label : "-";
  };

  return (
    <div className="flex flex-col gap-6">
      {/* ---- Count data ---- */}
      <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-foreground">{tf("dataTitle")}</h2>
            <p className="text-xs text-muted-foreground">{tf("dataSubtitle")}</p>
          </div>
          <span
            data-status={stocking.isDraft ? "draft" : "approved"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold",
              stocking.isDraft ? tones.attention : tones.success,
            )}
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            {t(`status.${stocking.isDraft ? "draft" : "approved"}`)}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <ReadField label={tf("fields.warehouse")} value={stocking.warehouseName} />
          <ReadField label={tf("fields.date")} value={formatDay(stocking.date)} />
          <ReadField
            label={tf("fields.revenueAccount")}
            value={accountName(stocking.revenueAccountId)}
          />
          <ReadField label={tf("fields.costAccount")} value={accountName(stocking.costAccountId)} />
          <ReadField label={tf("fields.description")} value={stocking.description} wide />
          {stocking.file ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground sm:col-span-2">
              <ImageIcon className="size-4" />
              {tf("fields.image")}
            </div>
          ) : null}
        </div>
      </section>

      {/* ---- Products + summary ---- */}
      <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5">
        <div>
          <h2 className="text-base font-bold text-foreground">{tf("productsTitle")}</h2>
          <p className="text-xs text-muted-foreground">{tf("productsSubtitle")}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-collapse">
            <thead className="bg-muted/40">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-medium text-muted-foreground">
                  {tf("table.product")}
                </th>
                <th className="px-4 py-3 text-start text-xs font-medium text-muted-foreground">
                  {tf("table.systemQty")}
                </th>
                <th className="px-4 py-3 text-start text-xs font-medium text-muted-foreground">
                  {tf("table.actualQty")}
                </th>
                <th className="px-4 py-3 text-start text-xs font-medium text-muted-foreground">
                  {tf("table.difference")}
                </th>
                <th className="px-4 py-3 text-end text-xs font-medium text-muted-foreground">
                  {tf("table.price")}
                </th>
              </tr>
            </thead>
            <tbody>
              {stocking.lines.map((line) => (
                <tr
                  key={line.productId}
                  data-product={line.productId}
                  className="border-t border-border"
                >
                  <td className="px-4 py-3 text-sm font-medium text-foreground">
                    <span className="flex items-center gap-2">
                      <BoxIcon className="size-4 text-muted-foreground" />
                      {line.name}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-foreground">{line.systemQty}</td>
                  <td className="px-4 py-3 text-sm text-foreground" dir="ltr">
                    {line.actualQty}
                  </td>
                  <td className="px-4 py-3" data-diff={line.productId}>
                    <span
                      className={cn(
                        "inline-flex min-w-10 justify-center rounded-md px-2 py-1 text-xs font-bold",
                        line.difference < 0
                          ? "bg-destructive/10 text-destructive"
                          : line.difference > 0
                            ? "bg-success/10 text-success"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {line.difference > 0 ? `+${line.difference}` : line.difference}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-end text-sm font-bold text-foreground" dir="ltr">
                    {money2(line.price)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="flex flex-col gap-2 border-t border-border pt-4 sm:ms-auto sm:w-72">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-xs text-muted-foreground">{t("details.excess")}</dt>
            <dd className="text-sm font-bold text-success" dir="ltr">
              {money2(stocking.excessAmount)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-xs text-muted-foreground">{t("details.shortage")}</dt>
            <dd className="text-sm font-bold text-destructive" dir="ltr">
              {money2(Math.abs(stocking.shortageAmount))}
            </dd>
          </div>
        </dl>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        {stocking.isDraft ? (
          <form action={approveStockingAction} data-approve-form="stocking">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={stocking.id} />
            <input type="hidden" name="back" value={back} />
            <ApproveButton label={t("details.approve")} busy={t("details.approving")} />
          </form>
        ) : null}
        <Link href={back} className={cn(outlineLink, "h-11 px-5")}>
          {tf("cancel")}
        </Link>
      </div>
    </div>
  );
}

export function StockingProblem({ state, id }: { state: "not_found" | "error"; id: string }) {
  const t = useTranslations(NS);
  return (
    <ErrorCard
      title={state === "not_found" ? t("details.notFound") : t("details.error")}
      retryHref={stockingPath(id)}
    />
  );
}
