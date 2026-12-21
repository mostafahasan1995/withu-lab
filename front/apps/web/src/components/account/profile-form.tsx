"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { Link } from "@/i18n/navigation";
import { saveProfileAction } from "@/lib/account/actions";
import {
  ACCOUNT_TYPES,
  IDENTITY_TYPES,
  PROFILE_MAX,
  type ProfileField,
  type ProfileFormState,
  type ProfileValues,
} from "@/lib/account/profile";
import { accountRoutes } from "@/lib/account/routes";

export const PROFILE_FIRST_FIELD = "profile-name";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive disabled:bg-muted/50 disabled:text-muted-foreground";
const labelClass = "text-sm font-bold text-foreground";

/**
 * The body of "تعديل المعلومات" (design user-dashboard personal info 01): full name, e-mail,
 * phone (shown; it changes with a code on the security page), account type, ID type and number,
 * birth date and nationality. Saved with a server action (works without JavaScript).
 */
export function ProfileForm({
  initial,
  phone,
  back,
}: {
  initial: ProfileValues;
  phone: string | null;
  back: string;
}) {
  const t = useTranslations("web.userDashboard.personal");
  const tf = useTranslations("web.business.pricing.common.failure");
  const locale = useLocale();
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(
    saveProfileAction,
    {},
  );
  const values = state.values ?? initial;
  const failureRef = useRef<HTMLDivElement>(null);
  const failed = state.error && state.error !== "invalid";
  useEffect(() => {
    if (failed) failureRef.current?.focus();
  }, [failed, state.seq]);

  const error = (name: ProfileField) => {
    const problem = state.fieldErrors?.[name];
    return problem ? (
      <p
        id={`profile-${name}-error`}
        className="text-xs font-medium text-destructive"
        data-field-error="true"
      >
        {t(`errors.${problem}`, { max: PROFILE_MAX })}
      </p>
    ) : null;
  };
  const describe = (name: ProfileField) =>
    state.fieldErrors?.[name]
      ? { "aria-invalid": true as const, "aria-describedby": `profile-${name}-error` }
      : {};

  const text = (name: ProfileField, type = "text", dir?: "ltr") => (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={`profile-${name}`} className={labelClass}>
        {t(`fields.${name}`)}
      </label>
      <input
        id={`profile-${name}`}
        name={name}
        type={type}
        dir={dir}
        defaultValue={values[name] ?? ""}
        placeholder={t(`fields.${name}`)}
        maxLength={PROFILE_MAX}
        className={cn(inputClass, dir === "ltr" && "text-end")}
        {...describe(name)}
      />
      {error(name)}
    </div>
  );

  const select = (name: "type" | "identityType", options: readonly string[]) => (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={`profile-${name}`} className={labelClass}>
        {t(`fields.${name}`)}
      </label>
      <div className="relative">
        <select
          id={`profile-${name}`}
          name={name}
          defaultValue={values[name] ?? ""}
          className={cn(inputClass, "appearance-none pe-9")}
          {...describe(name)}
        >
          <option value="">{t("choose")}</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {t(`${name === "type" ? "accountTypes" : "identityTypes"}.${option}`)}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 end-3 my-auto h-fit text-xs text-muted-foreground"
        >
          ▾
        </span>
      </div>
      {error(name)}
    </div>
  );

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
        <div className="grid gap-4 sm:grid-cols-2" data-profile-form="true">
          {text("name")}
          {text("email", "email", "ltr")}
          <div className="flex min-w-0 flex-col gap-2">
            <label htmlFor="profile-phone" className={labelClass}>
              {t("fields.phone")}
            </label>
            <input
              id="profile-phone"
              type="tel"
              dir="ltr"
              value={phone ?? ""}
              readOnly
              disabled
              aria-describedby="profile-phone-hint"
              className={cn(inputClass, "text-end")}
            />
            <p id="profile-phone-hint" className="text-xs text-muted-foreground">
              {t("phoneHint")}{" "}
              <Link
                href={`${accountRoutes.security}?dialog=phone`}
                className="font-bold text-primary underline underline-offset-4"
              >
                {t("phoneLink")}
              </Link>
            </p>
          </div>
          {select("type", ACCOUNT_TYPES)}
          {select("identityType", IDENTITY_TYPES)}
          {text("identityNumber", "text", "ltr")}
          {text("birthDate", "date", "ltr")}
          {text("nationality")}
        </div>
      </div>
      <div className="flex gap-2 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          data-save-profile="true"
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
