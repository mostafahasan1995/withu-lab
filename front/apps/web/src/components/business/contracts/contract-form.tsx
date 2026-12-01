"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { Panel } from "@/components/business/panel";
import { contractEditorHtml } from "@/lib/business/contract-html";
import { saveContractAction } from "@/lib/business/contracts-actions";
import type { FieldError, FormState } from "@/lib/business/properties-form";
import { ResetIcon, SaveIcon } from "./contract-icons";
import { RichTextEditor } from "./rich-text-editor";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const labelClass = "text-sm font-bold text-foreground";

function ErrorText({ id, error }: { id: string; error: FieldError | undefined }) {
  const t = useTranslations("web.business.contracts.form.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error="true">
      {"code" in error ? t(error.code === "too_long" ? "too_long" : "required") : error.text}
    </p>
  );
}

/** What went wrong with the last save; takes the focus so it is read and seen. */
function Failure({ state }: { state: FormState }) {
  const t = useTranslations("web.business.contracts.form.failure");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) ref.current?.focus();
  }, [state.error, state.seq]);
  if (!state.error) return null;
  const key = state.error === "photos" ? "backend" : state.error;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-form-error={state.error}
      className="flex scroll-mt-24 flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
    >
      <p className="font-bold">{t(key)}</p>
      {state.message ? <p className="whitespace-pre-line">{state.message}</p> : null}
    </div>
  );
}

type Props = {
  /** The contract being edited; none for a new one. */
  contractId?: string;
  initial: Record<string, string>;
};

/** New or edited contract: name, description and the contract text. */
export function ContractForm({ contractId, initial }: Props) {
  const t = useTranslations("web.business.contracts.form");
  const locale = useLocale();
  const [state, action, pending] = useActionState<FormState, FormData>(saveContractAction, {});
  const values = state.values ?? initial;
  const errors = state.fieldErrors ?? {};
  const value = (name: string) => {
    const v = values[name];
    return typeof v === "string" ? v : "";
  };
  const text = (name: "name" | "description") => {
    const error = errors[name];
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <label htmlFor={`contract-${name}`} className={labelClass}>
          {t(`fields.${name}`)}
        </label>
        <input
          id={`contract-${name}`}
          name={name}
          type="text"
          maxLength={255}
          autoComplete="off"
          required
          defaultValue={value(name)}
          placeholder={t(`placeholders.${name}`)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `contract-${name}-error` : undefined}
          className={inputClass}
        />
        <ErrorText id={`contract-${name}-error`} error={error} />
      </div>
    );
  };

  return (
    // A new key after each answer draws the fields again with the values the server returned.
    <form key={state.seq ?? 0} action={action} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="locale" value={locale} />
      {contractId ? <input type="hidden" name="contractId" value={contractId} /> : null}
      <Failure state={state} />

      <Panel className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {text("name")}
          {text("description")}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <p id="contract-content-label" className={labelClass}>
            {t("fields.content")}
          </p>
          <RichTextEditor
            name="content"
            initialHtml={contractEditorHtml(value("content"))}
            labelId="contract-content-label"
            placeholder={t("placeholders.content")}
            invalid={Boolean(errors.content)}
            describedBy={errors.content ? "contract-content-error" : undefined}
          />
          <ErrorText id="contract-content-error" error={errors.content} />
        </div>
      </Panel>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          disabled={pending}
          aria-disabled={pending}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          <SaveIcon className="size-4" />
          {pending ? t("saving") : t("save")}
        </button>
        <button
          type="reset"
          className={cn(
            "inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border bg-card px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          <ResetIcon className="size-4" />
          {contractId ? t("revert") : t("reset")}
        </button>
      </div>
    </form>
  );
}
