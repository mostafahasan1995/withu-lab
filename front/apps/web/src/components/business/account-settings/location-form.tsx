"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import {
  ADDRESS_DIGITS,
  ADDRESS_MAX,
  type AddressField,
  type AddressFormState,
  type AddressValues,
} from "@/lib/business/account-settings";
import { saveLocationAction } from "@/lib/business/account-settings-actions";
import { settingsCard } from "./settings-parts";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";

/** Layout of the design: country | neighborhood, street | building, postal code | sub number. */
const NUMERIC: readonly AddressField[] = ["buildingNum", "postalCode", "subNumber"];

/**
 * "معلومات الموقع" (design business-account 01): the national address of the business (used on
 * its e-invoices), saved with a server action (works without JavaScript).
 */
export function LocationForm({
  initial,
  save = saveLocationAction,
}: {
  initial: AddressValues;
  /** The server action that saves it (default: the business owner's). */
  save?: (prev: AddressFormState, form: FormData) => Promise<AddressFormState>;
}) {
  const t = useTranslations("web.business.accountSettings.location");
  const tf = useTranslations("web.business.pricing.common.failure");
  const locale = useLocale();
  const [state, action, pending] = useActionState<AddressFormState, FormData>(save, {});
  const values = state.values ?? initial;
  const failureRef = useRef<HTMLDivElement>(null);
  const failed = state.error && state.error !== "invalid";
  useEffect(() => {
    if (failed) failureRef.current?.focus();
  }, [failed, state.seq]);

  const field = (name: AddressField) => {
    const error = state.fieldErrors?.[name];
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <label htmlFor={`location-${name}`} className="text-sm font-bold text-foreground">
          {t(`fields.${name}`)}
        </label>
        <input
          id={`location-${name}`}
          name={name}
          type="text"
          inputMode={NUMERIC.includes(name) ? "numeric" : undefined}
          dir={NUMERIC.includes(name) ? "ltr" : undefined}
          defaultValue={values[name] ?? ""}
          placeholder={t(`fields.${name}`)}
          maxLength={ADDRESS_DIGITS[name] ?? ADDRESS_MAX}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `location-${name}-error` : undefined}
          className={cn(inputClass, NUMERIC.includes(name) && "text-end")}
        />
        {error ? (
          <p
            id={`location-${name}-error`}
            className="text-xs font-medium text-destructive"
            data-field-error="true"
          >
            {error === "format" ? t(`errors.${name}`) : t("tooLong", { max: ADDRESS_MAX })}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <form key={state.seq ?? 0} action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <section aria-labelledby="location-title" className={cn(settingsCard, "flex flex-col gap-4")}>
        <h2 id="location-title" className="sr-only">
          {t("title")}
        </h2>
        <div className="flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static logo; next/image would add style="" */}
          <img
            src="/business/national-address.webp"
            alt={t("logoAlt")}
            width={280}
            height={250}
            className="h-36 w-auto"
          />
        </div>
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
        <div className="grid gap-4 sm:grid-cols-2" data-location-form="true">
          {field("country")}
          {field("neighborhood")}
          {field("street")}
          {field("buildingNum")}
          {field("postalCode")}
          {field("subNumber")}
        </div>
      </section>
      <div>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          data-save-location="true"
          className="inline-flex h-11 min-w-32 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pending ? t("saving") : t("save")}
        </button>
      </div>
    </form>
  );
}
