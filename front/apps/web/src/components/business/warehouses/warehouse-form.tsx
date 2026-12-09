"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { Link } from "@/i18n/navigation";
import {
  checkWarehouse,
  type CityOption,
  type WarehouseField,
  type WarehouseFieldError,
  type WarehouseFormState,
  type WarehouseValues,
} from "@/lib/business/warehouses";
import { saveWarehouseAction } from "@/lib/business/warehouses-actions";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const labelClass = "text-sm font-bold text-foreground";

export const WAREHOUSE_FIRST_FIELD = "warehouse-name";

function ErrorText({ id, error }: { id: string; error: WarehouseFieldError | undefined }) {
  const t = useTranslations("web.business.warehouses.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error="true">
      {"code" in error ? t(error.code) : error.text}
    </p>
  );
}

/** What went wrong with the last save (field errors show next to their fields). */
function Failure({ state, visible }: { state: WarehouseFormState; visible: boolean }) {
  const t = useTranslations("web.business.pricing.common.failure");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error && visible) ref.current?.focus();
  }, [state.error, state.seq, visible]);
  if (!state.error || !visible) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-form-error={state.error}
      className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
    >
      <p className="font-bold">{t(state.error)}</p>
      {state.message ? <p className="whitespace-pre-line">{state.message}</p> : null}
    </div>
  );
}

type Props = {
  /** The warehouse being edited; none to add. */
  id?: string;
  initial: WarehouseValues;
  cities: CityOption[];
  /** The list href to come back to (also the cancel link). */
  back: string;
};

/**
 * The add / edit dialog body (designs 01 and 02), saved with a server action (works without
 * JavaScript); on success the list comes back with a notice. Errors of a field go as soon as
 * its value is valid again.
 */
export function WarehouseForm({ id, initial, cities, back }: Props) {
  const t = useTranslations("web.business.warehouses.form");
  const tc = useTranslations("web.business.pricing.common.dialog");
  const locale = useLocale();
  const editing = Boolean(id);
  const [state, action, pending] = useActionState<WarehouseFormState, FormData>(
    saveWarehouseAction,
    {},
  );
  const seq = state.seq ?? 0;
  const start: WarehouseValues = state.values ?? initial;
  const [typed, setTyped] = useState<{ seq: number; values: WarehouseValues }>({
    seq,
    values: {},
  });
  const changed = typed.seq === seq ? typed.values : {};
  const live = checkWarehouse({ ...start, ...changed });
  const liveErrors = live.ok ? {} : live.fieldErrors;
  const errors = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(
      ([field]) => !(field in changed) || field in liveErrors,
    ),
  ) as Partial<Record<WarehouseField, WarehouseFieldError>>;
  const visible =
    Boolean(state.error) &&
    state.error !== "invalid" &&
    !(state.error === "backend" && !state.message);

  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    if (!target.name) return;
    setTyped({ seq, values: { ...changed, [target.name]: target.value } });
  };

  const value = (name: WarehouseField) => start[name] ?? "";
  const described = (name: WarehouseField) =>
    errors[name]
      ? { "aria-invalid": true as const, "aria-describedby": `warehouse-${name}-error` }
      : {};

  const field = (name: WarehouseField, control: ReactNode) => (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={`warehouse-${name}`} className={labelClass}>
        {t(`fields.${name}`)}
      </label>
      {control}
      <ErrorText id={`warehouse-${name}-error`} error={errors[name]} />
    </div>
  );

  const text = (name: WarehouseField, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      id={`warehouse-${name}`}
      name={name}
      type="text"
      defaultValue={value(name)}
      placeholder={t(`placeholders.${name}`)}
      maxLength={255}
      required
      className={inputClass}
      {...described(name)}
      {...extra}
    />
  );

  // A city the list does not have (a renamed or removed city) stays selectable on edit.
  const cityOptions =
    value("cityId") && !cities.some((c) => c.id === value("cityId"))
      ? [...cities, { id: value("cityId"), name: t("currentCity") }]
      : cities;

  return (
    <form
      key={seq}
      action={action}
      onChange={onChange}
      noValidate
      className="flex flex-col"
      data-warehouse-form={editing ? "edit" : "add"}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      {id ? <input type="hidden" name="id" value={id} /> : null}

      <div className="flex flex-col gap-4 px-5 py-6 sm:px-6">
        <Failure state={state} visible={visible} />
        <div className="grid gap-4 sm:grid-cols-2">
          {field("name", text("name", { autoComplete: "organization" }))}
          {field(
            "phone",
            <div
              dir="ltr"
              className="flex min-w-0 items-stretch overflow-hidden rounded-lg border border-border bg-card focus-within:ring-2 focus-within:ring-ring has-aria-invalid:border-destructive"
            >
              {/* The design's country code menu; the backend takes Saudi mobiles only. */}
              <span className="relative flex shrink-0 items-center gap-1 border-e border-border bg-muted/50 ps-3 text-sm font-bold text-foreground">
                <span aria-hidden="true">🇸🇦</span>
                <select
                  name="dialCode"
                  aria-label={t("dialCode")}
                  defaultValue="966"
                  className="h-full cursor-pointer appearance-none bg-transparent ps-1 pe-8 text-sm font-bold text-foreground focus-visible:outline-none"
                >
                  <option value="966">+966</option>
                </select>
                <ChevronDownIcon className="pointer-events-none absolute end-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              </span>
              <input
                id="warehouse-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                defaultValue={value("phone")}
                placeholder="000 000 0000"
                maxLength={20}
                required
                className="h-11 w-full min-w-0 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
                {...described("phone")}
              />
            </div>,
          )}
          {field("country", text("country", { maxLength: 100, autoComplete: "country-name" }))}
          {field(
            "cityId",
            <div className="relative">
              <select
                id="warehouse-cityId"
                name="cityId"
                defaultValue={value("cityId")}
                required
                className={cn(inputClass, "appearance-none pe-9")}
                {...described("cityId")}
              >
                <option value="" disabled>
                  {t("placeholders.cityId")}
                </option>
                {cityOptions.map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>,
          )}
          {field("street", text("street", { autoComplete: "street-address" }))}
          {field(
            "email",
            text("email", { type: "email", dir: "ltr", autoComplete: "email", inputMode: "email" }),
          )}
        </div>
      </div>

      <div className="flex gap-2 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          data-save-warehouse="true"
          className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pending ? tc("saving") : tc("save")}
        </button>
        <Link
          href={back}
          scroll={false}
          className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {tc("cancel")}
        </Link>
      </div>
    </form>
  );
}
