import { cn } from "@withu/ui";
import type { ReactNode } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";

/** Inputs of the purchases and suppliers forms (the business area's form look). */

export const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive read-only:bg-muted read-only:text-muted-foreground";
const selectClass = inputClass
  .split(" ")
  .filter((name) => !name.startsWith("read-only:"))
  .join(" ");
export const labelClass = "text-sm font-bold text-foreground";

export const fieldIds = (prefix: string, name: string) => ({
  id: `${prefix}-${name}`,
  errorId: `${prefix}-${name}-error`,
});

export function Field({
  id,
  label,
  error,
  errorId,
  children,
  wide,
}: {
  id: string;
  label: string;
  error?: string | null;
  errorId: string;
  children: ReactNode;
  /** Spans both columns. */
  wide?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2")}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={errorId} className="text-xs font-medium text-destructive" data-field-error="true">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const invalidProps = (error: string | null | undefined, errorId: string) =>
  error ? { "aria-invalid": true as const, "aria-describedby": errorId } : {};

export function SelectBox({
  id,
  name,
  value,
  options,
  placeholder,
  invalid,
  onValue,
  disabled,
}: {
  id: string;
  name?: string;
  value: string;
  options: { value: string; label: string }[];
  placeholder: string;
  invalid?: Record<string, unknown>;
  /** Controlled when given. */
  onValue?: (value: string) => void;
  disabled?: boolean;
}) {
  const control = onValue
    ? { value, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onValue(e.target.value) }
    : { defaultValue: value };
  return (
    <div className="relative">
      <select
        id={id}
        name={name}
        disabled={disabled}
        {...control}
        {...invalid}
        className={cn(selectClass, "appearance-none pe-9 disabled:opacity-60")}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}

/** What went wrong with the last save (field errors show next to the fields). */
export function FailureBox({ title, message }: { title: string; message?: string | null }) {
  return (
    <div
      role="alert"
      data-form-error="true"
      className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
    >
      <p className="font-bold">{title}</p>
      {message ? <p className="whitespace-pre-line">{message}</p> : null}
    </div>
  );
}
