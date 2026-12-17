"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { sendContactMessageAction } from "@/lib/content/contact-actions";
import {
  checkContact,
  contactValuesOf,
  CONTACT_FIELDS,
  CONTACT_LIMITS,
  type ContactErrors,
  type ContactField,
  type ContactState,
} from "@/lib/content/contact";
import { SendIcon } from "./icons";

const idOf = (field: ContactField) => `contact-${field}`;

const control =
  "w-full rounded-lg border border-border bg-muted/40 px-4 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none aria-invalid:border-destructive";

/**
 * «تواصل معنا» form (design A-04): full name, e-mail, mobile and the message. Checked here
 * first (same rules as the backend), then sent by a server action; a sent message shows a
 * thank-you line and clears the form, a failure keeps what the user wrote. Works without JS.
 */
export function ContactForm({ locale }: { locale: string }) {
  const t = useTranslations("web.content.contact.form");
  const [state, formAction, pending] = useActionState<ContactState, FormData>(
    sendContactMessageAction,
    {},
  );
  // Errors found here before sending (nothing is sent then); cleared by the next valid submit.
  const [local, setLocal] = useState<ContactErrors | null>(null);
  const status = useRef<HTMLDivElement>(null);
  const errors = local ?? state.fieldErrors ?? {};
  const apiErrors = local ? {} : (state.apiErrors ?? {});

  useEffect(() => {
    if (state.result === "sent") status.current?.focus();
    if (state.result === "fields") {
      const first = CONTACT_FIELDS.find((f) => state.fieldErrors?.[f] || state.apiErrors?.[f]);
      if (first) document.getElementById(idOf(first))?.focus();
    }
  }, [state]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    const found = checkContact(contactValuesOf(new FormData(event.currentTarget)));
    const first = CONTACT_FIELDS.find((field) => found[field]);
    if (first) {
      event.preventDefault();
      setLocal(found);
      document.getElementById(idOf(first))?.focus();
    } else {
      setLocal(null);
    }
  };

  const errorText = (field: ContactField) => {
    const rule = errors[field];
    if (rule) return t(`errors.${field}.${rule}`);
    return apiErrors[field] ?? null;
  };

  const field = (
    name: ContactField,
    input: (props: {
      id: string;
      name: ContactField;
      defaultValue: string;
      "aria-invalid"?: true;
      "aria-describedby"?: string;
    }) => ReactNode,
  ) => {
    const error = errorText(name);
    const errorId = `${idOf(name)}-error`;
    return (
      <div className="flex flex-col gap-2" data-field={name}>
        <label htmlFor={idOf(name)} className="text-sm font-bold text-foreground">
          {t(name)}
        </label>
        {input({
          id: idOf(name),
          name,
          defaultValue: state.values?.[name] ?? "",
          "aria-invalid": error ? true : undefined,
          "aria-describedby": error ? errorId : undefined,
        })}
        {error ? (
          <p id={errorId} data-field-error={name} className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    );
  };

  const alert =
    state.result && state.result !== "sent" && !local ? (
      <p role="alert" data-contact-error={state.result} className="text-sm text-destructive">
        {t(`errors.${state.result}`)}
      </p>
    ) : null;

  return (
    <form
      key={state.seq ?? 0}
      action={formAction}
      onSubmit={onSubmit}
      noValidate
      aria-label={t("label")}
      data-contact-form
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <input type="hidden" name="locale" value={locale} />
      {field("name", (props) => (
        <input
          {...props}
          autoComplete="name"
          maxLength={CONTACT_LIMITS.name + 50}
          placeholder={t("namePlaceholder")}
          className={cn(control, "h-12")}
        />
      ))}
      {field("email", (props) => (
        <input
          {...props}
          type="email"
          dir="ltr"
          autoComplete="email"
          inputMode="email"
          placeholder={t("emailPlaceholder")}
          className={cn(control, "h-12 text-start rtl:text-end")}
        />
      ))}
      {field("phone", (props) => (
        <input
          {...props}
          type="tel"
          dir="ltr"
          autoComplete="tel"
          inputMode="tel"
          maxLength={20}
          placeholder={t("phonePlaceholder")}
          className={cn(control, "h-12 text-start rtl:text-end")}
        />
      ))}
      {field("message", (props) => (
        <textarea
          {...props}
          rows={5}
          maxLength={CONTACT_LIMITS.message + 100}
          placeholder={t("messagePlaceholder")}
          className={cn(control, "min-h-32 resize-y py-3 leading-6")}
        />
      ))}

      <div
        ref={status}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        className="focus:outline-none"
      >
        {state.result === "sent" && !local ? (
          <p
            data-contact-sent
            className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm font-bold text-success"
          >
            {t("sent")}
          </p>
        ) : null}
      </div>
      {alert}

      <button
        type="submit"
        disabled={pending}
        data-contact-submit
        className="inline-flex h-12 items-center justify-center gap-2 self-start rounded-lg bg-primary px-7 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
      >
        {pending ? t("sending") : t("submit")}
        <SendIcon className="size-4 rtl:-scale-x-100" />
      </button>
    </form>
  );
}
