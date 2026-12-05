"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { CustomerDialogHeader } from "@/components/business/customers/customer-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { Link } from "@/i18n/navigation";
import {
  BANK_REQUIRED,
  bankValues,
  checkBank,
  type BankField,
  type BankFieldError,
  type BankFormState,
  type BankRecord,
  type BankValues,
  type ChartOption,
} from "@/lib/business/bank-accounts";
import { saveBankAccountAction } from "@/lib/business/bank-accounts-actions";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const labelClass = "text-sm font-bold text-foreground";

export const BANK_FIRST_FIELD = "bank-bankName";

function ErrorText({ id, error }: { id: string; error: BankFieldError | undefined }) {
  const t = useTranslations("web.business.bankAccounts.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error="true">
      {"code" in error ? t(error.code) : error.text}
    </p>
  );
}

function Failure({ state, visible }: { state: BankFormState; visible: boolean }) {
  const t = useTranslations("web.business.pricing.common.failure");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error && visible) ref.current?.focus();
  }, [state.error, state.seq, visible]);
  if (!state.error || !visible) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-form-error={state.error}
      className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
    >
      <p className="font-bold">{t(state.error)}</p>
      {state.message ? <p className="whitespace-pre-line">{state.message}</p> : null}
    </div>
  );
}

/**
 * "Create bank account" (design 1, `?add=1`) or "Edit bank account" (design 2, `?edit=<id>`).
 * Saved with a server action (works without JavaScript); the IBAN is checked for its format only.
 */
export function BankDialog({
  record,
  options,
  closeHref,
}: {
  /** The account being edited; null to add. */
  record: BankRecord | null;
  /** Chart accounts for "اسم الحساب (تحويل / شبكة)". */
  options: ChartOption[];
  closeHref: string;
}) {
  const t = useTranslations("web.business.bankAccounts.dialog");
  const tc = useTranslations("web.business.pricing.common.dialog");
  const locale = useLocale();
  const editing = record !== null;
  const [state, action, pending] = useActionState<BankFormState, FormData>(
    saveBankAccountAction,
    {},
  );
  const seq = state.seq ?? 0;
  const start: BankValues = state.values ?? bankValues(record);
  const [typed, setTyped] = useState<{ seq: number; values: BankValues }>({ seq, values: {} });
  const changed = typed.seq === seq ? typed.values : {};
  const live = checkBank({ ...start, ...changed });
  const liveErrors = live.ok ? {} : live.fieldErrors;
  const errors = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(
      ([field]) => !(field in changed) || field in liveErrors,
    ),
  ) as Partial<Record<BankField, BankFieldError>>;
  // A failed save's note goes once the owner changes anything (field errors: once fixed).
  const visible =
    Boolean(state.error) &&
    state.error !== "invalid" &&
    !(state.error === "backend" && !state.message) &&
    Object.keys(changed).length === 0;

  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    if (!target.name) return;
    setTyped({ seq, values: { ...changed, [target.name]: target.value } });
  };

  const described = (name: BankField) =>
    errors[name] ? { "aria-invalid": true as const, "aria-describedby": `bank-${name}-error` } : {};

  const field = (name: BankField, label: ReactNode, control: ReactNode) => (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={`bank-${name}`} className={labelClass}>
        {label}
        {BANK_REQUIRED.includes(name) ? (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        ) : null}
      </label>
      {control}
      <ErrorText id={`bank-${name}-error`} error={errors[name]} />
    </div>
  );

  const text = (name: BankField, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      id={`bank-${name}`}
      name={name}
      type="text"
      defaultValue={start[name] ?? ""}
      placeholder={t(`placeholders.${name}`)}
      maxLength={255}
      required={BANK_REQUIRED.includes(name)}
      className={inputClass}
      {...described(name)}
      {...extra}
    />
  );

  const account = (name: "transferAccount" | "networkAccount") => {
    const value = start[name] ?? "";
    // A saved account the list no longer offers stays selectable, shown by its id.
    const known = !value || options.some((option) => option.id === value);
    return (
      <div className="relative">
        <select
          id={`bank-${name}`}
          name={name}
          defaultValue={value}
          className={cn(inputClass, "appearance-none pe-9")}
          {...described(name)}
        >
          <option value="">{t("placeholders.account")}</option>
          {known ? null : <option value={value}>{value}</option>}
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      </div>
    );
  };

  const accountLabel = (kind: "transfer" | "network") => (
    <>
      {t("fields.account")}{" "}
      <span className="font-normal text-muted-foreground">({t(`fields.${kind}`)})</span>
    </>
  );

  return (
    <PromoOverlay closeHref={closeHref} focusId={BANK_FIRST_FIELD} dialog="bank-form">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bank-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[43rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <CustomerDialogHeader
          titleId="bank-dialog-title"
          title={editing ? t("editTitle") : t("addTitle")}
          subtitle={editing ? t("editBody") : t("addBody")}
          editing={editing}
          closeHref={closeHref}
        />
        <form
          key={seq}
          action={action}
          onChange={onChange}
          noValidate
          className="flex flex-col"
          data-bank-form={editing ? "edit" : "add"}
        >
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={closeHref} />
          {record ? <input type="hidden" name="id" value={record.id} /> : null}
          <div className="flex flex-col gap-5 px-5 py-6 sm:px-6">
            <Failure state={state} visible={visible} />
            <div className="grid gap-4 sm:grid-cols-2">
              {field("bankName", t("fields.bankName"), text("bankName"))}
              {field("accountName", t("fields.accountName"), text("accountName"))}
              {field(
                "accountNumber",
                t("fields.accountNumber"),
                text("accountNumber", { inputMode: "numeric", dir: "ltr" }),
              )}
              {field(
                "iban",
                t("fields.iban"),
                text("iban", {
                  maxLength: 42,
                  dir: "ltr",
                  autoCapitalize: "characters",
                  spellCheck: false,
                }),
              )}
              {field("transferAccount", accountLabel("transfer"), account("transferAccount"))}
              {field("networkAccount", accountLabel("network"), account("networkAccount"))}
            </div>
          </div>
          <div className="flex gap-2 border-t border-border px-5 py-4 sm:px-6">
            <button
              type="submit"
              disabled={pending}
              data-save-bank="true"
              className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {pending ? tc("saving") : tc("save")}
            </button>
            <Link
              href={closeHref}
              scroll={false}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {tc("cancel")}
            </Link>
          </div>
        </form>
      </div>
    </PromoOverlay>
  );
}
