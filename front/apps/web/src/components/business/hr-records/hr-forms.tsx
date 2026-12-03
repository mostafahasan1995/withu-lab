"use client";

import { cn } from "@withu/ui";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { MapPinIcon, SearchIcon } from "@/components/business/icons";
import type { LatLng } from "@/components/business/wizard/location-picker";
import { Link } from "@/i18n/navigation";
import type { HrKind } from "@/lib/business/hr-records";
import { saveHrAction } from "@/lib/business/hr-records-actions";
import {
  checkAttendance,
  checkBenefit,
  checkPlan,
  type HrFieldError,
  type HrFormState,
  type HrValues,
} from "@/lib/business/hr-records-forms";
import {
  BENEFIT_REASONS,
  type AccountOption,
  type EmployeeOption,
} from "@/lib/business/hr-records-rows";
import type { WizardCity } from "@/lib/business/wizard";
import { findPlace } from "@/lib/business/wizard-lookups";

/**
 * The add / edit dialog bodies of the HR record lists (designs hr-attendance 00,
 * hr-entitlements 00, hr-insurance 00-01): saved with a server action (works without
 * JavaScript, except the attendance maps); on success the list comes back with a notice.
 * Errors of a field go as soon as its value is valid again.
 */

const NS = "web.business.hrPayroll";

export const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive read-only:bg-muted read-only:text-muted-foreground";
const labelClass = "text-sm font-bold text-foreground";
/** Selects match `:read-only` in CSS, so they take the input look without the read-only grey. */
const selectClass = inputClass
  .split(" ")
  .filter((name) => !name.startsWith("read-only:"))
  .join(" ");

type FormKind = Exclude<HrKind, "salaries">;
const CHECKERS = { attendance: checkAttendance, entitlements: checkBenefit, insurance: checkPlan };

function ErrorText({ id, error }: { id: string; error: HrFieldError | undefined }) {
  const t = useTranslations(`${NS}.common.errors`);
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

/** The action state, the values to start from and the errors still to show. */
function useHrForm(kind: FormKind, initial: HrValues) {
  const [state, action, pending] = useActionState<HrFormState, FormData>(saveHrAction, {});
  const seq = state.seq ?? 0;
  const start = state.values ?? initial;
  // Values typed since the last answer, to hide the errors of the fields fixed since.
  const [typed, setTyped] = useState<{ seq: number; values: HrValues }>({ seq, values: {} });
  const changed = typed.seq === seq ? typed.values : {};
  const live = CHECKERS[kind]({ ...start, ...changed });
  const liveErrors = live.ok ? {} : live.fieldErrors;
  // A location error belongs to the two hidden fields of its map.
  const owner = (name: string) =>
    name.startsWith("entryL") ? "entryLocation" : name.startsWith("exitL") ? "exitLocation" : name;
  const changedFields = new Set(Object.keys(changed).map(owner));
  const errors = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(
      ([field]) => !changedFields.has(field) || field in liveErrors,
    ),
  );
  const note = (name: string, value: string) =>
    setTyped((prev) => ({
      seq,
      values: { ...(prev.seq === seq ? prev.values : {}), [name]: value },
    }));
  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    if (target.name) note(target.name, target.value);
  };
  // Field checks show next to the fields; the banner is for everything else.
  const visible =
    Boolean(state.error) &&
    state.error !== "invalid" &&
    !(state.error === "backend" && !state.message);
  return { state, action, pending, seq, start, errors, onChange, note, visible };
}

const described = (errors: Record<string, HrFieldError>, name: string) =>
  errors[name] ? { "aria-invalid": true as const, "aria-describedby": `hr-${name}-error` } : {};

function Field({
  name,
  label,
  error,
  children,
  wide,
}: {
  name: string;
  label: string;
  error: HrFieldError | undefined;
  children: ReactNode;
  /** Spans both columns. */
  wide?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2")}>
      <label htmlFor={`hr-${name}`} className={labelClass}>
        {label}
      </label>
      {children}
      <ErrorText id={`hr-${name}-error`} error={error} />
    </div>
  );
}

function Select({
  name,
  value,
  options,
  placeholder,
  errors,
  onValue,
}: {
  name: string;
  value: string;
  options: { value: string; label: string }[];
  placeholder: string;
  errors: Record<string, HrFieldError>;
  /** Controlled when given. */
  onValue?: (value: string) => void;
}) {
  const control = onValue
    ? { value, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onValue(e.target.value) }
    : { defaultValue: value };
  return (
    <div className="relative">
      <select
        id={`hr-${name}`}
        name={name}
        {...control}
        {...described(errors, name)}
        className={cn(selectClass, "appearance-none pe-9")}
      >
        <option value="" disabled>
          {placeholder}
        </option>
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

/** An amount with the currency at its end ("0 … SAR" in the design). */
function Amount({
  name,
  value,
  errors,
}: {
  name: string;
  value: string;
  errors: Record<string, HrFieldError>;
}) {
  const t = useTranslations("web.business");
  return (
    <div className="relative">
      <input
        id={`hr-${name}`}
        name={name}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={value}
        placeholder="0"
        {...described(errors, name)}
        className={cn(inputClass, "pe-14")}
      />
      <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-bold text-foreground">
        {t("currencyShort")}
      </span>
    </div>
  );
}

function DateInput({
  name,
  value,
  errors,
}: {
  name: string;
  value: string;
  errors: Record<string, HrFieldError>;
}) {
  return (
    <input
      id={`hr-${name}`}
      name={name}
      type="date"
      dir="ltr"
      defaultValue={value}
      {...described(errors, name)}
      className={inputClass}
    />
  );
}

/** Save, cancel and (when editing) the "only this record" note. */
function Footer({ back, pending, note }: { back: string; pending: boolean; note?: string }) {
  const t = useTranslations(`${NS}.common.dialog`);
  return (
    <div className="flex flex-col-reverse gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          data-save-hr="true"
          className="inline-flex h-11 min-w-24 items-center justify-center rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
        </button>
        <Link
          href={back}
          scroll={false}
          className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("cancel")}
        </Link>
      </div>
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

function Hidden({ kind, back, id }: { kind: FormKind; back: string; id?: string }) {
  const locale = useLocale();
  return (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="back" value={back} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
    </>
  );
}

const employeeChoices = (employees: EmployeeOption[]) =>
  employees.map((employee) => ({ value: employee.id, label: employee.name }));

/* ---------- end-of-service benefit ---------- */

/** "إضافة مستحقات": employee, reason, amount, date and notes (all required by the backend). */
export function BenefitForm({ back, employees }: { back: string; employees: EmployeeOption[] }) {
  const t = useTranslations(`${NS}.entitlements`);
  const f = useHrForm("entitlements", {});
  const value = (name: string) => f.start[name] ?? "";
  return (
    <form
      key={f.seq}
      action={f.action}
      noValidate
      onChange={f.onChange}
      className="flex flex-col"
      data-hr-form="entitlements"
    >
      <Hidden kind="entitlements" back={back} />
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        <Failure state={f.state} visible={f.visible} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field name="employeeId" label={t("fields.employee")} error={f.errors.employeeId}>
            <Select
              name="employeeId"
              value={value("employeeId")}
              options={employeeChoices(employees)}
              placeholder={t("placeholders.employee")}
              errors={f.errors}
            />
          </Field>
          <Field name="reason" label={t("fields.reason")} error={f.errors.reason}>
            <Select
              name="reason"
              value={value("reason")}
              options={BENEFIT_REASONS.map((reason) => ({
                value: reason,
                label: t(`reasons.${reason}`),
              }))}
              placeholder={t("placeholders.reason")}
              errors={f.errors}
            />
          </Field>
          <Field name="amount" label={t("fields.amount")} error={f.errors.amount}>
            <Amount name="amount" value={value("amount")} errors={f.errors} />
          </Field>
          <Field name="date" label={t("fields.date")} error={f.errors.date}>
            <DateInput name="date" value={value("date")} errors={f.errors} />
          </Field>
          <Field name="note" label={t("fields.note")} error={f.errors.note} wide>
            <textarea
              id="hr-note"
              name="note"
              rows={4}
              maxLength={255}
              defaultValue={value("note")}
              placeholder={t("placeholders.note")}
              {...described(f.errors, "note")}
              className={cn(inputClass, "h-auto min-h-24 resize-y py-2.5")}
            />
          </Field>
        </div>
      </div>
      <Footer back={back} pending={f.pending} />
    </form>
  );
}

/* ---------- social insurance plan ---------- */

/** "اضافة خطة" / "تعديل الخطة": name, the two shares and the two accounts. */
export function PlanForm({
  back,
  id,
  initial,
  accounts,
}: {
  back: string;
  /** The plan being edited; none to add. */
  id?: string;
  initial: HrValues;
  accounts: AccountOption[];
}) {
  const t = useTranslations(`${NS}.insurance`);
  const tc = useTranslations(`${NS}.common.dialog`);
  const f = useHrForm("insurance", initial);
  const value = (name: string) => f.start[name] ?? "";
  const choices = accounts.map((account) => ({ value: account.id, label: account.label }));
  return (
    <form
      key={f.seq}
      action={f.action}
      noValidate
      onChange={f.onChange}
      className="flex flex-col"
      data-hr-form="insurance"
    >
      <Hidden kind="insurance" back={back} id={id} />
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        <Failure state={f.state} visible={f.visible} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field name="name" label={t("fields.name")} error={f.errors.name}>
            <input
              id="hr-name"
              name="name"
              type="text"
              maxLength={255}
              autoComplete="off"
              defaultValue={value("name")}
              placeholder={t("placeholders.name")}
              {...described(f.errors, "name")}
              className={inputClass}
            />
          </Field>
          <Field
            name="employeeShare"
            label={t("fields.employeeShare")}
            error={f.errors.employeeShare}
          >
            <Amount name="employeeShare" value={value("employeeShare")} errors={f.errors} />
          </Field>
          <Field name="companyShare" label={t("fields.companyShare")} error={f.errors.companyShare}>
            <Amount name="companyShare" value={value("companyShare")} errors={f.errors} />
          </Field>
          <Field
            name="deductionsAccount"
            label={t("fields.deductionsAccount")}
            error={f.errors.deductionsAccount}
          >
            <Select
              name="deductionsAccount"
              value={value("deductionsAccount")}
              options={choices}
              placeholder={t("placeholders.deductionsAccount")}
              errors={f.errors}
            />
          </Field>
          <Field
            name="expensesAccount"
            label={t("fields.expensesAccount")}
            error={f.errors.expensesAccount}
            wide
          >
            <Select
              name="expensesAccount"
              value={value("expensesAccount")}
              options={choices}
              placeholder={t("placeholders.expensesAccount")}
              errors={f.errors}
            />
          </Field>
        </div>
      </div>
      <Footer back={back} pending={f.pending} note={id ? tc("note") : undefined} />
    </form>
  );
}

/* ---------- attendance ---------- */

const LocationPicker = dynamic(() => import("@/components/business/wizard/location-picker"), {
  ssr: false,
  loading: () => <MapLoading />,
});

function MapLoading() {
  const t = useTranslations(`${NS}.attendance.map`);
  return (
    <div className="flex size-full items-center justify-center bg-muted text-sm text-muted-foreground">
      {t("loading")}
    </div>
  );
}

/** Riyadh: where the pins start (the design opens with a pin on Riyadh). */
export const START_PIN: LatLng = { lat: 24.7136, lng: 46.6753 };

const pinOf = (lat: string | undefined, lng: string | undefined): LatLng | null => {
  const a = Number(lat);
  const b = Number(lng);
  return lat && lng && Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : null;
};

/** The city closest to a pin (the name under the map), or null without cities. */
export function nearestCity(point: LatLng, cities: WizardCity[]): string | null {
  let best: WizardCity | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const city of cities) {
    const distance = (city.lat - point.lat) ** 2 + (city.lng - point.lng) ** 2;
    if (distance < bestDistance) {
      best = city;
      bestDistance = distance;
    }
  }
  return best?.name ?? null;
}

const fixed = (n: number) => n.toFixed(6);

/** One map: the place search, the map with its pin and the picked coordinates and city. */
function PlaceField({
  side,
  value,
  onPick,
  cities,
  error,
}: {
  side: "entry" | "exit";
  value: LatLng | null;
  onPick: (point: LatLng) => void;
  cities: WizardCity[];
  error: HrFieldError | undefined;
}) {
  const t = useTranslations(`${NS}.attendance`);
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<LatLng | null>(null);
  const [notFound, setNotFound] = useState(false);
  const labels = useMemo(
    () => ({
      label: t(`map.${side}`),
      pin: t("map.pin"),
      zoomIn: t("map.zoomIn"),
      zoomOut: t("map.zoomOut"),
    }),
    [t, side],
  );
  const search = () => {
    const place = findPlace(query, cities);
    setNotFound(!place);
    if (!place) return;
    const point = { lat: place.lat, lng: place.lng };
    setFocus(point);
    onPick(point);
  };
  const city = value ? nearestCity(value, cities) : null;
  const errorId = `hr-${side}Location-error`;

  return (
    <fieldset className="flex min-w-0 flex-col gap-2" data-place={side}>
      <legend className={cn(labelClass, "mb-2 flex flex-wrap items-center gap-1")}>
        <MapPinIcon className="size-4 text-primary" />
        {t(`fields.${side}Location`)}
        <span className="text-xs font-normal text-muted-foreground">({t("map.hint")})</span>
      </legend>
      <div
        className={cn(
          "flex flex-col overflow-hidden rounded-xl border bg-card",
          error ? "border-destructive" : "border-border",
        )}
      >
        <div className="flex gap-2 p-2">
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  search();
                }
              }}
              placeholder={t("map.search")}
              aria-label={t("map.search")}
              data-place-search={side}
              className={cn(inputClass, "h-10 ps-9")}
            />
          </div>
          <button
            type="button"
            onClick={search}
            data-place-go={side}
            className="h-10 shrink-0 rounded-lg border border-border bg-card px-5 text-sm font-bold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("map.searchButton")}
          </button>
        </div>
        {notFound ? (
          <p className="px-3 pb-2 text-xs font-medium text-destructive" role="alert">
            {t("map.notFound")}
          </p>
        ) : null}
        <div className="h-52 bg-muted" data-map={side}>
          <LocationPicker value={value} focus={focus} onPick={onPick} labels={labels} />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs">
          <span
            className="flex items-center gap-1 font-bold text-foreground"
            data-place-city={side}
          >
            <MapPinIcon className="size-4 text-primary" />
            {city ?? "-"}
          </span>
          <span dir="ltr" className="text-muted-foreground" data-place-coords={side}>
            {value ? `${fixed(value.lat)}, ${fixed(value.lng)}` : "-"}
          </span>
        </div>
      </div>
      {error ? <ErrorText id={errorId} error={error} /> : null}
    </fieldset>
  );
}

/**
 * "إضافة حضور موظف": the employee (its nationality and IBAN shown from the employee file), the
 * day, the entry and exit times and the two places picked on maps.
 */
export function AttendanceForm({
  back,
  employees,
  cities,
}: {
  back: string;
  employees: EmployeeOption[];
  cities: WizardCity[];
}) {
  const initial = useMemo(
    () => ({
      entryLat: fixed(START_PIN.lat),
      entryLng: fixed(START_PIN.lng),
      exitLat: fixed(START_PIN.lat),
      exitLng: fixed(START_PIN.lng),
    }),
    [],
  );
  const f = useHrForm("attendance", initial);
  const value = (name: string) => f.start[name] ?? "";
  return (
    <AttendanceFields
      key={f.seq}
      f={f}
      value={value}
      employees={employees}
      cities={cities}
      back={back}
    />
  );
}

function AttendanceFields({
  f,
  value,
  employees,
  cities,
  back,
}: {
  f: ReturnType<typeof useHrForm>;
  value: (name: string) => string;
  employees: EmployeeOption[];
  cities: WizardCity[];
  back: string;
}) {
  const t = useTranslations(`${NS}.attendance`);
  const [employeeId, setEmployeeId] = useState(value("employeeId"));
  const [entry, setEntry] = useState(pinOf(value("entryLat"), value("entryLng")));
  const [exit, setExit] = useState(pinOf(value("exitLat"), value("exitLng")));
  const employee = employees.find((e) => e.id === employeeId) ?? null;
  const pick = (side: "entry" | "exit") => (point: LatLng) => {
    (side === "entry" ? setEntry : setExit)(point);
    f.note(`${side}Lat`, fixed(point.lat));
    f.note(`${side}Lng`, fixed(point.lng));
  };
  const section = "text-base font-bold text-foreground";

  return (
    <form
      action={f.action}
      noValidate
      onChange={f.onChange}
      className="flex flex-col"
      data-hr-form="attendance"
    >
      <Hidden kind="attendance" back={back} />
      <input type="hidden" name="entryLat" value={entry ? fixed(entry.lat) : ""} />
      <input type="hidden" name="entryLng" value={entry ? fixed(entry.lng) : ""} />
      <input type="hidden" name="exitLat" value={exit ? fixed(exit.lat) : ""} />
      <input type="hidden" name="exitLng" value={exit ? fixed(exit.lng) : ""} />
      <div className="flex flex-col gap-5 px-5 py-5 sm:px-6">
        <Failure state={f.state} visible={f.visible} />

        <section className="flex flex-col gap-4" aria-labelledby="hr-att-employee">
          <h3 id="hr-att-employee" className={section}>
            {t("sections.employee")}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field name="employeeId" label={t("fields.employee")} error={f.errors.employeeId}>
              <Select
                name="employeeId"
                value={employeeId}
                onValue={setEmployeeId}
                options={employeeChoices(employees)}
                placeholder={t("placeholders.employee")}
                errors={f.errors}
              />
            </Field>
            <Field name="date" label={t("fields.date")} error={f.errors.date}>
              <DateInput name="date" value={value("date")} errors={f.errors} />
            </Field>
            <Field name="nationality" label={t("fields.nationality")} error={undefined}>
              <input
                id="hr-nationality"
                type="text"
                readOnly
                value={employee?.nationality ?? ""}
                placeholder={t("placeholders.nationality")}
                className={inputClass}
                data-employee-nationality="true"
              />
            </Field>
            <Field name="iban" label={t("fields.iban")} error={undefined}>
              <input
                id="hr-iban"
                type="text"
                readOnly
                dir="ltr"
                value={employee?.iban ?? ""}
                placeholder={t("placeholders.iban")}
                className={cn(inputClass, "text-end")}
                data-employee-iban="true"
              />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">{t("employeeNote")}</p>
        </section>

        {(["entry", "exit"] as const).map((side) => (
          <section key={side} className="flex flex-col gap-4" aria-labelledby={`hr-att-${side}`}>
            <h3 id={`hr-att-${side}`} className={section}>
              {t(`sections.${side}`)}
            </h3>
            <Field name={side} label={t(`fields.${side}`)} error={f.errors[side]}>
              <input
                id={`hr-${side}`}
                name={side}
                type="time"
                dir="ltr"
                step={60}
                defaultValue={value(side)}
                {...described(f.errors, side)}
                className={inputClass}
              />
            </Field>
            <PlaceField
              side={side}
              value={side === "entry" ? entry : exit}
              onPick={pick(side)}
              cities={cities}
              error={f.errors[`${side}Location`]}
            />
          </section>
        ))}
      </div>
      <Footer back={back} pending={f.pending} note={t("footerNote")} />
    </form>
  );
}
