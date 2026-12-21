"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { SlidersIcon } from "@/components/business/bookings/booking-icons";
import { ChevronEndIcon } from "@/components/business/icons";
import { useRouter } from "@/i18n/navigation";
import {
  nightsProblem,
  percentProblem,
  priceProblem,
  windowProblem,
  type CalendarDiscount,
  type CalendarUnit,
  type ValueError,
} from "@/lib/business/calendar";
import {
  saveBasePriceAction,
  saveDiscountAction,
  saveTimingAction,
  type CalendarSaveResult,
} from "@/lib/business/calendar-actions";
import { formatAmount } from "./calendar-format";

type Tab = "availability" | "pricing";

type Editing =
  { kind: "min" | "max" | "window" | "base" } | { kind: "discount"; discount: CalendarDiscount };

export const primaryButton =
  "flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60";
export const quietButton =
  "flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-muted/60 px-4 text-sm font-bold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

/** The text of a failed save: the value's own problem, the backend's text, or the error kind. */
export function useFailureText() {
  const t = useTranslations("web.business.calendar.errors");
  return (result: Extract<CalendarSaveResult, { ok: false }>) =>
    result.problem ? t(result.problem) : (result.message ?? t(result.error));
}

/** A price or percent as the design shows it: the number, then the unit ("120 SAR", "10 %"). */
export function Amount({
  value,
  unit,
  size = "lg",
}: {
  value: number | null;
  unit: string;
  size?: "lg" | "xl";
}) {
  return (
    <span
      dir="ltr"
      className="inline-flex items-baseline gap-1.5 text-foreground"
      data-amount={value ?? ""}
    >
      <span className={cn("font-bold", size === "xl" ? "text-3xl" : "text-2xl")}>
        {value === null ? "-" : formatAmount(value)}
      </span>
      <span className={cn("font-bold", size === "xl" ? "text-xl" : "text-sm")}>{unit}</span>
    </span>
  );
}

/**
 * "الإعدادات" (designs 0-4): the "الإتاحة" tab (shortest and longest stay, how far ahead guests can
 * book) and the "التسعير" tab (base price and the discounts with their switches). A row or card
 * opens the edit box in place of the tabs (title, the number, حفظ / إلغاء).
 */
export function SettingsPanel({
  unit,
  onSaved,
}: {
  unit: CalendarUnit;
  onSaved: (text: string) => void;
}) {
  const t = useTranslations("web.business.calendar");
  const locale = useLocale();
  const router = useRouter();
  const failureText = useFailureText();
  const [tab, setTab] = useState<Tab>("availability");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [switching, startSwitch] = useTransition();

  const done = () => {
    onSaved(t("saved"));
    setEditing(null);
    router.refresh();
  };

  const turnOff = (discount: CalendarDiscount) =>
    startSwitch(async () => {
      setSwitchError(null);
      const result = await saveDiscountAction({
        locale,
        unitId: unit.id,
        discountId: discount.id,
        enabled: true,
        percent: null,
      });
      if (result.ok) {
        onSaved(t("saved"));
        router.refresh();
      } else {
        setSwitchError(failureText(result));
      }
    });

  return (
    <section
      aria-labelledby="calendar-settings-title"
      className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-6 xl:h-full"
      data-settings
    >
      <header className="flex items-center gap-2">
        <SlidersIcon className="size-5 shrink-0 text-primary" />
        <h2 id="calendar-settings-title" className="text-lg font-bold text-foreground sm:text-xl">
          {t("settings.title")}
        </h2>
      </header>

      {editing ? (
        <EditBox unit={unit} editing={editing} onCancel={() => setEditing(null)} onDone={done} />
      ) : (
        <>
          {/* tab-bar: the underline slides to the new tab (packages/theme/interaction.css). */}
          <div
            role="tablist"
            aria-label={t("settings.tabsLabel")}
            className="tab-bar tab-bar-line mt-5 grid grid-cols-2 border-b border-border"
          >
            {(["availability", "pricing"] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`calendar-tab-${key}`}
                aria-selected={tab === key}
                aria-controls="calendar-tab-panel"
                onClick={() => setTab(key)}
                className={cn(
                  "h-11 text-sm",
                  tab === key
                    ? "font-bold text-primary"
                    : "font-medium text-muted-foreground hover:text-foreground",
                )}
                data-tab={key}
              >
                {t(`settings.tabs.${key}`)}
              </button>
            ))}
          </div>
          <div
            key={tab}
            role="tabpanel"
            id="calendar-tab-panel"
            aria-labelledby={`calendar-tab-${tab}`}
            className="tab-panel pt-5"
            data-tab-panel={tab}
          >
            {tab === "availability" ? (
              <>
                <h3 className="text-sm font-bold text-foreground">{t("settings.duration")}</h3>
                <div className="mt-3 flex flex-col gap-3">
                  <SettingRow
                    id="min"
                    label={t("settings.minNights")}
                    value={unit.minNights > 0 ? String(unit.minNights) : t("settings.noLimit")}
                    onEdit={() => setEditing({ kind: "min" })}
                  />
                  <SettingRow
                    id="max"
                    label={t("settings.maxNights")}
                    value={unit.maxNights > 0 ? String(unit.maxNights) : t("settings.noLimit")}
                    onEdit={() => setEditing({ kind: "max" })}
                  />
                </div>
                <hr className="-mx-5 my-5 border-dashed border-border sm:-mx-6" />
                <h3 className="text-sm font-bold text-foreground">{t("settings.window")}</h3>
                <div className="mt-3">
                  <SettingRow
                    id="window"
                    value={t("settings.windowValue", { count: unit.windowMonths })}
                    onEdit={() => setEditing({ kind: "window" })}
                  />
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setEditing({ kind: "base" })}
                  className="-m-2 flex w-[calc(100%+1rem)] flex-col items-start gap-1.5 rounded-lg p-2 text-start transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={t("settings.edit", {
                    name: t(
                      unit.rentType === "hour" ? "settings.basePriceHour" : "settings.basePrice",
                    ),
                  })}
                  data-setting="base"
                >
                  <span className="text-xs text-muted-foreground">
                    {t(unit.rentType === "hour" ? "settings.basePriceHour" : "settings.basePrice")}
                  </span>
                  <Amount value={unit.basePrice} unit={t("currency")} />
                </button>
                <hr className="my-5 border-border" />
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-bold text-foreground">{t("settings.discounts")}</h3>
                  <span
                    className="text-xs text-muted-foreground"
                    data-enabled-count={unit.enabledDiscounts}
                  >
                    {t("settings.enabledCount", { count: unit.enabledDiscounts })}
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{t("settings.discountsHint")}</p>
                <ul className="mt-4 flex flex-col gap-3" aria-busy={switching}>
                  {unit.discounts.map((discount) => (
                    <DiscountCard
                      key={discount.id}
                      discount={discount}
                      disabled={switching}
                      onEdit={() => setEditing({ kind: "discount", discount })}
                      onTurnOff={() => turnOff(discount)}
                    />
                  ))}
                </ul>
                {switchError ? (
                  <p role="alert" className="mt-3 text-xs font-medium text-destructive" data-error>
                    {switchError}
                  </p>
                ) : null}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** A row of the "الإتاحة" tab: its label and value, and the chevron that opens the edit box. */
function SettingRow({
  id,
  label,
  value,
  onEdit,
}: {
  id: string;
  label?: string;
  value: string;
  onEdit: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onEdit}
      className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-start transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      data-setting={id}
    >
      <span className="flex min-w-0 flex-col gap-1">
        {label ? <span className="text-sm font-medium text-foreground">{label}</span> : null}
        <span
          className={cn("text-sm", label ? "text-muted-foreground" : "font-medium text-foreground")}
          data-value
        >
          {value}
        </span>
      </span>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border text-foreground">
        <ChevronEndIcon className="size-4 rtl:rotate-180" />
      </span>
    </button>
  );
}

/** A discount: its name and switch, and its percent ("- %" when off). */
function DiscountCard({
  discount,
  disabled,
  onEdit,
  onTurnOff,
}: {
  discount: CalendarDiscount;
  disabled: boolean;
  onEdit: () => void;
  onTurnOff: () => void;
}) {
  const t = useTranslations("web.business.calendar.settings");
  return (
    <li
      className="relative rounded-xl border border-border bg-card p-3 transition-colors hover:bg-accent/40 sm:p-4"
      data-discount={discount.id}
      data-on={discount.enabled ? "true" : "false"}
    >
      <div className="flex items-start justify-between gap-3">
        {/* The whole card opens the edit box; the switch sits above it. */}
        <button
          type="button"
          onClick={onEdit}
          disabled={disabled}
          aria-label={t("edit", { name: discount.name })}
          className="min-w-0 text-start text-sm text-muted-foreground after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {discount.name}
        </button>
        <span className="relative z-10">
          <Switch
            checked={discount.enabled}
            disabled={disabled}
            onChange={(on) => (on ? onEdit() : onTurnOff())}
            label={discount.name}
          />
        </span>
      </div>
      <p
        dir="ltr"
        className="mt-4 flex items-baseline justify-end gap-1.5 text-foreground"
        data-percent
      >
        <span className="text-2xl font-bold">
          {discount.enabled && discount.percent !== null
            ? formatAmount(discount.percent)
            : t("discountOff")}
        </span>
        <span className="text-sm font-bold">%</span>
      </p>
    </li>
  );
}

/**
 * The discount switch of the design: a grey track when off, the primary colour when on; the knob
 * moves with justify-*, so it follows the page direction.
 */
function Switch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
        checked ? "justify-end bg-primary" : "justify-start bg-muted-foreground/35",
      )}
    >
      <span
        className={cn(
          "size-5 rounded-full bg-card shadow-sm",
          checked && "ring-2 ring-inset ring-primary",
        )}
      />
    </button>
  );
}

/** The edit box of a setting (designs 1, 2, 4): its title, the number, حفظ / إلغاء. */
function EditBox({
  unit,
  editing,
  onCancel,
  onDone,
}: {
  unit: CalendarUnit;
  editing: Editing;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations("web.business.calendar");
  const locale = useLocale();
  const failureText = useFailureText();
  const [pending, start] = useTransition();

  const spec: {
    title: string;
    initial: number | null;
    suffix: string | null;
    hint?: string;
    check: (value: string) => ValueError | null;
    save: (value: string) => Promise<CalendarSaveResult>;
  } =
    editing.kind === "discount"
      ? {
          title: editing.discount.name,
          initial: editing.discount.enabled ? editing.discount.percent : null,
          suffix: "%",
          check: percentProblem,
          save: (value) =>
            saveDiscountAction({
              locale,
              unitId: unit.id,
              discountId: editing.discount.id,
              enabled: editing.discount.enabled,
              percent: value,
            }),
        }
      : editing.kind === "base"
        ? {
            title: t(unit.rentType === "hour" ? "settings.basePriceHour" : "settings.basePrice"),
            initial: unit.basePrice,
            suffix: t("currency"),
            check: priceProblem,
            save: (value) => saveBasePriceAction({ locale, unitId: unit.id, price: value }),
          }
        : editing.kind === "window"
          ? {
              title: t("settings.window"),
              initial: unit.windowMonths,
              suffix: null,
              hint: t("settings.windowHint"),
              check: windowProblem,
              save: (value) =>
                saveTimingAction({ locale, unitId: unit.id, field: "window", value, other: 0 }),
            }
          : {
              title: t(editing.kind === "min" ? "settings.minNights" : "settings.maxNights"),
              initial: editing.kind === "min" ? unit.minNights : unit.maxNights,
              suffix: null,
              check: (value) =>
                nightsProblem(
                  editing.kind as "min" | "max",
                  value,
                  editing.kind === "min" ? unit.maxNights : unit.minNights,
                ),
              save: (value) =>
                saveTimingAction({
                  locale,
                  unitId: unit.id,
                  field: editing.kind as "min" | "max",
                  value,
                  other: editing.kind === "min" ? unit.maxNights : unit.minNights,
                }),
            };

  const [value, setValue] = useState(spec.initial === null ? "" : String(spec.initial));
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problem = spec.check(value);
    if (problem) {
      setError(t(`errors.${problem}`));
      return;
    }
    start(async () => {
      setError(null);
      const result = await spec.save(value);
      if (result.ok) onDone();
      else setError(failureText(result));
    });
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4 pt-6"
      data-edit-box={editing.kind}
    >
      <label
        htmlFor="calendar-edit-value"
        className="text-center text-sm font-bold text-foreground"
      >
        {spec.title}
      </label>
      <EditField suffix={spec.suffix}>
        <input
          id="calendar-edit-value"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          inputMode={editing.kind === "base" ? "decimal" : "numeric"}
          autoComplete="off"
          // The box opens on purpose: the owner came to type this number.
          autoFocus
          placeholder="0"
          aria-invalid={error ? true : undefined}
          aria-describedby={
            error ? "calendar-edit-error" : spec.hint ? "calendar-edit-hint" : undefined
          }
          className="field-sizing-content min-w-[1ch] max-w-full bg-transparent text-center text-3xl font-bold text-foreground outline-none placeholder:text-muted-foreground"
        />
      </EditField>
      {spec.hint && !error ? (
        <p id="calendar-edit-hint" className="-mt-2 text-center text-xs text-muted-foreground">
          {spec.hint}
        </p>
      ) : null}
      {error ? (
        <p
          id="calendar-edit-error"
          role="alert"
          className="-mt-2 text-center text-xs font-medium text-destructive"
          data-error
        >
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <button type="submit" className={primaryButton} disabled={pending} data-save>
          {t("settings.save")}
        </button>
        <button
          type="button"
          className={quietButton}
          onClick={onCancel}
          disabled={pending}
          data-cancel
        >
          {t("settings.cancel")}
        </button>
      </div>
    </form>
  );
}

/** The big number box of the edit boxes and of the night panel ("0 %", "100 SAR"). */
export function EditField({
  suffix,
  muted = false,
  children,
}: {
  suffix: string | null;
  muted?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      dir="ltr"
      className={cn(
        "flex h-14 items-center justify-center gap-2 overflow-hidden rounded-lg border border-border px-3 focus-within:ring-2 focus-within:ring-ring",
        muted ? "bg-muted/60" : "bg-card",
      )}
    >
      {children}
      {suffix ? <span className="shrink-0 text-xl font-bold text-foreground">{suffix}</span> : null}
    </div>
  );
}
