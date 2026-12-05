"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { ImageIcon } from "@/components/business/icons";
import { FolderIcon } from "@/components/business/warehouses/warehouse-icons";
import {
  BRANDING_ACCEPT,
  BRANDING_FIELDS,
  BRANDING_MAX_BYTES,
  brandingProblem,
  type BrandingField,
  type BrandingFormState,
  type BrandingProblem,
} from "@/lib/business/account-settings";
import { saveBrandingAction } from "@/lib/business/account-settings-actions";
import { settingsCard } from "./settings-parts";

type Picked = { name: string; src: string | null; problem: BrandingProblem | null };

function Zone({
  field,
  current,
  picked,
  problem,
  onPick,
}: {
  field: BrandingField;
  /** `/media/…` of the saved image, or null. */
  current: string | null;
  picked: Picked | null;
  problem: BrandingProblem | null;
  onPick: (field: BrandingField, file: File | null) => void;
}) {
  const t = useTranslations("web.business.accountSettings.branding");
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const shown = picked?.src ?? (picked ? null : current);
  const inputId = `branding-${field}`;
  const errorId = `${inputId}-error`;

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    const input = inputRef.current;
    if (!file || !input) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    onPick(field, file);
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2" data-branding={field}>
      <span className="text-sm font-bold text-foreground">{t(`fields.${field}`)}</span>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          "flex min-h-36 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-muted/30 p-5 text-center transition-colors",
          over && "border-primary bg-accent",
          problem && "border-destructive",
        )}
      >
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- a same-origin /media or blob: preview; next/image would add style=""
          <img
            src={shown}
            alt={t("preview", { name: t(`fields.${field}`) })}
            className="max-h-28 w-auto max-w-full rounded-md object-contain"
            data-branding-preview={picked ? "new" : "saved"}
          />
        ) : (
          <ImageIcon className="size-9 text-primary" />
        )}
        <span className="text-sm font-bold text-foreground">
          {picked ? picked.name : t("choose")}
        </span>
        <label
          htmlFor={inputId}
          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-4 text-xs font-bold text-primary hover:bg-accent focus-within:ring-2 focus-within:ring-ring"
        >
          <FolderIcon className="size-4" />
          {t("browse")}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          name={field}
          type="file"
          accept={BRANDING_ACCEPT}
          className="sr-only"
          aria-describedby={problem ? errorId : `${inputId}-hint`}
          aria-invalid={problem ? true : undefined}
          onChange={(event) => onPick(field, event.target.files?.[0] ?? null)}
        />
      </div>
      {problem ? (
        <p id={errorId} className="text-xs font-medium text-destructive" data-field-error="true">
          {t(`errors.${problem}`, { max: BRANDING_MAX_BYTES / (1024 * 1024) })}
        </p>
      ) : (
        <p id={`${inputId}-hint`} className="text-xs text-muted-foreground">
          {t("hint", { max: BRANDING_MAX_BYTES / (1024 * 1024) })}
        </p>
      )}
    </div>
  );
}

/**
 * "ختم وشعار المنشأة" (design business-account 02): the stamp and the logo of the business
 * (printed on its invoices). Each zone takes one JPEG / PNG / WebP (picked or dropped); "حفظ"
 * uploads the picked ones with a server action (works without JavaScript).
 */
export function BrandingForm({
  current,
}: {
  current: Record<BrandingField, string | null>;
}) {
  const t = useTranslations("web.business.accountSettings.branding");
  const tf = useTranslations("web.business.pricing.common.failure");
  const locale = useLocale();
  const [state, action, pending] = useActionState<BrandingFormState, FormData>(
    saveBrandingAction,
    {},
  );
  const seq = state.seq ?? 0;
  // React empties the file inputs after each answer of the action: the picks of an older
  // answer are dropped with them.
  const [picks, setPicks] = useState<{ seq: number; files: Partial<Record<BrandingField, Picked>> }>(
    { seq, files: {} },
  );
  const picked = picks.seq === seq ? picks.files : {};
  const failureRef = useRef<HTMLDivElement>(null);
  const failed = state.error && state.error !== "invalid";
  useEffect(() => {
    if (failed) failureRef.current?.focus();
  }, [failed, state.seq]);
  // Previews are blob: URLs; they are released when replaced and when the page goes.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const onPick = (field: BrandingField, file: File | null) => {
    const now = { ...picked };
    const old = now[field]?.src;
    if (old) URL.revokeObjectURL(old);
    if (!file) {
      delete now[field];
    } else {
      const problem = brandingProblem(file);
      const src = problem ? null : URL.createObjectURL(file);
      if (src) urls.current.push(src);
      now[field] = { name: file.name, src, problem };
    }
    setPicks({ seq, files: now });
  };

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <section aria-labelledby="branding-title" className={cn(settingsCard, "flex flex-col gap-4")}>
        <h2 id="branding-title" className="sr-only">
          {t("title")}
        </h2>
        {failed ? (
          <div
            ref={failureRef}
            tabIndex={-1}
            role="alert"
            data-form-error={state.error}
            className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
          >
            <p className="font-bold">
              {state.error === "empty" ? t("empty") : state.error ? tf(state.error) : null}
            </p>
            {state.message ? <p>{state.message}</p> : null}
          </div>
        ) : null}
        <div className="flex flex-col gap-4 md:flex-row">
          {BRANDING_FIELDS.map((field) => (
            <Zone
              key={field}
              field={field}
              current={current[field]}
              picked={picked[field] ?? null}
              problem={picked[field]?.problem ?? state.fieldErrors?.[field] ?? null}
              onPick={onPick}
            />
          ))}
        </div>
      </section>
      <div>
        <button
          type="submit"
          disabled={pending || Object.values(picked).some((p) => p?.problem)}
          aria-busy={pending || undefined}
          data-save-branding="true"
          className="inline-flex h-11 min-w-32 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pending ? t("saving") : t("save")}
        </button>
      </div>
    </form>
  );
}
