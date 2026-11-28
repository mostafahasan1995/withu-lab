"use client";

import { Button, Input, Label } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { loginAction, type LoginState } from "@/lib/auth-actions";

type Props = { locale: string; next?: string; method: "phone" | "email" };

const radio = "size-4 accent-primary";

/** Phone OTP (business or ordinary) or email + password (ordinary). Works without JavaScript. */
export function LoginForm({ locale, next, method }: Props) {
  const t = useTranslations("web.login");
  const te = useTranslations("common.auth.errors");
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
    </>
  );
  const error = state.error ? (
    <p role="alert" className="text-sm text-destructive">
      {te(state.error)}
    </p>
  ) : null;
  const invalid = state.error ? true : undefined;

  if (method === "email") {
    return (
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        {hidden}
        <input type="hidden" name="intent" value="email" />
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">{t("email")}</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            dir="ltr"
            required
            defaultValue={state.email}
            aria-invalid={invalid}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">{t("password")}</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            dir="ltr"
            required
            minLength={6}
            aria-invalid={invalid}
          />
        </div>
        <p className="text-xs text-muted-foreground">{t("emailNote")}</p>
        {error}
        <Button type="submit" disabled={pending}>
          {t("submit")}
        </Button>
      </form>
    );
  }

  if (state.step === "code" && state.phone && state.actor) {
    return (
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        {hidden}
        <input type="hidden" name="actor" value={state.actor} />
        <input type="hidden" name="channel" value={state.channel ?? "sms"} />
        <input type="hidden" name="phone" value={state.phone} />
        <p className="text-sm text-muted-foreground">
          {t("codeSentTo", { phone: state.sentTo ?? state.phone })}
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">{t("code")}</Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{4}"
            maxLength={4}
            dir="ltr"
            required
            aria-invalid={invalid}
          />
        </div>
        {error}
        <Button type="submit" name="intent" value="verify" disabled={pending}>
          {t("verify")}
        </Button>
        <Button type="submit" name="intent" value="send" variant="ghost" disabled={pending}>
          {t("sendCode")}
        </Button>
      </form>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {hidden}
      <input type="hidden" name="intent" value="send" />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("accountType")}</legend>
        <div className="flex gap-6">
          {(["ordinary", "business"] as const).map((actor) => (
            <label key={actor} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="actor"
                value={actor}
                defaultChecked={(state.actor ?? "ordinary") === actor}
                className={radio}
              />
              {t(actor)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="phone">{t("phone")}</Label>
        <Input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          required
          placeholder="05XXXXXXXX"
          aria-invalid={invalid}
        />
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
                defaultChecked={(state.channel ?? "sms") === channel}
                className={radio}
              />
              {t(channel)}
            </label>
          ))}
        </div>
      </fieldset>
      {error}
      <Button type="submit" disabled={pending}>
        {t("sendCode")}
      </Button>
    </form>
  );
}
