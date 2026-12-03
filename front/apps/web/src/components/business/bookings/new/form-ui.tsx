"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { PlusIcon } from "@/components/business/icons";
import type { FieldCode } from "@/lib/business/booking-form";
import { MinusIcon } from "../booking-icons";

/** Building blocks of the "add booking" form (semantic tokens only, logical directions). */

export const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive disabled:bg-muted disabled:text-muted-foreground";
export const labelClass = "text-sm font-bold text-foreground";

/** A section of a step: an icon and a title, then its fields. */
export function FormSection({
  id,
  title,
  icon,
  children,
  aside,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 border-b border-border pb-6 last:border-b-0 last:pb-0"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="flex items-center gap-2 text-base font-bold text-foreground">
          <span className="text-primary">{icon}</span>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function ErrorText({ id, code }: { id: string; code: FieldCode | undefined }) {
  const t = useTranslations("web.business.bookings.form.errors");
  if (!code) return null;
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
  children,
  className,
}: {
  id: string;
  label: string;
  error?: FieldCode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {hint}
      <ErrorText id={`${id}-error`} code={error} />
    </div>
  );
}

/** A native select with the design's chevron. */
export function Select({
  id,
  value,
  onChange,
  children,
  invalid,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  invalid?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.currentTarget.value)}
        {...(invalid ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {})}
        className={cn(inputClass, "appearance-none pe-9")}
      >
        {children}
      </select>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 end-3 my-auto h-fit text-xs text-muted-foreground"
      >
        ▾
      </span>
    </div>
  );
}

/** A text input with a unit at the end ("SAR", "%"). */
export function SuffixInput({
  id,
  value,
  onChange,
  suffix,
  invalid,
  placeholder,
  label,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  suffix: string;
  invalid?: boolean;
  placeholder?: string;
  label?: string;
}) {
  // A row in the page direction: the value first, the unit after it (left in Arabic).
  return (
    <div className="flex h-11 overflow-hidden rounded-lg border border-border bg-card has-aria-invalid:border-destructive has-focus-visible:ring-2 has-focus-visible:ring-ring">
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        inputMode="decimal"
        placeholder={placeholder ?? "0"}
        aria-label={label}
        {...(invalid ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {})}
        className="min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
      />
      <span className="flex w-14 shrink-0 items-center justify-center border-s border-border text-xs font-bold text-foreground">
        {suffix}
      </span>
    </div>
  );
}

/** "Is there a discount?" and its fields, shown when it is on (design 06). */
export function ToggleCard({
  id,
  label,
  checked,
  onChange,
  children,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-xl bg-muted/60 p-4" data-toggle={id}>
      <label htmlFor={id} className="flex cursor-pointer items-center justify-between gap-4">
        <span className={labelClass}>{label}</span>
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(e) => onChange(e.currentTarget.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="relative h-6 w-11 shrink-0 rounded-full bg-input transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring after:absolute after:top-0.5 after:start-0.5 after:size-5 after:rounded-full after:bg-card after:shadow-sm after:transition-transform peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5"
        />
      </label>
      {checked && children ? <div className="flex flex-col gap-4">{children}</div> : null}
    </div>
  );
}

/** − value + of the escorts (design 05). */
export function Counter({
  id,
  label,
  value,
  onChange,
  max = 99,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  max?: number;
}) {
  const t = useTranslations("web.business.bookings.form");
  const button =
    "flex size-8 items-center justify-center rounded-md border border-border text-foreground hover:bg-accent disabled:opacity-40";
  return (
    <div
      className="flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-3"
      data-counter={id}
    >
      <span id={`${id}-label`} className={labelClass}>
        {label}
      </span>
      <div className="flex items-center gap-3" role="group" aria-labelledby={`${id}-label`}>
        <button
          type="button"
          className={button}
          aria-label={t("less", { label })}
          disabled={value <= 0}
          onClick={() => onChange(Math.max(0, value - 1))}
        >
          <MinusIcon className="size-4" />
        </button>
        <output
          id={id}
          aria-live="polite"
          className="min-w-6 text-center text-sm font-bold"
          dir="ltr"
        >
          {String(value).padStart(2, "0")}
        </output>
        <button
          type="button"
          className={button}
          aria-label={t("more", { label })}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          <PlusIcon className="size-4" />
        </button>
      </div>
    </div>
  );
}
