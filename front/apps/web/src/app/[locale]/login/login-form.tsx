"use client";

import { Button, Input, Label } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useState } from "react";
import { loginAction, type LoginField, type LoginState, type PhoneActor } from "@/lib/auth-actions";
import { phoneDigits } from "@/lib/saudi-phone";

type Props = {
  locale: string;
  next?: string;
  /** Which sign-in form this is: users (ordinary) or business accounts. */
  actor: PhoneActor;
  /** Email + password is for users only. */
  method: "phone" | "email";
};

/** A new code for the same phone waits this long (the backend refuses it sooner, 429). */
export const RESEND_SECONDS = 60;

const radio = "size-4 accent-primary";

/** Message key under `web.login.errors` of a refused field. */
const FIELD_MESSAGES: Record<LoginField, Record<"required" | "invalid", string>> = {
  phone: { required: "phoneRequired", invalid: "phoneInvalid" },
  email: { required: "emailRequired", invalid: "emailInvalid" },
  password: { required: "passwordRequired", invalid: "passwordRequired" },
  code: { required: "codeRequired", invalid: "codeInvalid" },
};

/**
 * One of the two sign-in forms: phone OTP for users and business accounts, or email + password
 * for users. Works without JavaScript. Typed values stay after an error (client state); each
 * field has its own message, and a backend failure (wrong code or password, too many requests)
 * shows under the form.
 */
export function LoginForm({ locale, next, actor, method }: Props) {
  const t = useTranslations("web.login");
  const te = useTranslations("common.auth.errors");
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
    </>
  );
  const fieldError = (name: LoginField) => state.fields?.[name];
  const aria = (name: LoginField) =>
    fieldError(name) ? { "aria-invalid": true as const, "aria-describedby": `${name}-error` } : {};
  const errorOf = (name: LoginField) => {
    const code = fieldError(name);
    return code ? (
      <p id={`${name}-error`} className="text-sm text-destructive" data-field-error={name}>
        {t(`errors.${FIELD_MESSAGES[name][code]}`)}
      </p>
    ) : null;
  };
  const failure = (codeStep = false) =>
    state.error ? (
      <p role="alert" className="text-sm text-destructive" data-login-error={state.error}>
        {codeStep && state.error === "invalid_credentials"
          ? t("errors.codeWrong")
          : te(state.error)}
      </p>
    ) : null;

  if (method === "email" && actor === "ordinary") {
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
            value={email}
            onChange={(e) => setEmail(e.currentTarget.value)}
            {...aria("email")}
          />
          {errorOf("email")}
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
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
            {...aria("password")}
          />
          {errorOf("password")}
        </div>
        <p className="text-xs text-muted-foreground">{t("emailNote")}</p>
        {failure()}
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
            {...aria("code")}
          />
          {errorOf("code")}
        </div>
        {failure(true)}
        <Button type="submit" name="intent" value="verify" disabled={pending}>
          {t("verify")}
        </Button>
        {/* Drawn again for every code sent, so the minute starts over. */}
        <ResendButton key={state.sentAt ?? 0} pending={pending} />
      </form>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {hidden}
      <input type="hidden" name="intent" value="send" />
      <input type="hidden" name="actor" value={actor} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="phone">{t("phone")}</Label>
        <Input
          id="phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          dir="ltr"
          required
          value={phone}
          onChange={(e) => setPhone(phoneDigits(e.currentTarget.value))}
          placeholder="05XXXXXXXX"
          {...aria("phone")}
        />
        {errorOf("phone")}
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
      {failure()}
      <Button type="submit" disabled={pending}>
        {t("sendCode")}
      </Button>
    </form>
  );
}

/** "Resend the code", usable a minute after the last code was sent; counts the seconds down. */
function ResendButton({ pending }: { pending: boolean }) {
  const t = useTranslations("web.login");
  const [left, setLeft] = useState(RESEND_SECONDS);
  useEffect(() => {
    const end = Date.now() + RESEND_SECONDS * 1000;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <Button
      type="submit"
      name="intent"
      value="send"
      variant="ghost"
      disabled={pending || left > 0}
      data-resend-wait={left}
    >
      {left > 0 ? t("resendIn", { seconds: left }) : t("resend")}
    </Button>
  );
}
