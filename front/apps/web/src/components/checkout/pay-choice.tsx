"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { formatAmount } from "@/lib/stays/format";
import type { PayChoice } from "@/lib/stays/checkout";

/**
 * "طريقة الدفع": the deposit only (shown only when the unit has a deposit; the rest is paid to the
 * host on arrival) or the full amount. No card form: the provider's page takes the payment. Used
 * by the checkout and by "ادفع الآن" of My Bookings.
 */
export function PayChoiceList({
  value,
  onChange,
  deposit,
  total,
  balance,
  disabled,
}: {
  value: PayChoice;
  onChange: (choice: PayChoice) => void;
  /** What the deposit choice pays now; null when the unit has no deposit. */
  deposit: number | null;
  total: number;
  /** Left after the deposit (paid to the host on arrival). */
  balance: number;
  disabled?: boolean;
}) {
  const t = useTranslations("web.checkout.pay");
  const name = useId();
  const options: { choice: PayChoice; label: string; amount: number }[] = [
    ...(deposit !== null
      ? [{ choice: "deposit" as const, label: t("deposit"), amount: deposit }]
      : []),
    { choice: "full", label: t("full"), amount: total },
  ];
  return (
    <fieldset className="flex flex-col gap-3" data-pay-choices>
      <legend className="mb-3 text-sm font-bold text-foreground">{t("title")}</legend>
      {options.map((option) => {
        const checked = value === option.choice;
        return (
          <label
            key={option.choice}
            data-pay-choice={option.choice}
            data-checked={checked ? "true" : undefined}
            className={cn(
              "flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-4 transition-colors",
              checked ? "border-transparent bg-accent" : "border-border bg-card hover:bg-accent/40",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            <span className="flex items-center gap-3">
              <input
                type="radio"
                name={name}
                value={option.choice}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(option.choice)}
                className="size-4 accent-primary"
              />
              <span className="text-sm font-bold text-foreground">{option.label}</span>
            </span>
            <span dir="ltr" data-amount={option.amount} className="text-lg font-bold">
              {formatAmount(option.amount)} <span className="text-xs">SAR</span>
            </span>
          </label>
        );
      })}
      {value === "deposit" && deposit !== null ? (
        <div className="flex flex-col gap-1 px-1" data-pay-later data-amount={balance}>
          <p className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">{t("later")}</span>
            <span dir="ltr" className="font-bold">
              {formatAmount(balance)} <span className="text-xs">SAR</span>
            </span>
          </p>
          <p className="text-xs text-muted-foreground">{t("laterNote")}</p>
        </div>
      ) : null}
    </fieldset>
  );
}
