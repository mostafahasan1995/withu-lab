"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon, SaveIcon } from "@/components/business/contracts/contract-icons";
import { businessNav } from "@/components/business/shell/nav";
import { ArrowNextIcon, ArrowStartIcon } from "@/components/business/wizard/wizard-icons";
import { Link, useRouter } from "@/i18n/navigation";
import {
  CALLING_CODES,
  EMPLOYEE_STEPS,
  GENDERS,
  pageGroups,
  permissionPage,
  permissionVerb,
  STEP_FIELDS,
  stepErrors,
  WEEK_DAYS,
  type EmployeeDraft,
  type EmployeeErrors,
  type EmployeeLookups,
  type EmployeeStep,
  type PermissionNode,
} from "@/lib/business/hr-employees";
import { saveEmployeeAction, type SaveEmployeeResult } from "@/lib/business/hr-employees-actions";
import { hrRoutes } from "@/lib/business/routes";
import { EyeIcon, EyeOffIcon } from "./hr-icons";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const labelClass = "text-sm font-bold text-foreground";
const outlineButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const primaryButton =
  "inline-flex h-11 min-w-[6rem] items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

/** Sidebar group of each page, to name the departments of the permission tree. */
const PAGE_GROUPS = pageGroups(businessNav);

/** First field of the dialog: it gets the focus when the dialog opens. */
export const EMPLOYEE_FIRST_FIELD = "employee-firstName";

type Failure = Extract<SaveEmployeeResult, { ok: false }>;

type Props = {
  /** The employee being edited; none to add one. */
  id?: string;
  initial: EmployeeDraft;
  /** The employee already has a dashboard login (its password may stay empty). */
  hasLogin: boolean;
  lookups: EmployeeLookups;
  /** The list href to come back to (cancel, and the base of the saved notice). */
  back: string;
};

/**
 * Body of the add / edit employee dialog (designs hr-photos 01-02, 04-08): six steps with a
 * progress line; "التالي" checks the step, "حفظ" sends everything at once (a server action that
 * answers with the list to show, or the error and its step).
 */
export function EmployeeWizard({ id, initial, hasLogin, lookups, back }: Props) {
  const t = useTranslations("web.business.hr.employees.form");
  const locale = useLocale();
  const router = useRouter();
  const [draft, setDraft] = useState<EmployeeDraft>(initial);
  const [index, setIndex] = useState(0);
  /** Steps whose errors are shown (after "التالي" or "حفظ" was tried on them). */
  const [checked, setChecked] = useState<ReadonlySet<EmployeeStep>>(new Set());
  const [sending, setSending] = useState(false);
  /** Set at once on a click, before React re-renders: a double click sends one save. */
  const saving = useRef(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const step = EMPLOYEE_STEPS[index] ?? "info";
  const ctx = useMemo(() => ({ hasLogin }), [hasLogin]);
  const errors = useMemo(
    () => (checked.has(step) ? stepErrors(step, draft, ctx) : {}),
    [checked, step, draft, ctx],
  );
  const last = index === EMPLOYEE_STEPS.length - 1;

  const set = (patch: Partial<EmployeeDraft>) => {
    setFailure(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  /** Moves to a step once the steps before it are valid; otherwise shows the first errors. */
  function go(to: number) {
    setFailure(null);
    for (let i = 0; i < to; i += 1) {
      const s = EMPLOYEE_STEPS[i] as EmployeeStep;
      if (Object.keys(stepErrors(s, draft, ctx)).length > 0) {
        setChecked((c) => new Set(c).add(s));
        setIndex(i);
        focusFirstError(s);
        return;
      }
    }
    setIndex(to);
  }

  function focusFirstError(s: EmployeeStep) {
    const errs = stepErrors(s, draft, ctx);
    const field = STEP_FIELDS[s].find((f) => errs[f]);
    // After the step is drawn.
    window.setTimeout(() => {
      if (field) document.getElementById(`employee-${field}`)?.focus();
    }, 0);
  }

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [index]);

  async function save() {
    // One save at a time; after a success the button stays disabled until the page changes.
    if (saving.current) return;
    for (const s of EMPLOYEE_STEPS) {
      if (Object.keys(stepErrors(s, draft, ctx)).length > 0) {
        setChecked((c) => new Set(c).add(s));
        setIndex(EMPLOYEE_STEPS.indexOf(s));
        focusFirstError(s);
        return;
      }
    }
    saving.current = true;
    setSending(true);
    setFailure(null);
    const form = new FormData();
    form.set("locale", locale);
    form.set("back", back);
    form.set("draft", JSON.stringify(draft));
    if (hasLogin) form.set("hasLogin", "1");
    if (id) form.set("id", id);
    try {
      const result = await saveEmployeeAction(form);
      if (result.ok) {
        // Saved: "حفظ" stays disabled (no second employee) while the list opens.
        router.push(result.href, { scroll: false });
        router.refresh();
        return;
      }
      if (result.step) setIndex(EMPLOYEE_STEPS.indexOf(result.step));
      setFailure(result);
    } catch {
      setFailure({ ok: false, error: "unavailable" });
    }
    saving.current = false;
    setSending(false);
  }

  const stepProps: StepProps = { draft, set, errors, lookups, selfId: id ?? null, hasLogin };

  return (
    <>
      <Steps index={index} onPick={go} />
      <div ref={bodyRef} className="flex-1 overflow-y-auto px-5 py-5 sm:px-6" data-step={step}>
        <h3 className="mb-5 text-base font-bold text-foreground" id="employee-step-title">
          {t(`steps.${step}`)}
        </h3>
        {failure ? <FailureNote failure={failure} /> : null}
        <StepBody step={step} props={stepProps} />
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 sm:px-6">
        <Link href={back} scroll={false} className={cn(outlineButton, "bg-muted/40")} data-cancel>
          {t("cancel")}
        </Link>
        <div className="flex items-center gap-3">
          {index > 0 ? (
            <button type="button" onClick={() => go(index - 1)} className={outlineButton} data-prev>
              {t("prev")}
              <ArrowStartIcon className="size-4" />
            </button>
          ) : null}
          {last ? (
            <button
              type="button"
              onClick={save}
              disabled={sending}
              aria-busy={sending || undefined}
              className={primaryButton}
              data-save
            >
              <SaveIcon className="size-4" />
              {sending ? t("saving") : t("save")}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setChecked((c) => new Set(c).add(step));
                go(index + 1);
              }}
              className={primaryButton}
              data-next
            >
              {t("next")}
              <ArrowNextIcon className="size-4" />
            </button>
          )}
        </div>
      </footer>
    </>
  );
}

/** "Step 2 of 6", the progress line and the six numbered steps (a done step can be opened). */
function Steps({ index, onPick }: { index: number; onPick: (to: number) => void }) {
  const t = useTranslations("web.business.hr.employees.form");
  const step = EMPLOYEE_STEPS[index] ?? "info";
  const percent = ((index + 1) / EMPLOYEE_STEPS.length) * 100;
  return (
    <div className="border-b border-border px-5 pt-4 sm:px-6">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-bold text-primary">{t(`steps.${step}`)}</span>
        <span className="text-muted-foreground" data-step-count>
          {t("stepOf", { step: index + 1, total: EMPLOYEE_STEPS.length })}
        </span>
      </div>
      <div
        className="mt-3 h-0.5 rounded-full bg-muted"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={EMPLOYEE_STEPS.length}
        aria-valuenow={index + 1}
        aria-label={t("progress")}
      >
        <div
          className={cn(
            "h-full rounded-full bg-primary transition-all",
            PROGRESS_WIDTH[Math.round(percent)],
          )}
        />
      </div>
      <ol className="flex items-start justify-between gap-1 overflow-x-auto py-4">
        {EMPLOYEE_STEPS.map((s, i) => {
          const reached = i <= index;
          return (
            <li key={s} className="relative flex min-w-[4.5rem] flex-1 flex-col items-center">
              {i > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute end-1/2 top-3.5 h-px w-full bg-border"
                />
              ) : null}
              <button
                type="button"
                onClick={() => onPick(i)}
                aria-current={i === index ? "step" : undefined}
                data-step-button={s}
                className="relative z-10 flex flex-col items-center gap-1.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border text-[0.6875rem] font-bold",
                    reached
                      ? "border-primary bg-primary text-primary-foreground ring-4 ring-accent"
                      : "border-border bg-card text-muted-foreground",
                  )}
                  dir="ltr"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span
                  className={cn(
                    "text-center text-[0.6875rem] whitespace-nowrap",
                    i === index ? "font-bold text-primary" : "text-muted-foreground",
                  )}
                >
                  {t(`steps.${s}`)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Width classes of the progress line (CSP: no inline style). */
const PROGRESS_WIDTH: Record<number, string> = {
  17: "w-1/6",
  33: "w-2/6",
  50: "w-3/6",
  67: "w-4/6",
  83: "w-5/6",
  100: "w-full",
};

function FailureNote({ failure }: { failure: Failure }) {
  const t = useTranslations("web.business.hr.employees.form.failure");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [failure]);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-form-error={failure.error}
      className="mb-5 flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
    >
      <p className="font-bold">{t(failure.error)}</p>
      {failure.message ? <p className="whitespace-pre-line">{failure.message}</p> : null}
    </div>
  );
}

type StepProps = {
  draft: EmployeeDraft;
  set: (patch: Partial<EmployeeDraft>) => void;
  errors: EmployeeErrors;
  lookups: EmployeeLookups;
  selfId: string | null;
  hasLogin: boolean;
};

function StepBody({ step, props }: { step: EmployeeStep; props: StepProps }) {
  switch (step) {
    case "info":
      return <InfoStep {...props} />;
    case "contact":
      return <ContactStep {...props} />;
    case "salary":
      return <SalaryStep {...props} />;
    case "hours":
      return <HoursStep {...props} />;
    case "insurance":
      return <InsuranceStep {...props} />;
    case "dashboard":
      return <DashboardStep {...props} />;
  }
}

/* ---------- fields ---------- */

type Name = keyof EmployeeDraft;

function Field({
  name,
  label,
  error,
  children,
  wide,
}: {
  name: Name;
  label: string;
  error?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2")}>
      <label htmlFor={`employee-${name}`} className={labelClass}>
        {label}
      </label>
      {children}
      {error ? (
        <p
          id={`employee-${name}-error`}
          className="text-xs font-medium text-destructive"
          data-field-error={name}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

const grid = "grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2";

function useField(props: StepProps) {
  const t = useTranslations("web.business.hr.employees.form");
  const { draft, set, errors } = props;
  const errorOf = (name: Name) => (errors[name] ? t(`errors.${errors[name]}`) : undefined);
  const aria = (name: Name) =>
    errors[name]
      ? { "aria-invalid": true as const, "aria-describedby": `employee-${name}-error` }
      : {};

  const text = (name: Name, opts: { wide?: boolean; type?: string; dir?: "ltr" } = {}) => (
    <Field name={name} label={t(`fields.${name}`)} error={errorOf(name)} wide={opts.wide}>
      <input
        id={`employee-${name}`}
        type={opts.type ?? "text"}
        dir={opts.dir}
        maxLength={255}
        autoComplete="off"
        value={String(draft[name] ?? "")}
        onChange={(e) => set({ [name]: e.target.value } as Partial<EmployeeDraft>)}
        placeholder={t.has(`placeholders.${name}`) ? t(`placeholders.${name}`) : undefined}
        {...aria(name)}
        className={cn(inputClass, opts.dir === "ltr" && "text-end")}
      />
    </Field>
  );

  /** A number with its unit at the end ("SAR" or "%"). */
  const amount = (name: Name, unit: "currency" | "percent", wide = false) => (
    <Field name={name} label={t(`fields.${name}`)} error={errorOf(name)} wide={wide}>
      <div className="relative">
        <input
          id={`employee-${name}`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={String(draft[name] ?? "")}
          onChange={(e) => set({ [name]: e.target.value } as Partial<EmployeeDraft>)}
          placeholder="0"
          {...aria(name)}
          className={cn(inputClass, "pe-14")}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground"
        >
          {unit === "percent" ? "%" : t("currency")}
        </span>
      </div>
    </Field>
  );

  const time = (name: Name) => (
    <Field name={name} label={t(`fields.${name}`)} error={errorOf(name)}>
      <input
        id={`employee-${name}`}
        type="time"
        dir="ltr"
        value={String(draft[name] ?? "")}
        onChange={(e) => set({ [name]: e.target.value } as Partial<EmployeeDraft>)}
        {...aria(name)}
        className={cn(inputClass, "text-end")}
      />
    </Field>
  );

  const select = (
    name: Name,
    options: { value: string; label: string }[],
    placeholder?: string,
  ) => (
    <Field name={name} label={t(`fields.${name}`)} error={errorOf(name)}>
      <div className="relative">
        <select
          id={`employee-${name}`}
          value={String(draft[name] ?? "")}
          onChange={(e) => set({ [name]: e.target.value } as Partial<EmployeeDraft>)}
          {...aria(name)}
          className={cn(inputClass, "appearance-none pe-9")}
        >
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      </div>
    </Field>
  );

  return { t, text, amount, time, select, errorOf, aria };
}

function InfoStep(props: StepProps) {
  const { t, text, select } = useField(props);
  const { lookups, selfId } = props;
  return (
    <div className={grid}>
      {text("firstName")}
      {text("lastName")}
      {text("birthDate", { type: "date", dir: "ltr" })}
      {select(
        "gender",
        GENDERS.map((g) => ({ value: g, label: t(`genders.${g}`) })),
      )}
      {select(
        "employeeTypeId",
        lookups.types.map((type) => ({ value: type.id, label: type.name })),
        lookups.types.length ? undefined : t("noTypes"),
      )}
      {text("jobTitle")}
      {text("ide")}
      {select(
        "managerId",
        lookups.managers
          .filter((m) => m.id !== selfId)
          .map((m) => ({ value: m.id, label: m.name })),
        t("choose"),
      )}
    </div>
  );
}

function ContactStep(props: StepProps) {
  const { t, text, errorOf, aria } = useField(props);
  const { draft, set } = props;
  return (
    <div className={grid}>
      <Field name="mobile" label={t("fields.mobile")} error={errorOf("mobile")}>
        <div
          dir="ltr"
          className="flex h-11 overflow-hidden rounded-lg border border-border bg-card focus-within:ring-2 focus-within:ring-ring has-[[aria-invalid]]:border-destructive"
        >
          <label htmlFor="employee-callingCode" className="sr-only">
            {t("fields.callingCode")}
          </label>
          <div className="relative border-e border-border bg-muted/40">
            <select
              id="employee-callingCode"
              value={draft.callingCode}
              onChange={(e) => set({ callingCode: e.target.value })}
              className="h-full appearance-none bg-transparent ps-3 pe-7 text-sm font-bold text-foreground focus-visible:outline-none"
            >
              {CALLING_CODES.map((code) => (
                <option key={code} value={code}>
                  +{code}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute end-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          </div>
          <input
            id="employee-mobile"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            maxLength={16}
            value={draft.mobile}
            onChange={(e) => set({ mobile: e.target.value })}
            placeholder="000 000 0000"
            {...aria("mobile")}
            className="min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
          />
        </div>
      </Field>
      {text("bankName")}
      {text("nationality")}
      {text("accountNumber", { dir: "ltr" })}
    </div>
  );
}

function SalaryStep(props: StepProps) {
  const { amount } = useField(props);
  return (
    <div className={grid}>
      {amount("salary", "currency")}
      {amount("housingAllowance", "currency")}
      {amount("transportationAllowance", "currency")}
      {amount("ratio", "percent")}
      {amount("profitCommission", "percent", true)}
    </div>
  );
}

/** A switch row ("هل هناك مناوبات إضافية؟", "هل لديه لوحة تحكم ؟"). */
function SwitchRow({
  id,
  label,
  on,
  onChange,
}: {
  id: string;
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-accent/60 px-3 py-2.5 sm:col-span-2">
      <span id={`${id}-label`} className="text-sm font-bold text-foreground">
        {label}
      </span>
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-label`}
        onClick={() => onChange(!on)}
        data-switch={on ? "on" : "off"}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-(--duration-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          on ? "bg-primary" : "bg-muted-foreground/30",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-5 rounded-full bg-card shadow-sm transition-transform duration-(--duration-fast)",
            on ? "translate-x-5 rtl:-translate-x-5" : "translate-x-0",
          )}
        />
      </button>
    </div>
  );
}

function HoursStep(props: StepProps) {
  const { t, time } = useField(props);
  const { draft, set } = props;
  const toggle = (day: (typeof WEEK_DAYS)[number]) =>
    set({
      holidays: draft.holidays.includes(day)
        ? draft.holidays.filter((d) => d !== day)
        : WEEK_DAYS.filter((d) => d === day || draft.holidays.includes(d)),
    });
  return (
    <div className={grid}>
      {time("shiftStart")}
      {time("shiftEnd")}
      <fieldset className="flex flex-col gap-2 sm:col-span-2">
        <legend className={cn(labelClass, "mb-2")}>{t("fields.holidays")}</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
          {WEEK_DAYS.map((day) => {
            const on = draft.holidays.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(day)}
                data-day={day}
                className={cn(
                  "h-11 rounded-lg border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on
                    ? "border-primary bg-accent font-bold text-primary"
                    : "border-border bg-card text-foreground hover:bg-accent",
                )}
              >
                {t(`days.${day}`)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <SwitchRow
        id="employee-overtime"
        label={t("fields.overtime")}
        on={draft.overtime}
        onChange={(overtime) => set({ overtime })}
      />
      {draft.overtime ? (
        <>
          {time("overtimeStart")}
          {time("overtimeEnd")}
        </>
      ) : null}
    </div>
  );
}

/**
 * Step 05: one of the owner's social insurance plans (or none). Payroll takes the plan's employee
 * share of basic salary + housing allowance from the net each month.
 */
function InsuranceStep(props: StepProps) {
  const { t, text, select } = useField(props);
  const { lookups, draft } = props;
  const share = (value: number | null) => String(value ?? 0);
  const plan = lookups.plans.find((p) => p.id === draft.socialWelfare);
  return (
    <div className={grid}>
      {select(
        "socialWelfare",
        lookups.plans.map((p) => ({
          value: p.id,
          label: t("planOption", { name: p.name, share: share(p.employeeShare) }),
        })),
        t("noPlan"),
      )}
      {text("calculationMethod")}
      <p
        className="text-xs text-muted-foreground sm:col-span-2"
        data-plan-hint={plan ? "plan" : "none"}
      >
        {plan ? t("planHint", { share: share(plan.employeeShare) }) : t("noPlanHint")}
      </p>
      {lookups.plans.length === 0 ? (
        <p
          role="note"
          data-no-plans="true"
          className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground sm:col-span-2"
        >
          {t("noPlans")}{" "}
          <Link
            href={`${hrRoutes.insurance}?add=1`}
            className="font-bold text-primary underline-offset-2 hover:underline"
          >
            {t("addPlan")}
          </Link>
        </p>
      ) : null}
    </div>
  );
}

function DashboardStep(props: StepProps) {
  const { t, text, errorOf, aria } = useField(props);
  const { draft, set, lookups, hasLogin } = props;
  const [shown, setShown] = useState(false);
  return (
    <div className={grid}>
      <SwitchRow
        id="employee-dashboard"
        label={t("fields.dashboard")}
        on={draft.dashboard}
        onChange={(dashboard) => set({ dashboard })}
      />
      {draft.dashboard ? (
        <>
          {text("loginName", { dir: "ltr" })}
          <Field name="password" label={t("fields.password")} error={errorOf("password")}>
            <div className="relative">
              {/* The eye sits at the end (left in Arabic) with room kept for it, as in the design. */}
              <input
                id="employee-password"
                type={shown ? "text" : "password"}
                autoComplete="new-password"
                maxLength={255}
                value={draft.password}
                onChange={(e) => set({ password: e.target.value })}
                placeholder={hasLogin ? t("placeholders.passwordKeep") : t("placeholders.password")}
                {...aria("password")}
                className={cn(inputClass, "pe-10")}
              />
              <button
                type="button"
                onClick={() => setShown((s) => !s)}
                aria-label={shown ? t("hidePassword") : t("showPassword")}
                aria-pressed={shown}
                className="absolute end-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {shown ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
              </button>
            </div>
          </Field>
          <PermissionTree
            tree={lookups.permissions}
            selected={draft.permissionIds}
            onChange={(permissionIds) => set({ permissionIds })}
          />
        </>
      ) : null}
    </div>
  );
}

/** A checkbox that can also show "some of them" (indeterminate). */
function TriCheck({
  id,
  state,
  label,
  onChange,
}: {
  id: string;
  state: "all" | "some" | "none";
  label: string;
  onChange: (on: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === "some";
  }, [state]);
  return (
    <input
      ref={ref}
      id={id}
      type="checkbox"
      checked={state === "all"}
      aria-checked={state === "some" ? "mixed" : state === "all"}
      aria-label={label}
      onChange={(e) => onChange(e.target.checked)}
      className="size-4 shrink-0 cursor-pointer rounded border-border accent-primary"
    />
  );
}

/** "الصلاحيات": department > section > permissions, each level with a check-all box. */
function PermissionTree({
  tree,
  selected,
  onChange,
}: {
  tree: PermissionNode[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const t = useTranslations("web.business.hr.employees.form");
  const uid = useId();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const chosen = new Set(selected);
  const stateOf = (ids: string[]) => {
    const n = ids.filter((pid) => chosen.has(pid)).length;
    return n === 0 ? "none" : n === ids.length ? "all" : "some";
  };
  const setMany = (ids: string[], on: boolean) => {
    const next = new Set(chosen);
    for (const pid of ids) {
      if (on) next.add(pid);
      else next.delete(pid);
    }
    onChange([...next]);
  };
  const labelOf = (name: string) => {
    const verb = permissionVerb(name);
    return verb ? t(`permissionVerbs.${verb}`) : name;
  };
  // Sections and departments of the seeded tree are sidebar pages and groups: their names follow
  // the page language; other rows keep the name the backend gives.
  const nav = useTranslations("web.business.nav");
  const navLabel = (key: string | null | undefined, fallback: string) =>
    key === "workspace"
      ? t("permissionWorkspace")
      : key && nav.has(key as never)
        ? nav(key as never)
        : fallback;
  const pageOf = (section: PermissionNode["sections"][number]) =>
    permissionPage(section.permissions.map((p) => p.name));
  const sectionName = (section: PermissionNode["sections"][number]) =>
    navLabel(pageOf(section), section.name);
  const departmentName = (main: PermissionNode) => {
    const groups = new Set(main.sections.map((s) => PAGE_GROUPS.get(pageOf(s) ?? "")));
    const [group] = groups;
    return navLabel(groups.size === 1 ? group : null, main.name);
  };

  return (
    <section
      className="flex flex-col gap-3 sm:col-span-2"
      aria-labelledby={`${uid}-title`}
      data-permissions
    >
      <h4 id={`${uid}-title`} className="text-base font-bold text-foreground">
        {t("fields.permissionIds")}
      </h4>
      {tree.length === 0 ? (
        <p
          className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground"
          data-permissions-empty
        >
          {t("noPermissions")}
        </p>
      ) : null}
      {tree.map((main) => {
        const ids = main.sections.flatMap((s) => s.permissions.map((p) => p.id));
        const open = !closed.has(main.id);
        return (
          <div
            key={main.id}
            className="overflow-hidden rounded-lg border border-border"
            data-department={main.id}
          >
            <div className="flex items-center gap-3 bg-accent/60 px-3 py-2.5">
              <span className="flex-1 text-sm font-bold text-foreground">
                {departmentName(main)}
              </span>
              <TriCheck
                id={`${uid}-${main.id}`}
                state={stateOf(ids)}
                label={departmentName(main)}
                onChange={(on) => setMany(ids, on)}
              />
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`${uid}-${main.id}-body`}
                aria-label={departmentName(main)}
                onClick={() =>
                  setClosed((c) => {
                    const next = new Set(c);
                    if (next.has(main.id)) next.delete(main.id);
                    else next.add(main.id);
                    return next;
                  })
                }
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronDownIcon
                  className={cn("size-4 transition-transform", open && "rotate-180")}
                />
              </button>
            </div>
            {open ? (
              <div id={`${uid}-${main.id}-body`} className="flex flex-col gap-4 p-3">
                {main.sections.map((section) => {
                  const sectionIds = section.permissions.map((p) => p.id);
                  return (
                    <div key={section.id} className="flex flex-col gap-2" data-section={section.id}>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-bold text-foreground">
                          {sectionName(section)}
                        </span>
                        <TriCheck
                          id={`${uid}-${section.id}`}
                          state={stateOf(sectionIds)}
                          label={sectionName(section)}
                          onChange={(on) => setMany(sectionIds, on)}
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {section.permissions.map((permission) => (
                          <label
                            key={permission.id}
                            className="flex h-10 cursor-pointer items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 text-sm font-medium text-foreground"
                            data-permission={permission.name}
                          >
                            <span className="truncate">{labelOf(permission.name)}</span>
                            <input
                              type="checkbox"
                              checked={chosen.has(permission.id)}
                              onChange={(e) => setMany([permission.id], e.target.checked)}
                              className="size-4 shrink-0 cursor-pointer rounded border-border accent-primary"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
