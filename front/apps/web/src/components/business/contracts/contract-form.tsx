"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { Panel } from "@/components/business/panel";
import { contractEditorHtml } from "@/lib/business/contract-html";
import { isContractFieldValid, showContractFailure } from "@/lib/business/contracts";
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

/**
 * What went wrong with the last save; takes the focus so it is read and seen. Hidden once the
 * fields it was about are all valid again (`visible`).
 */
function Failure({ state, visible }: { state: FormState; visible: boolean }) {
  const t = useTranslations("web.business.contracts.form.failure");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) ref.current?.focus();
  }, [state.error, state.seq]);
  if (!state.error || !visible) return null;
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
  // Fields fixed since the last answer: their errors are no longer shown (until the next save).
  const seq = state.seq ?? 0;
  const [fixed, setFixed] = useState<{ seq: number; fields: string[] }>({ seq, fields: [] });
  const fixedFields = fixed.seq === seq ? fixed.fields : [];
  const errors = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(([field]) => !fixedFields.includes(field)),
  );
  const check = (field: string, value: string) => {
    if (!state.fieldErrors?.[field] || fixedFields.includes(field)) return;
    if (isContractFieldValid(field, value)) setFixed({ seq, fields: [...fixedFields, field] });
  };
  const failureVisible = showContractFailure(
    state.error,
    Object.keys(errors).length,
    state.message,
  );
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
          onChange={(event) => check(name, event.target.value)}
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
    <form
      key={state.seq ?? 0}
      action={action}
      noValidate
      // Reset puts the values of the last answer back, so its errors come back too.
      onReset={() => setFixed({ seq, fields: [] })}
      className="flex flex-col gap-6"
    >
      <input type="hidden" name="locale" value={locale} />
      {contractId ? <input type="hidden" name="contractId" value={contractId} /> : null}
      <Failure state={state} visible={failureVisible} />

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
            onChange={(html) => check("content", html)}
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
