import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";
import { Panel } from "@/components/business/panel";
import { Link } from "@/i18n/navigation";
import type { Option } from "@/lib/business/properties";
import type { FieldError, FormState, FormValues } from "@/lib/business/properties-form";

/**
 * Building blocks of the property and unit forms (client components). The forms post to a
 * server action and work without JavaScript; `noValidate` lets the server answer every error
 * in the page's language, next to its field.
 */

export const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const textareaClass =
  "min-h-28 w-full min-w-0 rounded-lg border border-border bg-card px-3 py-2 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const labelClass = "text-sm font-medium text-foreground";

export const valueOf = (values: FormValues, name: string): string => {
  const value = values[name];
  return typeof value === "string" ? value : "";
};

export const listOf = (values: FormValues, name: string): string[] => {
  const value = values[name];
  return Array.isArray(value) ? value : [];
};

/** The message of a field error: a form message key, or the backend's own text. */
export function ErrorText({ id, error }: { id: string; error: FieldError | undefined }) {
  const t = useTranslations("web.business.properties.form.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error="true">
      {"code" in error ? t(error.code) : error.text}
    </p>
  );
}

type Common = {
  name: string;
  label: string;
  values: FormValues;
  errors: Record<string, FieldError> | undefined;
  required?: boolean;
  hint?: string;
  /** Spans both columns of the section grid. */
  wide?: boolean;
};

/** Label, control, hint and error of one field, with the aria links between them. */
function FieldShell({
  name,
  label,
  errors,
  required,
  hint,
  wide,
  children,
}: Omit<Common, "values"> & {
  children: (aria: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}) {
  const t = useTranslations("web.business.properties.form");
  const id = `field-${name.replace(/[^\w-]/g, "-")}`;
  const error = errors?.[name];
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", wide && "sm:col-span-2")}>
      <label htmlFor={id} className={labelClass}>
        {label}
        {required ? (
          <span aria-hidden="true" className="ms-1 text-destructive">
            *
          </span>
        ) : (
          <span className="ms-1 text-xs font-normal text-muted-foreground">
            {`(${t("optional")})`}
          </span>
        )}
      </label>
      {children({
        id,
        ...(error ? { "aria-invalid": true as const } : {}),
        ...(described ? { "aria-describedby": described } : {}),
      })}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <ErrorText id={`${id}-error`} error={error} />
    </div>
  );
}

export function TextField({
  type = "text",
  inputMode,
  dir,
  maxLength,
  min,
  max,
  step,
  placeholder,
  list,
  autoComplete,
  ...common
}: Common & {
  type?: "text" | "number" | "time";
  inputMode?: "text" | "numeric" | "decimal";
  dir?: "ltr";
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number | "any";
  placeholder?: string;
  list?: string;
  autoComplete?: string;
}) {
  return (
    <FieldShell {...common}>
      {(aria) => (
        <input
          {...aria}
          name={common.name}
          type={type}
          inputMode={inputMode}
          dir={dir}
          maxLength={maxLength}
          min={min}
          max={max}
          step={step}
          placeholder={placeholder}
          list={list}
          autoComplete={autoComplete ?? "off"}
          required={common.required}
          defaultValue={valueOf(common.values, common.name)}
          // Numbers and codes keep LTR digits but sit at the start (right) of an Arabic form.
          className={cn(inputClass, dir === "ltr" && "rtl:text-end")}
        />
      )}
    </FieldShell>
  );
}

export function TextAreaField({ maxLength, ...common }: Common & { maxLength?: number }) {
  return (
    <FieldShell {...common}>
      {(aria) => (
        <textarea
          {...aria}
          name={common.name}
          maxLength={maxLength}
          rows={4}
          required={common.required}
          defaultValue={valueOf(common.values, common.name)}
          className={textareaClass}
        />
      )}
    </FieldShell>
  );
}

export function SelectField({ options, ...common }: Common & { options: Option[] }) {
  const t = useTranslations("web.business.properties.form");
  const current = valueOf(common.values, common.name);
  // A saved value that is no longer offered stays selectable, so saving does not change it.
  const known = current === "" || options.some((o) => o.id === current);
  return (
    <FieldShell {...common}>
      {(aria) => (
        <select
          {...aria}
          name={common.name}
          required={common.required}
          defaultValue={current}
          className={inputClass}
        >
          <option value="">{t("choose")}</option>
          {known ? null : <option value={current}>{current}</option>}
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

/** Two or more radio choices in a fieldset (rent type, booking mode). */
export function RadioField({
  name,
  label,
  values,
  errors,
  choices,
}: Omit<Common, "required" | "hint" | "wide"> & { choices: { value: string; label: string }[] }) {
  const current = valueOf(values, name);
  const error = errors?.[name];
  const errorId = `field-${name}-error`;
  return (
    <fieldset
      className="flex min-w-0 flex-col gap-2"
      aria-describedby={error ? errorId : undefined}
    >
      <legend className={cn(labelClass, "mb-1.5")}>
        {label}
        <span aria-hidden="true" className="ms-1 text-destructive">
          *
        </span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <label
            key={choice.value}
            className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-foreground has-checked:border-primary has-checked:bg-accent"
          >
            <input
              type="radio"
              name={name}
              value={choice.value}
              defaultChecked={current === choice.value}
              className="size-4 accent-primary"
            />
            {choice.label}
          </label>
        ))}
      </div>
      <ErrorText id={errorId} error={error} />
    </fieldset>
  );
}

/** One titled card of the form, with a two-column grid from sm up. */
export function FormSection({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <Panel aria-labelledby={id} className="flex flex-col gap-5">
      <div>
        <h2 id={id} className="text-lg font-bold text-foreground">
          {title}
        </h2>
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </Panel>
  );
}

/** What went wrong with the last submit; takes the focus so it is read and seen (below the sticky top bar). */
export function FormFailure({ state }: { state: FormState }) {
  const t = useTranslations("web.business.properties.form.failure");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) ref.current?.focus();
  }, [state.error, state.seq]);
  if (!state.error) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-form-error={state.error}
      className="flex scroll-mt-24 flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
    >
      <p className="font-bold">{t(state.error)}</p>
      {state.message ? <p className="whitespace-pre-line">{state.message}</p> : null}
    </div>
  );
}

/** Save and cancel at the end of the form. */
export function SubmitBar({
  pending,
  label,
  cancelHref,
}: {
  pending: boolean;
  label: string;
  cancelHref: string;
}) {
  const t = useTranslations("web.business.properties.form");
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Link
        href={cancelHref}
        className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-card px-5 text-sm font-medium text-foreground hover:bg-accent"
      >
        {t("cancel")}
      </Link>
      <button
        type="submit"
        disabled={pending}
        aria-disabled={pending}
        className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {pending ? t("saving") : label}
      </button>
    </div>
  );
}
