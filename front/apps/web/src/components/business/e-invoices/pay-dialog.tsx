"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { CustomerDialogHeader } from "@/components/business/customers/customer-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { Link } from "@/i18n/navigation";
import {
  checkPay,
  type InvoiceFieldError,
  type PayDetails,
  type PayField,
  type PayFormState,
  type PayValues,
} from "@/lib/business/e-invoices";
import { payInvoiceAction } from "@/lib/business/e-invoices-actions";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const labelClass = "text-sm font-bold text-foreground";

export const PAY_FIRST_FIELD = "pay-account";

export function FieldError({ id, error }: { id: string; error: InvoiceFieldError | undefined }) {
  const t = useTranslations("web.business.eInvoices.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error="true">
      {"code" in error ? t(error.code) : error.text}
    </p>
  );
}

export function FormFailure({
  error,
  message,
  seq,
  visible,
}: {
  error: PayFormState["error"];
  message?: string;
  seq?: number;
  visible: boolean;
}) {
  const t = useTranslations("web.business.pricing.common.failure");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error && visible) ref.current?.focus();
  }, [error, seq, visible]);
  if (!error || !visible) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-form-error={error}
      className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
    >
      <p className="font-bold">{t(error)}</p>
      {message ? <p className="whitespace-pre-line">{message}</p> : null}
    </div>
  );
}

const amountFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * "تسجيل دفعة" (no design screen: the add / edit dialog style): the receiving account (the
 * owner's cash and bank accounts the backend offers), the date, the amount (the remaining
 * balance at most) and a note.
 */
export function PayDialog({
  id,
  number,
  details,
  today,
  closeHref,
}: {
  id: string;
  number: string | null;
  details: PayDetails;
  /** `YYYY-MM-DD` in app time: the date's default. */
  today: string;
  closeHref: string;
}) {
  const t = useTranslations("web.business.eInvoices.pay");
  const tc = useTranslations("web.business.pricing.common.dialog");
  const tb = useTranslations("web.business");
  const locale = useLocale();
  const [state, action, pending] = useActionState<PayFormState, FormData>(payInvoiceAction, {});
  const seq = state.seq ?? 0;
  const start: PayValues = state.values ?? {
    account: details.accounts.length === 1 ? details.accounts[0]?.id : "",
    date: today,
    amount: details.balance.toFixed(2),
  };
  const [typed, setTyped] = useState<{ seq: number; values: PayValues }>({ seq, values: {} });
  const changed = typed.seq === seq ? typed.values : {};
  const live = checkPay({ ...start, ...changed }, details.balance);
  const liveErrors = live.ok ? {} : live.fieldErrors;
  const errors = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(
      ([field]) => !(field in changed) || field in liveErrors,
    ),
  ) as Partial<Record<PayField, InvoiceFieldError>>;
  // A failed save's note goes once the owner changes anything (field errors: once fixed).
  const visible =
    Boolean(state.error) &&
    state.error !== "invalid" &&
    !(state.error === "backend" && !state.message) &&
    Object.keys(changed).length === 0;

  const described = (name: PayField) =>
    errors[name] ? { "aria-invalid": true as const, "aria-describedby": `pay-${name}-error` } : {};
  const field = (name: PayField, control: ReactNode, required = true) => (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={`pay-${name}`} className={labelClass}>
        {t(`fields.${name}`)}
        {required ? (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        ) : null}
      </label>
      {control}
      <FieldError id={`pay-${name}-error`} error={errors[name]} />
    </div>
  );

  return (
    <PromoOverlay closeHref={closeHref} focusId={PAY_FIRST_FIELD} dialog="pay-form">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pay-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[36rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <CustomerDialogHeader
          titleId="pay-dialog-title"
          title={t("title")}
          subtitle={t("body", { number: number ? `#${number}` : "" })}
          editing={false}
          closeHref={closeHref}
        />
        <form
          key={seq}
          action={action}
          onChange={(event) => {
            const target = event.target as unknown as HTMLInputElement;
            if (target.name) setTyped({ seq, values: { ...changed, [target.name]: target.value } });
          }}
          noValidate
          className="flex flex-col"
          data-pay-form="true"
        >
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={closeHref} />
          <input type="hidden" name="id" value={id} />
          <div className="flex flex-col gap-5 px-5 py-6 sm:px-6">
            <FormFailure
              error={state.error}
              message={state.message}
              seq={state.seq}
              visible={visible}
            />
            <dl className="grid grid-cols-2 gap-3 rounded-xl bg-muted/50 px-4 py-3 text-sm">
              <div className="flex flex-col gap-1">
                <dt className="text-muted-foreground">{t("customer")}</dt>
                <dd className="font-bold text-foreground">{details.entity ?? "-"}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-muted-foreground">{t("balance")}</dt>
                <dd dir="ltr" className="font-bold text-foreground rtl:text-end" data-pay-balance>
                  {`${amountFormat.format(details.balance)} ${tb("currency")}`}
                </dd>
              </div>
            </dl>
            <div className="grid gap-4 sm:grid-cols-2">
              {field(
                "account",
                <div className="relative">
                  <select
                    id="pay-account"
                    name="account"
                    defaultValue={start.account ?? ""}
                    required
                    className={cn(inputClass, "appearance-none pe-9")}
                    {...described("account")}
                  >
                    <option value="">{t("placeholders.account")}</option>
                    {details.accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>,
              )}
              {field(
                "date",
                <input
                  id="pay-date"
                  name="date"
                  type="date"
                  defaultValue={start.date ?? ""}
                  required
                  className={inputClass}
                  {...described("date")}
                />,
              )}
              {field(
                "amount",
                <input
                  id="pay-amount"
                  name="amount"
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  defaultValue={start.amount ?? ""}
                  required
                  className={inputClass}
                  {...described("amount")}
                />,
              )}
              {field(
                "description",
                <input
                  id="pay-description"
                  name="description"
                  type="text"
                  maxLength={255}
                  defaultValue={start.description ?? ""}
                  placeholder={t("placeholders.description")}
                  className={inputClass}
                  {...described("description")}
                />,
                false,
              )}
            </div>
            {details.accounts.length === 0 ? (
              <p className="text-xs text-muted-foreground" data-no-accounts>
                {t("noAccounts")}
              </p>
            ) : null}
          </div>
          <div className="flex gap-2 border-t border-border px-5 py-4 sm:px-6">
            <button
              type="submit"
              disabled={pending}
              data-save-pay="true"
              className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {pending ? tc("saving") : t("submit")}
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
