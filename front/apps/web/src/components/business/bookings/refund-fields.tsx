"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { bankLabel, needsBank } from "@/lib/business/booking-form";
import type { RefundInput } from "@/lib/business/booking-edit";
import { refundOptionsAction, type RefundOptions } from "@/lib/business/bookings-actions";
import { usePaymentLabel } from "./booking-expanded";
import { Field, Select, SuffixInput } from "./new/form-ui";

/**
 * What is paid back when a booking with payments is cancelled: the amount (0 to what was
 * received; all of it by default) and how (the add form's payment methods, a bank for a
 * transfer or a card). The methods are read when the dialog opens.
 */
export function RefundFields({
  received,
  value,
  onChange,
}: {
  received: number;
  value: RefundInput;
  onChange: Dispatch<SetStateAction<RefundInput>>;
}) {
  const t = useTranslations("web.business.bookings.confirm.refund");
  const currency = useTranslations("web.business")("currencyShort");
  const methodLabel = usePaymentLabel();
  const locale = useLocale();
  const [options, setOptions] = useState<RefundOptions | null>(null);

  useEffect(() => {
    let live = true;
    void refundOptionsAction(locale).then((answer) => {
      if (!live) return;
      setOptions(answer);
      // Deferred payment pays nothing back: the first real method is the default.
      const first = (answer.methods ?? []).find((m) => m.name !== "DeferredPayment");
      if (first) onChange((v) => ({ ...v, methodId: v.methodId || first.id }));
    });
    return () => {
      live = false;
    };
    // Read once, when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const methods = (options?.methods ?? []).filter((m) => m.name !== "DeferredPayment");
  const chosen = methods.find((m) => m.id === value.methodId);

  return (
    <div
      className="flex w-full flex-col gap-3 rounded-xl bg-muted/60 p-4 text-start"
      data-refund="true"
    >
      <p className="text-sm font-bold text-foreground">{t("title", { received })}</p>
      <Field id="refund-amount" label={t("amount")}>
        <SuffixInput
          id="refund-amount"
          value={value.amount}
          onChange={(amount) => onChange({ ...value, amount })}
          suffix={currency}
        />
      </Field>
      {options && options.methods === null ? (
        <p className="text-xs text-warning" data-state="no-methods">
          {options.methodsProblem ?? t("noMethods")}
        </p>
      ) : (
        <Field id="refund-method" label={t("method")}>
          <Select
            id="refund-method"
            value={value.methodId}
            onChange={(methodId) => onChange({ ...value, methodId, bankId: "" })}
            disabled={!options}
          >
            {!options ? <option value="">{t("loading")}</option> : null}
            {methods.map((m) => (
              <option key={m.id} value={m.id}>
                {methodLabel(m.name)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {chosen && needsBank(chosen.name) ? (
        <Field id="refund-bank" label={t("bank")}>
          <Select
            id="refund-bank"
            value={value.bankId}
            onChange={(bankId) => onChange({ ...value, bankId })}
          >
            <option value="">{t("pickBank")}</option>
            {(options?.banks ?? []).map((b, _, all) => (
              <option key={b.id} value={b.id}>
                {bankLabel(b, all)}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
    </div>
  );
}
