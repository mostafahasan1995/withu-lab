"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { IconComponent } from "@/components/business/icons";
import type { WizardErrorCode } from "@/lib/business/wizard";
import { MinusIcon } from "./wizard-icons";
import { PlusIcon } from "@/components/business/icons";

/** Building blocks of the add wizard steps (semantic tokens only, logical directions). */

export const inputClass =
  "h-12 w-full min-w-0 rounded-lg border border-border bg-card px-4 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive disabled:bg-muted disabled:text-muted-foreground";
export const textareaClass =
  "min-h-36 w-full min-w-0 rounded-lg border border-border bg-card px-4 py-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
export const labelClass = "text-sm font-bold text-foreground";
const cardBase =
  "relative flex cursor-pointer rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-2 has-focus-visible:ring-ring";
const iconBox =
  "flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary";

/** Title and text on one side, the step's fields on the other (stacked on phones). */
export function StepLayout({
  title,
  text,
  eyebrow,
  children,
  aside,
}: {
  title: string;
  text?: string;
  eyebrow?: string;
  children: ReactNode;
  /** A third column (the preview step). */
  aside?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "mx-auto grid w-full max-w-[75rem] items-center gap-8 px-4 py-8 sm:px-8 lg:gap-16 lg:py-12",
        aside ? "lg:grid-cols-[1fr_auto_1fr]" : "lg:grid-cols-2",
      )}
    >
      <header className="flex flex-col gap-4">
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <h1 className="text-2xl leading-snug font-bold text-foreground sm:text-3xl" id="step-title">
          {title}
        </h1>
        {text ? <p className="text-base leading-8 text-muted-foreground">{text}</p> : null}
      </header>
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
      {aside ? <div className="flex min-w-0 flex-col gap-6">{aside}</div> : null}
    </div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-xs font-bold text-primary">
      <span aria-hidden="true" className="h-px w-6 bg-highlight" />
      {children}
    </p>
  );
}

export function ErrorLine({ id, code }: { id: string; code: WizardErrorCode | undefined }) {
  const t = useTranslations("web.business.wizard.errors");
  if (!code || code === "required") return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error={code}>
      {t(code)}
    </p>
  );
}

/** Label + control + optional hint and error. */
export function Field({
  id,
  label,
  error,
  hint,
  required = false,
  children,
}: {
  id: string;
  label: string;
  error?: WizardErrorCode;
  hint?: ReactNode;
  /** Marks the label: "Next" waits until the field is filled. */
  required?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("web.business.wizard");
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className={labelClass}>
        {label}
        {required ? (
          <span className="ms-1 text-destructive" title={t("requiredMark")}>
            <span aria-hidden="true">*</span>
            <span className="sr-only">{` (${t("requiredMark")})`}</span>
          </span>
        ) : null}
      </label>
      {children}
      {hint}
      <ErrorLine id={`${id}-error`} code={error} />
    </div>
  );
}

/** A text input with a unit after the value ("SAR", "%", "hour"). */
export function SuffixInput({
  id,
  value,
  onChange,
  suffix,
  placeholder,
  error,
  disabled,
  inputMode = "numeric",
  label,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  suffix: string;
  placeholder?: string;
  error?: WizardErrorCode;
  disabled?: boolean;
  inputMode?: "numeric" | "decimal";
  label?: string;
}) {
  const invalid = Boolean(error && error !== "required" && value !== "");
  return (
    <div className="relative">
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        inputMode={inputMode}
        dir="ltr"
        placeholder={placeholder ?? "0"}
        disabled={disabled}
        aria-label={label}
        {...(invalid ? { "aria-invalid": true as const } : {})}
        className={cn(inputClass, "pe-16 text-end")}
      />
      <span className="pointer-events-none absolute inset-y-0 end-4 flex items-center text-xs font-bold text-foreground">
        {suffix}
      </span>
    </div>
  );
}

/** One choice of a group: a card with an icon, a title and a text, a radio or a checkbox. */
export function ChoiceCard({
  type,
  name,
  checked,
  onChange,
  title,
  text,
  icon: IconOf,
  layout = "row",
  extra,
}: {
  type: "radio" | "checkbox";
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  text?: string | null;
  icon?: IconComponent;
  /** `row`: icon, texts, control in a line; `stack`: control and icon on top, texts below. */
  layout?: "row" | "stack";
  extra?: ReactNode;
}) {
  const control = (
    <input
      type={type}
      name={name}
      checked={checked}
      onChange={onChange}
      className={cn("size-5 shrink-0 accent-primary", type === "checkbox" && "rounded")}
    />
  );
  if (layout === "stack") {
    return (
      <label className={cn(cardBase, "min-h-24 flex-col gap-2")}>
        <span className="flex items-start justify-between gap-2">
          {IconOf ? <IconOf className="size-6 text-primary" /> : <span />}
          {control}
        </span>
        <span className="text-sm font-bold text-foreground">{title}</span>
        {text ? <span className="text-xs text-muted-foreground">{text}</span> : null}
        {extra}
      </label>
    );
  }
  return (
    <label className={cn(cardBase, "items-center gap-4")}>
      {IconOf ? (
        <span className={iconBox}>
          <IconOf className="size-5" />
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm font-bold text-foreground">{title}</span>
        {text ? <span className="text-xs leading-5 text-muted-foreground">{text}</span> : null}
      </span>
      {extra}
      {control}
    </label>
  );
}

/** On/off switch. The knob moves with justify-*, so it follows the page direction. */
export function Toggle({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  label: string;
  id?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        checked ? "justify-end bg-primary" : "justify-start bg-muted",
      )}
    >
      <span className="size-5 rounded-full bg-card shadow-sm" />
    </button>
  );
}

/** − n + counter. */
export function Counter({
  value,
  onChange,
  min,
  max,
  label,
  decrease,
  increase,
}: {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  label: string;
  decrease: string;
  increase: string;
}) {
  const button =
    "flex size-9 items-center justify-center rounded-lg border border-border bg-card text-primary transition-colors hover:bg-accent disabled:opacity-40";
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3">
      <span className="text-sm text-foreground">{label}</span>
      <div className="flex items-center gap-4">
        <button
          type="button"
          className={button}
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={decrease}
        >
          <MinusIcon className="size-4" />
        </button>
        <output aria-live="polite" className="min-w-6 text-center text-base font-bold" dir="ltr">
          {value}
        </output>
        <button
          type="button"
          className={cn(button, "bg-primary/10")}
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={increase}
        >
          <PlusIcon className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** Text of a list that the backend has not filled yet. */
export function EmptyChoices({ text }: { text: string }) {
  return (
    <p className="rounded-xl border border-dashed border-border bg-muted/40 p-4 text-sm text-muted-foreground">
      {text}
    </p>
  );
}

export function CharCount({ value, max }: { value: string; max: number }) {
  return (
    <p className="self-end text-xs text-muted-foreground">
      <span dir="ltr">{`${value.length} / ${max}`}</span>
    </p>
  );
}
