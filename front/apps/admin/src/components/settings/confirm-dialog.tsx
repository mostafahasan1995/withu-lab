"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { CloseIcon } from "@/components/icons";
import { Link } from "@/i18n/navigation";
import type { Failure } from "@/lib/settings/backend";
import { DialogFrame } from "./dialog-frame";
import { FailureBox } from "./form-bits";
import { TrashIcon } from "./settings-icons";

type State = { error?: Failure | "invalid"; message?: string; seq?: number };

/**
 * The delete question (design banners-s-2): trash icon, question, warning, "تأكيد" and
 * "إلغاء". The server action deletes and comes back to the page with a notice.
 */
export function ConfirmDeleteDialog({
  name,
  title,
  body,
  closeHref,
  action,
  fields,
}: {
  /** `data-dialog` of the panel. */
  name: string;
  title: string;
  body: string;
  closeHref: string;
  action: (prev: State, form: FormData) => Promise<State>;
  /** Hidden fields of the form (the id, the footer id, the page to come back to). */
  fields: Record<string, string>;
}) {
  const t = useTranslations("admin.settings.dialog");
  const locale = useLocale();
  const [state, formAction, pending] = useActionState<State, FormData>(action, {});
  return (
    <DialogFrame
      closeHref={closeHref}
      labelledBy={`${name}-title`}
      describedBy={`${name}-body`}
      size="confirm"
      name={name}
    >
      <Link
        href={closeHref}
        scroll={false}
        aria-label={t("close")}
        data-action="close"
        className="absolute end-4 top-4 flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
      >
        <CloseIcon className="size-4" />
      </Link>
      <form
        action={formAction}
        className="flex flex-col items-center gap-3 px-5 pb-5 pt-6 text-center"
      >
        <input type="hidden" name="locale" value={locale} />
        {Object.entries(fields).map(([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
        <span className="flex size-[2.875rem] items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <TrashIcon className="size-5" />
        </span>
        <h2 id={`${name}-title`} className="text-base font-bold text-foreground">
          {title}
        </h2>
        <p id={`${name}-body`} className="text-xs text-muted-foreground">
          {body}
        </p>
        <div className="w-full">
          <FailureBox error={state.error} message={state.message} seq={state.seq} />
        </div>
        <div className="mt-2 grid w-full grid-cols-2 gap-3">
          <button
            type="submit"
            disabled={pending}
            aria-busy={pending || undefined}
            data-action="confirm"
            className="inline-flex h-[2.125rem] items-center justify-center rounded-lg bg-destructive px-4 text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {pending ? t("deleting") : t("confirm")}
          </button>
          <Link
            href={closeHref}
            scroll={false}
            data-action="cancel"
            className="inline-flex h-[2.125rem] items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-bold text-foreground hover:bg-accent"
          >
            {t("cancel")}
          </Link>
        </div>
      </form>
    </DialogFrame>
  );
}
