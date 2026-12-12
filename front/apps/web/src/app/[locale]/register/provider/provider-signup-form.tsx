"use client";

import { Button, cn, Input, Label } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useActionState, type ComponentProps, type ReactNode } from "react";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";
import { providerSignupAction } from "@/lib/provider-signup-actions";
import { SIGNUP_FIELDS, type SignupField, type SignupState } from "@/lib/provider-signup";

type City = { id: string; name: string };
type Props = { locale: string; next?: string; cities: City[] };

const radio = "size-4 accent-primary";
const selectClass =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-invalid:border-destructive";

const idOf = (field: SignupField | "code") => `signup-${field}`;

/**
 * Service-provider sign-up: the fields (all required except the commercial registration
 * number) and the phone, then the code sent to it. Works without JavaScript.
 */
export function ProviderSignupForm({ locale, next, cities }: Props) {
  const t = useTranslations("web.providerSignup");
  const [state, formAction, pending] = useActionState<SignupState, FormData>(
    providerSignupAction,
    {},
  );
  const values = state.values;

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
    </>
  );

  const errorText = (field: SignupField | "code") => {
    const rule = state.fieldErrors?.[field];
    return rule ? t(`errors.${field}.${rule}` as "errors.email.invalid") : null;
  };

  const field = (
    name: SignupField,
    control: (invalid: boolean, describedBy?: string) => ReactNode,
  ) => {
    const error = errorText(name);
    const errorId = `${idOf(name)}-error`;
    return (
      <div className="flex flex-col gap-2" data-field={name}>
        <Label htmlFor={idOf(name)}>
          {t(name)}
          {name === "cr" ? (
            <span className="ms-1 font-normal text-muted-foreground">{t("optional")}</span>
          ) : null}
        </Label>
        {control(Boolean(error), error ? errorId : undefined)}
        {error ? (
          <p id={errorId} className="text-sm text-destructive" data-field-error={name}>
            {error}
          </p>
        ) : null}
      </div>
    );
  };

  const alert = state.error ? (
    <div role="alert" className="text-sm text-destructive" data-signup-error={state.error}>
      <p>{t(`errors.${state.error}`)}</p>
      {state.error === "account_exists" ? (
        <Link
          href={{ pathname: routes.loginBusiness, query: next ? { next } : {} }}
          data-auth-link="business-login-exists"
          className="mt-1 inline-block font-semibold text-primary underline-offset-4 hover:underline"
        >
          {t("errors.account_exists_link")}
        </Link>
      ) : null}
    </div>
  ) : null;

  if (state.step === "code" && values) {
    const codeError = errorText("code");
    return (
      <form
        key={state.seq}
        action={formAction}
        className="flex flex-col gap-4"
        noValidate
        data-step="code"
      >
        {hidden}
        {SIGNUP_FIELDS.map((name) => (
          <input key={name} type="hidden" name={name} value={values[name]} />
        ))}
        <input type="hidden" name="channel" value={values.channel} />
        <p className="text-sm text-muted-foreground">
          {t("codeSentTo", { phone: state.sentTo ?? values.phone })}
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor={idOf("code")}>{t("code")}</Label>
          <Input
            id={idOf("code")}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{4}"
            maxLength={4}
            dir="ltr"
            required
            aria-invalid={codeError || state.error === "invalid_code" ? true : undefined}
            aria-describedby={codeError ? `${idOf("code")}-error` : undefined}
          />
          {codeError ? (
            <p id={`${idOf("code")}-error`} className="text-sm text-destructive">
              {codeError}
            </p>
          ) : null}
        </div>
        {alert}
        <Button type="submit" name="intent" value="register" disabled={pending}>
          {t("register")}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button type="submit" name="intent" value="send" variant="ghost" disabled={pending}>
            {t("resend")}
          </Button>
          <Button type="submit" name="intent" value="edit" variant="ghost" disabled={pending}>
            {t("edit")}
          </Button>
        </div>
      </form>
    );
  }

  const input = (name: SignupField, props: ComponentProps<typeof Input> = {}) =>
    field(name, (invalid, describedBy) => (
      <Input
        id={idOf(name)}
        name={name}
        defaultValue={values?.[name] ?? ""}
        required={name !== "cr"}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        {...props}
      />
    ));

  return (
    <form
      key={state.seq ?? 0}
      action={formAction}
      className="flex flex-col gap-5"
      noValidate
      data-step="details"
    >
      {hidden}
      <input type="hidden" name="intent" value="send" />
      <div className="grid gap-4 sm:grid-cols-2">
        {input("fullName", { autoComplete: "name" })}
        {input("establishment", { autoComplete: "organization" })}
        {input("phone", {
          type: "tel",
          inputMode: "tel",
          autoComplete: "tel",
          dir: "ltr",
          placeholder: "05XXXXXXXX",
        })}
        {input("email", { type: "email", autoComplete: "email", dir: "ltr" })}
        {field("city", (invalid, describedBy) => (
          <select
            id={idOf("city")}
            name="city"
            defaultValue={values?.city ?? ""}
            required
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cn(selectClass, !cities.length && "text-muted-foreground")}
          >
            <option value="">{cities.length ? t("cityPlaceholder") : t("noCities")}</option>
            {cities.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </select>
        ))}
        {input("cr", { dir: "ltr" })}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("channel")}</legend>
        <div className="flex gap-6">
          {(["sms", "whatsapp"] as const).map((channel) => (
            <label key={channel} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="channel"
                value={channel}
                defaultChecked={(values?.channel ?? "sms") === channel}
                className={radio}
              />
              {t(channel)}
            </label>
          ))}
        </div>
      </fieldset>
      {alert}
      <Button type="submit" disabled={pending}>
        {t("sendCode")}
      </Button>
    </form>
  );
}
