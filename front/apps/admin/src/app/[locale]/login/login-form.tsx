"use client";

import { Button, Input, Label } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { loginAction, type LoginState } from "@/lib/auth-actions";

type Props = { locale: string; next?: string };

export function LoginForm({ locale, next }: Props) {
  const t = useTranslations("admin.login");
  const te = useTranslations("common.auth.errors");
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="identifier">{t("email")}</Label>
        <Input
          id="identifier"
          name="identifier"
          autoComplete="username"
          dir="ltr"
          required
          defaultValue={state.identifier}
          aria-describedby="identifier-hint"
          aria-invalid={state.error ? true : undefined}
        />
        <p id="identifier-hint" className="text-xs text-muted-foreground">
          {t("emailHint")}
        </p>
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
          aria-invalid={state.error ? true : undefined}
        />
      </div>
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {te(state.error)}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {t("submit")}
      </Button>
    </form>
  );
}
