"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { EyeIcon } from "@/components/business/customers/customer-icons";
import { Link } from "@/i18n/navigation";
import { changePasswordAction } from "@/lib/account/actions";
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  type PasswordField,
  type PasswordFormState,
} from "@/lib/account/profile";
import { EyeOffIcon } from "./account-icons";

export const PASSWORD_FIRST_FIELD = "password-oldPassword";

/**
 * The body of "تعديل كلمة المرور" (design user-dashboard login & security 00): the old password
 * (left empty by an account that never had one), the new one and its confirmation, each with a
 * show / hide button. Saved with a server action (works without JavaScript).
 */
export function PasswordForm({ back }: { back: string }) {
  const t = useTranslations("web.userDashboard.security.passwordDialog");
  const tf = useTranslations("web.business.pricing.common.failure");
  const locale = useLocale();
  const [state, action, pending] = useActionState<PasswordFormState, FormData>(
    changePasswordAction,
    {},
  );
  const failureRef = useRef<HTMLDivElement>(null);
  const failed = state.error && state.error !== "invalid";
  useEffect(() => {
    if (failed) failureRef.current?.focus();
  }, [failed, state.seq]);

  return (
    <form key={state.seq ?? 0} action={action} noValidate className="flex flex-col">
      <input type="hidden" name="locale" value={locale} />
      <div className="flex flex-col gap-4 px-5 py-6 sm:px-6">
        {failed ? (
          <div
            ref={failureRef}
            tabIndex={-1}
            role="alert"
            data-form-error={state.error}
            className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
          >
            <p className="font-bold">{state.error ? tf(state.error) : null}</p>
            {state.message ? <p>{state.message}</p> : null}
          </div>
        ) : null}
        <PasswordInput name="oldPassword" state={state} hint={t("oldHint")} />
        <PasswordInput name="newPassword" state={state} />
        <PasswordInput name="confirmPassword" state={state} />
      </div>
      <div className="flex gap-2 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          data-save-password="true"
          className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pending ? t("saving") : t("save")}
        </button>
        <Link
          href={back}
          scroll={false}
          className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}

function PasswordInput({
  name,
  state,
  hint,
}: {
  name: PasswordField;
  state: PasswordFormState;
  hint?: string;
}) {
  const t = useTranslations("web.userDashboard.security.passwordDialog");
  const [shown, setShown] = useState(false);
  const id = `password-${name}`;
  const problem = state.fieldErrors?.[name];
  const described = [problem ? `${id}-error` : null, hint ? `${id}-hint` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-bold text-foreground">
        {t(`fields.${name}`)}
      </label>
      <div className="flex min-w-0 items-stretch overflow-hidden rounded-lg border border-border bg-card focus-within:ring-2 focus-within:ring-ring has-aria-invalid:border-destructive">
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          dir="ltr"
          autoComplete={name === "oldPassword" ? "current-password" : "new-password"}
          maxLength={PASSWORD_MAX}
          placeholder="••••••••••••"
          aria-invalid={problem ? true : undefined}
          aria-describedby={described || undefined}
          className="h-11 w-full min-w-0 bg-transparent px-3 text-end text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-label={t(shown ? "hide" : "show")}
          aria-pressed={shown}
          aria-controls={id}
          className="flex w-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {shown ? <EyeOffIcon className="size-5" /> : <EyeIcon className="size-5" />}
        </button>
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {problem ? (
        <p
          id={`${id}-error`}
          className="text-xs font-medium text-destructive"
          data-field-error="true"
        >
          {t(`errors.${problem}`, { min: PASSWORD_MIN, max: PASSWORD_MAX })}
        </p>
      ) : null}
    </div>
  );
}
