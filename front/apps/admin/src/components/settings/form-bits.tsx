"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import type { Failure } from "@/lib/settings/backend";
import type { FieldError } from "@/lib/settings/banners";
import { InfoIcon } from "./settings-icons";

/** Shared pieces of the settings forms: field frame, error text, failure box and buttons. */

export const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
export const labelClass = "text-sm font-bold text-foreground";

export function FieldErrorText({ id, error }: { id: string; error: FieldError | undefined }) {
  const t = useTranslations("admin.settings.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error={error}>
      {t(error)}
    </p>
  );
}

/** What went wrong with the last save; takes the focus so it is read out. */
export function FailureBox({
  error,
  message,
  seq,
}: {
  error: Failure | "invalid" | undefined;
  message?: string;
  seq?: number;
}) {
  const t = useTranslations("admin.settings.failure");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) ref.current?.focus();
  }, [error, seq]);
  if (!error) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-form-error={error}
      className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
    >
      <p className="font-bold">{t(error)}</p>
      {message ? <p className="whitespace-pre-line">{message}</p> : null}
    </div>
  );
}

/** Footer of an add / edit dialog: the primary and cancel buttons, and the edit note. */
export function DialogFooter({
  submitLabel,
  pending,
  cancel,
  note,
}: {
  submitLabel: string;
  pending: boolean;
  cancel: React.ReactNode;
  /** "تُحفظ التعديلات بعد التأكيد" (edit dialogs). */
  note?: string;
}) {
  const t = useTranslations("admin.settings.dialog");
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 sm:px-6">
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        data-action="submit"
        className="inline-flex h-[2.625rem] min-w-[6.125rem] items-center justify-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {pending ? t("saving") : submitLabel}
      </button>
      {cancel}
      {note ? (
        <p className="ms-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          <InfoIcon className="size-3.5" />
          {note}
        </p>
      ) : null}
    </div>
  );
}

export const cancelClass =
  "inline-flex h-[2.625rem] items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-bold text-foreground hover:bg-accent";

export const fieldClass = (wide?: boolean) =>
  cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2");
