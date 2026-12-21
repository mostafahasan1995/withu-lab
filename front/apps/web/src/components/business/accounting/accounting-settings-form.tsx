"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useRef, useState } from "react";
import { Panel } from "@/components/business/panel";
import { RichTextField } from "@/components/business/terms/rich-text-field";
import { SaveIcon } from "@/components/business/terms/terms-icons";
import { ErrorText, FormFailure, inputClass } from "@/components/business/properties/form-parts";
import type { FieldError } from "@/lib/business/properties-form";
import type { AccountingSettings } from "@/lib/business/accounting-settings";
import { saveAccountingSettingsAction } from "@/lib/business/accounting-settings-actions";
import type { AccountingState } from "@/lib/business/accounting-settings";

type Props = { initial: AccountingSettings };

const text = (v: string | string[] | undefined, fallback: string) =>
  typeof v === "string" ? v : fallback;

/** The three cards of the accounting settings page, saved together with the one button. */
export function AccountingSettingsForm({ initial }: Props) {
  const t = useTranslations("web.business.accountingSettings");
  const locale = useLocale();
  const [state, action, pending] = useActionState<AccountingState, FormData>(
    saveAccountingSettingsAction,
    {},
  );
  const v = state.values;
  const errors = state.fieldErrors ?? {};

  return (
    <form key={state.seq ?? 0} action={action} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="locale" value={locale} />
      <FormFailure state={{ error: state.error, message: state.message, seq: state.seq }} />

      {/* Card 1: documents. */}
      <Panel aria-label={t("documents.title")} className="flex flex-col gap-5">
        <CardHeader title={t("documents.title")} subtitle={t("documents.subtitle")} />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SignatureField
            label={t("documents.signature")}
            hint={t("documents.signatureHint")}
            initial={initial.signature}
            error={errors.signature}
          />
          <div className="flex flex-col gap-5">
            <ColorField
              label={t("documents.color")}
              initial={text(v?.documentColor, initial.color)}
              error={errors.documentColor}
            />
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="field-accountingManager"
                className="text-sm font-bold text-foreground"
              >
                {t("documents.manager")}
              </label>
              <input
                id="field-accountingManager"
                name="accountingManager"
                type="text"
                maxLength={255}
                autoComplete="off"
                placeholder={t("documents.managerPlaceholder")}
                defaultValue={text(v?.accountingManager, initial.manager)}
                {...(errors.accountingManager ? { "aria-invalid": true as const } : {})}
                className={inputClass}
              />
              <ErrorText id="field-accountingManager-error" error={errors.accountingManager} />
            </div>
          </div>
        </div>
      </Panel>

      {/* Card 2: sale/return policy. */}
      <Panel aria-label={t("policy.title")} className="flex flex-col gap-5">
        <CardHeader title={t("policy.title")} subtitle={t("policy.subtitle")} />
        <RichTextField
          name="salesPolicy"
          label={t("policy.label")}
          placeholder={t("policy.placeholder")}
          initial={text(v?.salesPolicy, initial.policy)}
          error={errors.salesPolicy}
        />
      </Panel>

      {/* Card 3: payment accounts. */}
      <Panel aria-label={t("payments.title")} className="flex flex-col gap-5">
        <CardHeader title={t("payments.title")} subtitle={t("payments.subtitle")} />
        {initial.payments.length ? (
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="grid grid-cols-2 gap-4 bg-muted px-4 py-3 text-xs font-bold text-muted-foreground">
              <span>{t("payments.method")}</span>
              <span>{t("payments.account")}</span>
            </div>
            <ul className="divide-y divide-border">
              {initial.payments.map((row) => (
                <li
                  key={row.id}
                  data-payment-row={row.id}
                  className="grid grid-cols-2 items-center gap-4 px-4 py-3"
                >
                  <span className="text-sm font-medium text-foreground">{row.name}</span>
                  <select
                    name={`account_${row.id}`}
                    aria-label={t("payments.accountOf", { method: row.name })}
                    defaultValue={text(v?.[`account_${row.id}`], row.accountId)}
                    className={inputClass}
                  >
                    <option value="">{t("payments.choose")}</option>
                    {row.options.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.code ? `${opt.name} — ${opt.code}` : opt.name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t("payments.empty")}</p>
        )}
      </Panel>

      <div className="flex">
        <button
          type="submit"
          disabled={pending}
          aria-disabled={pending}
          className="inline-flex h-11 min-w-32 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
          <SaveIcon className="size-4" />
        </button>
      </div>
    </form>
  );
}

function CardHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="min-w-0">
      <h2 className="text-lg font-bold text-foreground">{title}</h2>
      <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
    </div>
  );
}

/** Header/footer colour: a native colour input next to its `#RRGGBB` value. */
function ColorField({
  label,
  initial,
  error,
}: {
  label: string;
  initial: string;
  error?: FieldError;
}) {
  const [color, setColor] = useState(initial);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-bold text-foreground">{label}</span>
      <div
        className={cn(
          "flex items-center gap-3 rounded-lg border bg-card p-2",
          error ? "border-destructive" : "border-border",
        )}
      >
        <input
          type="color"
          aria-label={label}
          value={color}
          onChange={(e) => setColor(e.currentTarget.value)}
          data-color-input="documentColor"
          className="size-10 shrink-0 cursor-pointer rounded-md border border-border bg-transparent p-0"
        />
        <span
          dir="ltr"
          className="flex-1 text-end text-sm font-medium uppercase text-muted-foreground"
        >
          {color.toUpperCase()}
        </span>
      </div>
      <input type="hidden" name="documentColor" value={color} />
      <ErrorText id="field-documentColor-error" error={error} />
    </div>
  );
}

/** Signature image: a dashed drop zone with the chosen file's preview, or the saved one. */
function SignatureField({
  label,
  hint,
  initial,
  error,
}: {
  label: string;
  hint: string;
  initial: string | null;
  error?: FieldError;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(initial);
  const [name, setName] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-bold text-foreground">{label}</span>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={cn(
          "flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-muted/30 p-4 text-center transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          error ? "border-destructive" : "border-border",
        )}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt={label}
            className="max-h-28 max-w-full object-contain"
            data-signature-preview="true"
          />
        ) : (
          <>
            <span className="text-sm font-medium text-muted-foreground">{hint}</span>
            <span dir="ltr" className="text-xs text-muted-foreground">
              PNG / JPG
            </span>
          </>
        )}
        {name ? (
          <span className="mt-1 max-w-full truncate text-xs text-foreground">{name}</span>
        ) : null}
      </button>
      <input
        ref={inputRef}
        name="signature"
        type="file"
        accept="image/png,image/jpeg"
        className="sr-only"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0] ?? null;
          setName(file?.name ?? null);
          setPreview(file ? URL.createObjectURL(file) : initial);
        }}
      />
      <ErrorText id="field-signature-error" error={error} />
    </div>
  );
}
