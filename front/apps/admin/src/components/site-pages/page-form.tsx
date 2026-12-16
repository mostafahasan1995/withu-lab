"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveSitePageAction } from "@/lib/site-pages/actions";
import { isDirty, valuesOf } from "@/lib/site-pages/form";
import type {
  ActionResult,
  FieldError,
  PageField,
  PageValues,
  SitePage,
  SitePageKey,
} from "@/lib/site-pages/types";
import { HeroIcon, InfoIcon } from "./icons";
import {
  Field,
  GradientSwatch,
  inputClass,
  NS,
  primaryButton,
  SectionCard,
  toolButton,
  useFieldError,
} from "./parts";

type Errors = Partial<Record<PageField, FieldError>>;

/**
 * The hero (and contact details) form state. Nothing is saved while typing: a save bar appears
 * as soon as a field differs from the stored value (the designs have no save button).
 */
export function usePageForm(
  initial: SitePage,
  onSaved: (page: SitePage) => void,
  onFailed: (result: Exclude<ActionResult, { ok: true }>) => void,
) {
  const locale = useLocale();
  const [saved, setSaved] = useState<PageValues>(() => valuesOf(initial));
  const [values, setValues] = useState<PageValues>(saved);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, startSaving] = useTransition();
  const dirty = isDirty(saved, values, initial.key);

  // Leaving the page with unsaved changes asks first (browser dialog).
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (field: PageField, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const save = () =>
    startSaving(async () => {
      const result = await saveSitePageAction(locale, initial.key, values);
      if (result.ok) {
        const next = valuesOf(result.page);
        setSaved(next);
        setValues(next);
        setErrors({});
        onSaved(result.page);
      } else {
        setErrors((result.fieldErrors ?? {}) as Errors);
        onFailed(result);
      }
    });

  const discard = () => {
    setValues(saved);
    setErrors({});
  };

  /** Keeps the stored values in step when another write answered the page. */
  const sync = (page: SitePage) => setSaved(valuesOf(page));

  return { values, set, errors, dirty, saving, save, discard, sync };
}

type Form = ReturnType<typeof usePageForm>;

/** "لون الهيرو": the gradient swatch; a click opens the two colours (start and end). */
function HeroColorField({ form }: { form: Form }) {
  const t = useTranslations(`${NS}.hero`);
  const errorText = useFieldError();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { colorFrom, colorTo } = form.values;
  const error = errorText(form.errors.colorFrom ?? form.errors.colorTo);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <Field id="hero-color" label={t("fields.color")} error={error}>
      <div ref={box} className="relative">
        <button
          id="hero-color"
          type="button"
          aria-expanded={open}
          aria-controls="hero-color-panel"
          onClick={() => setOpen((v) => !v)}
          className={cn(
            inputClass(Boolean(error)),
            "flex cursor-pointer items-center gap-3 px-1.5 text-start",
          )}
        >
          <GradientSwatch from={colorFrom} to={colorTo} className="h-6 w-24 shrink-0" />
          <span className="flex-1 text-sm text-foreground">{t("gradient")}</span>
        </button>
        {open ? (
          <div
            id="hero-color-panel"
            data-color-panel
            className="absolute inset-x-0 top-full z-20 mt-2 flex flex-col gap-3 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg sm:flex-row"
          >
            {(["colorFrom", "colorTo"] as const).map((field) => (
              <label key={field} className="flex flex-1 items-center gap-3 text-xs font-medium">
                <input
                  id={`hero-${field}`}
                  type="color"
                  value={form.values[field]}
                  onChange={(event) => form.set(field, event.target.value)}
                  className="h-9 w-12 shrink-0 cursor-pointer rounded-md border border-border bg-card"
                />
                <span className="flex flex-col">
                  <span className="text-foreground">{t(field)}</span>
                  <span dir="ltr" className="text-start text-muted-foreground uppercase">
                    {form.values[field]}
                  </span>
                </span>
              </label>
            ))}
          </div>
        ) : null}
      </div>
    </Field>
  );
}

/** "الهيرو": title, description, badge and colour, in the design's grid (two columns on wide screens). */
export function HeroCard({ form }: { form: Form }) {
  const t = useTranslations(`${NS}.hero`);
  const errorText = useFieldError();
  const text = (field: "heroTitle" | "heroDescription" | "heroBadge", name: string) => {
    const error = errorText(form.errors[field]);
    return (
      <Field id={`hero-${name}`} label={t(`fields.${name}`)} error={error}>
        <input
          id={`hero-${name}`}
          name={field}
          value={form.values[field]}
          onChange={(event) => form.set(field, event.target.value)}
          placeholder={t(`placeholders.${name}`)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `hero-${name}-error` : undefined}
          className={inputClass(Boolean(error))}
        />
      </Field>
    );
  };
  return (
    <SectionCard id="hero" icon={<HeroIcon className="size-5" />} title={t("title")}>
      <div className="grid gap-x-3 gap-y-4 md:grid-cols-2">
        {text("heroTitle", "title")}
        {text("heroDescription", "description")}
        {text("heroBadge", "badge")}
        <HeroColorField form={form} />
      </div>
    </SectionCard>
  );
}

/** "المعلومات" of the contact page: e-mail, mobile, working hours. */
export function InfoCard({ form }: { form: Form }) {
  const t = useTranslations(`${NS}.info`);
  const errorText = useFieldError();
  const input = (
    field: "email" | "phone" | "workingHours",
    type: "email" | "tel" | "text",
    className?: string,
  ) => {
    const error = errorText(form.errors[field]);
    return (
      <Field id={`info-${field}`} label={t(`fields.${field}`)} error={error} className={className}>
        <input
          id={`info-${field}`}
          name={field}
          type={type}
          dir={type === "text" ? undefined : "ltr"}
          value={form.values[field]}
          onChange={(event) => form.set(field, event.target.value)}
          placeholder={t(`placeholders.${field}`)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `info-${field}-error` : undefined}
          className={cn(inputClass(Boolean(error)), type === "text" ? null : "text-end")}
        />
      </Field>
    );
  };
  return (
    <SectionCard id="info" icon={<InfoIcon className="size-5" />} title={t("title")}>
      <div className="grid gap-x-3 gap-y-4 md:grid-cols-2">
        {input("email", "email")}
        {input("phone", "tel")}
        {input("workingHours", "text", "md:col-span-2")}
      </div>
    </SectionCard>
  );
}

/** Shown while the hero (or contact details) differ from what is stored: discard or save. */
export function SaveBar({ form, keyName }: { form: Form; keyName: SitePageKey }) {
  const t = useTranslations(`${NS}.saveBar`);
  if (!form.dirty && !form.saving) return null;
  return (
    <div
      data-save-bar={keyName}
      className="sticky bottom-4 z-30 flex flex-col gap-3 rounded-xl border border-border-strong bg-card px-4 py-3 shadow-lg sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm font-medium text-foreground">{t("dirty")}</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={form.discard}
          disabled={form.saving}
          className={cn(toolButton, "h-9 px-4")}
        >
          {t("discard")}
        </button>
        <button
          type="button"
          onClick={form.save}
          disabled={form.saving}
          data-save
          className={cn(primaryButton, "h-9")}
        >
          {form.saving ? t("saving") : t("save")}
        </button>
      </div>
    </div>
  );
}
