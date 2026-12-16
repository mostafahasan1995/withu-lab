"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useActionState, useState, type ComponentProps, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/site/icons";
import { providerSignupAction } from "@/lib/provider-signup-actions";
import type { SignupField, SignupState } from "@/lib/provider-signup";

type City = { id: string; name: string };
type Props = { locale: string; next?: string; cities: City[] };

const control =
  "h-[2.875rem] w-full rounded-xl border bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

const idOf = (field: SignupField) => `signup-${field}`;

/**
 * The provider sign-up form (design B04): full name and establishment, email, city and the
 * optional commercial registration number; «تسجيل» saves them on the signed-in business account
 * and opens the dashboard. No phone: it is the one that got the code. Works without JavaScript.
 */
export function ProviderSignupForm(props: Props) {
  const [state, formAction, pending] = useActionState<SignupState, FormData>(
    providerSignupAction,
    {},
  );
  // Drawn anew for every answer, with what was typed.
  return (
    <SignupForm
      key={state.seq ?? 0}
      {...props}
      state={state}
      formAction={formAction}
      pending={pending}
    />
  );
}

function SignupForm({
  locale,
  next,
  cities,
  state,
  formAction,
  pending,
}: Props & { state: SignupState; formAction: (form: FormData) => void; pending: boolean }) {
  const t = useTranslations("web.providerSignup");
  const values = state.values;
  const [city, setCity] = useState(values?.city ?? "");

  const errorText = (field: SignupField) => {
    const rule = state.fieldErrors?.[field];
    return rule ? t(`errors.${field}.${rule}` as "errors.email.invalid") : null;
  };

  const field = (
    name: SignupField,
    input: (invalid: boolean, describedBy?: string) => ReactNode,
    className?: string,
  ) => {
    const error = errorText(name);
    const errorId = `${idOf(name)}-error`;
    return (
      <div className={cn("flex flex-col gap-2.5", className)} data-field={name}>
        <label htmlFor={idOf(name)} className="text-sm font-bold text-foreground">
          {t(name)}
          {name === "cr" ? (
            <span className="ms-1.5 text-xs font-normal text-muted-foreground">
              {t("optional")}
            </span>
          ) : null}
        </label>
        {input(Boolean(error), error ? errorId : undefined)}
        {error ? (
          <p id={errorId} className="text-sm text-destructive" data-field-error={name}>
            {error}
          </p>
        ) : null}
      </div>
    );
  };

  const input = (name: SignupField, props: ComponentProps<"input"> = {}, className?: string) =>
    field(
      name,
      (invalid, describedBy) => (
        <input
          id={idOf(name)}
          name={name}
          defaultValue={values?.[name] ?? ""}
          required={name !== "cr"}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(control, invalid ? "border-destructive" : "border-border-strong/50")}
          {...props}
        />
      ),
      className,
    );

  return (
    <form action={formAction} className="mt-9 flex flex-col gap-5" noValidate data-step="details">
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <div className="grid gap-x-3.5 gap-y-5 sm:grid-cols-2">
        {input("fullName", { autoComplete: "name", placeholder: t("fullName") })}
        {input("establishment", { autoComplete: "organization", placeholder: t("establishment") })}
        {input(
          "email",
          { type: "email", autoComplete: "email", dir: "ltr", placeholder: "name@example.com" },
          "sm:col-span-2",
        )}
        {field("city", (invalid, describedBy) => (
          <div className="relative">
            <select
              id={idOf("city")}
              name="city"
              value={city}
              onChange={(e) => setCity(e.currentTarget.value)}
              required
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              className={cn(
                control,
                "cursor-pointer appearance-none pe-10",
                invalid ? "border-destructive" : "border-border-strong/50",
                !city && "text-muted-foreground",
              )}
            >
              <option value="">{cities.length ? t("cityPlaceholder") : t("noCities")}</option>
              {cities.map((option) => (
                <option key={option.id} value={option.id} className="text-foreground">
                  {option.name}
                </option>
              ))}
            </select>
            <ChevronDownIcon
              aria-hidden="true"
              className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
        ))}
        {input("cr", { dir: "ltr", placeholder: t("crPlaceholder") })}
      </div>
      {state.error && state.error !== "fields" ? (
        <p role="alert" className="text-sm text-destructive" data-signup-error={state.error}>
          {t(`errors.${state.error}`)}
        </p>
      ) : state.error === "fields" ? (
        <p role="alert" className="sr-only" data-signup-error="fields">
          {t("errors.fields")}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        data-signup-submit
        className="mt-3 flex h-12 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
      >
        {t("submit")}
      </button>
    </form>
  );
}
