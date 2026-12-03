"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { Link } from "@/i18n/navigation";
import {
  checkHrForm,
  type HrFieldError,
  type HrFormState,
  type HrValues,
} from "@/lib/business/hr-adjustment-forms";
import { localMobile, type EmployeeOption } from "@/lib/business/hr-adjustment-rows";
import { BONUS_TYPES, DEDUCTION_TYPES, type HrAdjustKind } from "@/lib/business/hr-adjustments";
import { saveHrAdjustmentAction } from "@/lib/business/hr-adjustments-actions";

const box =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card text-sm text-foreground focus-within:ring-2 focus-within:ring-ring has-[[aria-invalid=true]]:border-destructive";
const fieldClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
// `:read-only` also matches a <select>, so only text inputs get the read-only look.
const inputClass = `${fieldClass} read-only:bg-muted read-only:text-muted-foreground`;
const bare =
  "h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none";
const labelClass = "text-sm font-bold text-foreground";

type Props = {
  kind: HrAdjustKind;
  /** The row being edited; none to add. */
  id?: string;
  initial: HrValues;
  /** The list href to come back to (also the cancel link). */
  back: string;
  employees: EmployeeOption[];
};

function ErrorText({ id, error }: { id: string; error: HrFieldError | undefined }) {
  const t = useTranslations("web.business.hrAdjustments.common.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error="true">
      {"code" in error ? t(error.code) : error.text}
    </p>
  );
}

/** What went wrong with the last save (not shown for field errors alone). */
function Failure({ state, visible }: { state: HrFormState; visible: boolean }) {
  const t = useTranslations("web.business.pricing.common.failure");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error && visible) ref.current?.focus();
  }, [state.error, state.seq, visible]);
  if (!state.error || !visible) return null;
  const key = state.error === "photos" ? "backend" : state.error;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-form-error={state.error}
      className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
    >
      <p className="font-bold">{t(key)}</p>
      {state.message ? <p className="whitespace-pre-line">{state.message}</p> : null}
    </div>
  );
}

/**
 * The add / edit dialog body of a bonus, a deduction or an advance (screens 00 and 01 of each
 * design): saved with a server action (works without JavaScript); on success the list comes
 * back with a notice. Errors of a field go as soon as its value is valid again. Choosing an
 * employee fills the job title (and, for an advance, the mobile) from the employee.
 */
export function HrAdjustForm({ kind, id, initial, back, employees }: Props) {
  const t = useTranslations("web.business.hrAdjustments");
  const locale = useLocale();
  const editing = Boolean(id);
  const [state, action, pending] = useActionState<HrFormState, FormData>(
    saveHrAdjustmentAction,
    {},
  );
  const seq = state.seq ?? 0;
  const start = state.values ?? initial;
  // Values typed since the last answer, to hide the errors of the fields fixed since.
  const [typed, setTyped] = useState<{ seq: number; values: HrValues }>({ seq, values: {} });
  const changed = typed.seq === seq ? typed.values : {};
  const live = checkHrForm(kind, { ...start, ...changed });
  const liveErrors = live.ok ? {} : live.fieldErrors;
  const errors = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(
      ([field]) => !(field in changed) || field in liveErrors,
    ),
  );

  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    if (!target.name) return;
    const next: HrValues = { ...changed, [target.name]: target.value };
    if (target.name === "employeeId") {
      const employee = employees.find((option) => option.id === target.value);
      const fill = (name: string, value: string) => {
        const input = event.currentTarget.elements.namedItem(name);
        if (input instanceof HTMLInputElement) {
          input.value = value;
          next[name] = value;
        }
      };
      if (kind !== "bonuses") fill("jobTitle", employee?.jobTitle ?? "");
      if (kind === "advances" && employee?.phone) fill("phone", localMobile(employee.phone));
    }
    setTyped({ seq, values: next });
  };
  // Field checks show next to the fields; the banner is for everything else.
  const visible =
    Boolean(state.error) &&
    state.error !== "invalid" &&
    !(state.error === "backend" && !state.message);

  const value = (name: string) => start[name] ?? "";
  const described = (name: string) =>
    errors[name] ? { "aria-invalid": true as const, "aria-describedby": `hr-${name}-error` } : {};

  const field = (name: string, control: ReactNode, wide = false) => (
    <div className={cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2")} data-field={name}>
      <label htmlFor={`hr-${name}`} className={labelClass}>
        {t(`${kind}.fields.${name}` as never)}
      </label>
      {control}
      <ErrorText id={`hr-${name}-error`} error={errors[name]} />
    </div>
  );

  const text = (name: string, readOnly = false) => (
    <input
      id={`hr-${name}`}
      name={name}
      type="text"
      maxLength={255}
      autoComplete="off"
      readOnly={readOnly}
      aria-readonly={readOnly || undefined}
      defaultValue={value(name)}
      placeholder={t(`common.placeholders.${name}` as never)}
      {...described(name)}
      className={inputClass}
    />
  );

  /** An amount with "SAR" at the end of the field (designs 00-01). */
  const money = (name: string) => (
    <div className={cn(box, "flex items-center")}>
      <input
        id={`hr-${name}`}
        name={name}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={value(name)}
        placeholder="0"
        {...described(name)}
        className={bare}
      />
      <span className="pe-3 text-xs font-bold text-foreground" aria-hidden="true">
        {t("common.currency")}
      </span>
    </div>
  );

  const day = (name: string) => (
    <input
      id={`hr-${name}`}
      name={name}
      type="date"
      dir="ltr"
      defaultValue={value(name)}
      {...described(name)}
      className={cn(fieldClass, "text-end")}
    />
  );

  const select = (
    name: string,
    options: { value: string; label: string }[],
    placeholder?: string,
  ) => (
    <div className="relative">
      <select
        id={`hr-${name}`}
        name={name}
        defaultValue={value(name)}
        {...described(name)}
        className={cn(fieldClass, "appearance-none pe-9")}
      >
        {placeholder ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );

  // An employee no longer listed keeps its id (the list is the first 100).
  const employeeOptions = employees.map((e) => ({ value: e.id, label: e.name }));
  const current = value("employeeId");
  if (current && !employees.some((e) => e.id === current)) {
    employeeOptions.unshift({ value: current, label: t("common.unlistedEmployee") });
  }
  const employee = field(
    "employeeId",
    <>
      {select("employeeId", employeeOptions, t("common.placeholders.employeeId"))}
      {employees.length === 0 ? (
        <p className="text-xs text-muted-foreground" data-no-employees="true">
          {t("common.noEmployees")}
        </p>
      ) : null}
    </>,
    kind === "bonuses",
  );
  // Advances have no type.
  const typeOptions =
    kind === "advances"
      ? []
      : (kind === "bonuses" ? BONUS_TYPES : DEDUCTION_TYPES).map((type) => ({
          value: type,
          label: t(`${kind}.types.${type}` as never),
        }));

  /** +966 and the mobile (design: advances 00-01). */
  const phone = (
    <div className={cn(box, "flex items-center overflow-hidden")} dir="ltr">
      <span className="flex h-full items-center gap-1 border-e border-border bg-muted px-3 text-xs font-bold text-foreground">
        <span aria-hidden="true">🇸🇦</span>
        <bdi dir="ltr">+966</bdi>
      </span>
      <input
        id="hr-phone"
        name="phone"
        type="tel"
        inputMode="numeric"
        autoComplete="off"
        maxLength={14}
        defaultValue={value("phone")}
        placeholder="5XX XXX XXX"
        {...described("phone")}
        className={bare}
      />
    </div>
  );

  return (
    <form
      key={seq}
      action={action}
      noValidate
      onChange={onChange}
      className="flex flex-col"
      data-hr-form={kind}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="back" value={back} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {/* The bonus edit dialog has no employee field (design 01): the bonus keeps its employee. */}
      {kind === "bonuses" && editing ? (
        <input type="hidden" name="employeeId" value={value("employeeId")} />
      ) : null}

      <div className="flex flex-col gap-4 px-5 py-6 sm:px-6">
        <Failure state={state} visible={visible} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {kind === "bonuses" ? (
            editing ? (
              <>
                {field("type", select("type", typeOptions))}
                {field("amount", money("amount"))}
                {field("date", day("date"))}
                {field("description", text("description"))}
              </>
            ) : (
              <>
                {employee}
                {field("amount", money("amount"))}
                {field("type", select("type", typeOptions))}
                {field("date", day("date"))}
                {field("description", text("description"))}
              </>
            )
          ) : kind === "deductions" ? (
            <>
              {employee}
              {field("jobTitle", text("jobTitle", true))}
              {field("amount", money("amount"))}
              {field("type", select("type", typeOptions))}
              {field("date", day("date"))}
              {field("description", text("description"))}
            </>
          ) : (
            <>
              {employee}
              {field("jobTitle", text("jobTitle"))}
              {field("phone", phone)}
              {field("amount", money("amount"))}
              {field("monthly", money("monthly"))}
              {field("date", day("date"))}
              {field("start", day("start"))}
              {field("end", day("end"))}
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={pending}
            aria-busy={pending || undefined}
            data-save-hr="true"
            className="inline-flex h-11 min-w-24 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {pending ? t("common.dialog.saving") : t("common.dialog.save")}
          </button>
          <Link
            href={back}
            scroll={false}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("common.dialog.cancel")}
          </Link>
        </div>
        {editing ? (
          <p className="text-xs text-muted-foreground">{t("common.dialog.note")}</p>
        ) : null}
      </div>
    </form>
  );
}
