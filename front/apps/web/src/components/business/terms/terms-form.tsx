"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState, type ReactNode } from "react";
import { Panel } from "@/components/business/panel";
import { ErrorText, FormFailure, inputClass } from "@/components/business/properties/form-parts";
import type { FieldError } from "@/lib/business/properties-form";
import type { Terms, TermsField, TermsState } from "@/lib/business/terms";
import { saveTermsAction } from "@/lib/business/terms-actions";
import { RichTextField } from "./rich-text-field";
import { SaveIcon } from "./terms-icons";

type Props = { initial: Terms };

const text = (v: string | string[] | undefined, fallback: string) =>
  typeof v === "string" ? v : fallback;

/** The owner's terms: two switches with their values, the terms and the cancellation policy. */
export function TermsForm({ initial }: Props) {
  const t = useTranslations("web.business.terms");
  const locale = useLocale();
  const [state, action, pending] = useActionState<TermsState, FormData>(saveTermsAction, {});
  const v = state.values;
  const errors = state.fieldErrors ?? {};

  return (
    // A new key after each answer draws the fields again with the values the server returned.
    <form key={state.seq ?? 0} action={action} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="locale" value={locale} />
      <FormFailure state={{ error: state.error, message: state.message, seq: state.seq }} />

      <Panel aria-label={t("title")} className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SwitchCard
            name="insurance"
            valueName="insuranceValue"
            title={t("insurance.title")}
            valueLabel={t("insurance.amount")}
            suffix={t("currency")}
            on={text(v?.insurance, initial.insurance ? "1" : "0") === "1"}
            value={text(v?.insuranceValue, String(initial.insuranceValue))}
            error={errors.insuranceValue}
          />
          <SwitchCard
            name="cancellationDays"
            valueName="cancellationDaysValue"
            title={t("days.title")}
            valueLabel={t("days.label")}
            suffix={t("days.unit")}
            on={text(v?.cancellationDays, initial.cancellationDays ? "1" : "0") === "1"}
            value={text(v?.cancellationDaysValue, String(initial.cancellationDaysValue))}
            error={errors.cancellationDaysValue}
            hint={(days) => t("days.hint", { count: days })}
          />
        </div>

        <RichTextField
          name="conditions"
          label={t("conditions.label")}
          placeholder={t("conditions.placeholder")}
          initial={text(v?.conditions, initial.conditions)}
          error={errors.conditions}
        />
        <RichTextField
          name="cancellationPolicy"
          label={t("cancellationPolicy.label")}
          placeholder={t("cancellationPolicy.placeholder")}
          initial={text(v?.cancellationPolicy, initial.cancellationPolicy)}
          error={errors.cancellationPolicy}
        />
      </Panel>

      <div className="flex">
        <button
          type="submit"
          disabled={pending}
          aria-disabled={pending}
          className="inline-flex h-11 min-w-32 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
          <SaveIcon className="size-4" />
        </button>
      </div>
    </form>
  );
}

/** A yes/no question with its switch, and the number it turns on. */
function SwitchCard({
  name,
  valueName,
  title,
  valueLabel,
  suffix,
  on: initialOn,
  value: initialValue,
  error,
  hint,
}: {
  name: TermsField;
  valueName: TermsField;
  title: string;
  valueLabel: string;
  suffix: string;
  on: boolean;
  value: string;
  error?: FieldError;
  hint?: (days: number) => ReactNode;
}) {
  const [on, setOn] = useState(initialOn);
  const [value, setValue] = useState(initialValue);
  const id = `field-${valueName}`;
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      data-switch-card={name}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 transition-colors",
        on ? "border-primary/40" : "border-border",
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <span id={`${id}-title`} className="text-sm font-bold text-foreground">
          {title}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={`${id}-title`}
          data-switch={name}
          onClick={() => setOn(!on)}
          className={cn(
            "flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            on ? "justify-end bg-primary" : "justify-start bg-border-strong",
          )}
        >
          <span className="size-5 rounded-full bg-card shadow-sm" />
        </button>
        <input type="hidden" name={name} value={on ? "1" : "0"} />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={id} className="text-xs font-medium text-foreground">
          {valueLabel}
        </label>
        <div className="relative">
          <input
            id={id}
            value={value}
            onChange={(e) => setValue(e.currentTarget.value)}
            inputMode="numeric"
            autoComplete="off"
            maxLength={13}
            placeholder="0"
            disabled={!on}
            {...(error ? { "aria-invalid": true as const } : {})}
            {...(described ? { "aria-describedby": described } : {})}
            className={cn(
              inputClass,
              "pe-16 font-bold disabled:bg-muted disabled:text-muted-foreground",
            )}
          />
          <span className="pointer-events-none absolute inset-y-2 end-0 flex items-center border-s border-border px-3 text-xs text-muted-foreground">
            {suffix}
          </span>
        </div>
        {/* A disabled input is not posted: the value goes in a hidden one. */}
        <input type="hidden" name={valueName} value={value} />
        {hint ? (
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint(/^\d+$/.test(value.trim()) ? Number(value.trim()) : 0)}
          </p>
        ) : null}
        <ErrorText id={`${id}-error`} error={error} />
      </div>
    </div>
  );
}
