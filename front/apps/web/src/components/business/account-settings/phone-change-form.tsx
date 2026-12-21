"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { Link } from "@/i18n/navigation";
import { type PhoneChangeState } from "@/lib/business/account-settings";
import { phoneChangeAction } from "@/lib/business/account-settings-actions";

export const PHONE_FIRST_FIELD = "settings-phone";

const buttonClass =
  "inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const secondaryClass =
  "inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The phone dialog's body: step 1 sends a code to the new phone (`business/sendConfirmPhone`),
 * step 2 confirms it (`business/updatePhone`); then the page comes back with a notice. Works
 * without JavaScript (one server action with an `intent`).
 */
export function PhoneChangeForm({
  current,
  back,
  change = phoneChangeAction,
  messages = "web.business.accountSettings.security.phoneDialog",
  countryPrefix = true,
}: {
  current: string | null;
  back: string;
  /** The server action of both steps (default: the business owner's). */
  change?: (prev: PhoneChangeState, form: FormData) => Promise<PhoneChangeState>;
  /** Namespace of the dialog's texts (the same keys as the business one). */
  messages?: string;
  /** The "+966" box before the input (business phones are Saudi mobiles typed without it). */
  countryPrefix?: boolean;
}) {
  const t = useTranslations(messages);
  const tc = useTranslations("web.business.pricing.common.dialog");
  const locale = useLocale();
  const [state, action, pending] = useActionState<PhoneChangeState, FormData>(change, {});
  const codeRef = useRef<HTMLInputElement>(null);
  const step = state.step === "code" ? "code" : "phone";
  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step, state.seq]);

  const fieldError =
    state.error === "phone" || state.error === "same" || state.error === "code"
      ? t(`errors.${state.error}`)
      : null;
  const failure =
    state.error && !fieldError ? (
      <div
        role="alert"
        data-form-error={state.error}
        className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
      >
        <p className="font-bold">{t(`errors.${state.error}`)}</p>
        {state.message ? <p>{state.message}</p> : null}
      </div>
    ) : null;

  return (
    <form key={step} action={action} noValidate className="flex flex-col" data-phone-step={step}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="intent" value={step === "code" ? "verify" : "send"} />
      <div className="flex flex-col gap-4 px-5 py-6 sm:px-6">
        {failure}
        {step === "phone" ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">
              {t("current")}{" "}
              <span dir="ltr" className="font-bold text-foreground">
                {current ?? "-"}
              </span>
            </p>
            <label htmlFor={PHONE_FIRST_FIELD} className="text-sm font-bold text-foreground">
              {t("newPhone")}
            </label>
            <div
              dir="ltr"
              className="flex min-w-0 items-stretch overflow-hidden rounded-lg border border-border bg-card focus-within:ring-2 focus-within:ring-ring has-aria-invalid:border-destructive"
            >
              {countryPrefix ? (
                <span className="flex shrink-0 items-center gap-1 border-e border-border bg-muted/50 px-3 text-sm font-bold text-foreground">
                  <span aria-hidden="true">🇸🇦</span>
                  +966
                </span>
              ) : null}
              <input
                id={PHONE_FIRST_FIELD}
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                defaultValue={state.typed ?? ""}
                placeholder={countryPrefix ? "5X XXX XXXX" : "05X XXX XXXX"}
                maxLength={20}
                required
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={fieldError ? "settings-phone-error" : undefined}
                className="h-11 w-full min-w-0 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
              />
            </div>
            {fieldError ? (
              <p
                id="settings-phone-error"
                className="text-xs font-medium text-destructive"
                data-field-error="true"
              >
                {fieldError}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">{t("hint")}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground" data-code-sent={state.phone}>
              {t("sent")}{" "}
              <span dir="ltr" className="font-bold text-foreground">
                {state.phone}
              </span>
            </p>
            <label htmlFor="settings-code" className="text-sm font-bold text-foreground">
              {t("code")}
            </label>
            <input
              ref={codeRef}
              id="settings-code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={4}
              placeholder="••••"
              required
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? "settings-code-error" : undefined}
              className="h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-center text-lg tracking-[0.5em] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
            />
            {fieldError ? (
              <p
                id="settings-code-error"
                className="text-xs font-medium text-destructive"
                data-field-error="true"
              >
                {fieldError}
              </p>
            ) : null}
          </div>
        )}
      </div>
      <div className="flex gap-2 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          data-phone-submit={step}
          className={buttonClass}
        >
          {pending ? tc("saving") : step === "code" ? t("confirm") : t("send")}
        </button>
        <Link href={back} scroll={false} className={secondaryClass}>
          {tc("cancel")}
        </Link>
      </div>
    </form>
  );
}
