"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition, type ReactNode } from "react";
import { CalendarIcon } from "@/components/business/icons";
import { MoneyIcon, SaveIcon, SlidersIcon } from "@/components/business/bookings/booking-icons";
import { SuffixInput, Toggle } from "@/components/business/wizard/wizard-ui";
import { useRouter } from "@/i18n/navigation";
import {
  editPricesHref,
  priceFormErrors,
  type PriceErrorCode,
  type PriceForm,
  type UnitPrices,
} from "@/lib/business/prices";
import { savePricesAction, type SavePricesResult } from "@/lib/business/prices-actions";
import type { FieldError } from "@/lib/business/properties-form";
import { WEEKEND_DAYS, type WeekendDay } from "@/lib/business/wizard";
import { CoinsIcon, ColumnsIcon, ResetIcon, TagIcon } from "./price-icons";

type Failure = Extract<SavePricesResult, { ok: false }>;

const cardClass = "flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4";
const titleClass = "text-sm font-bold text-foreground";

/** Error under a field: the form's own code, or the backend's text. */
function FieldMessage({
  id,
  code,
  backend,
}: {
  id: string;
  code: PriceErrorCode | undefined;
  backend: FieldError | undefined;
}) {
  const t = useTranslations("web.business.prices.errors");
  const text = code ? t(code) : backend && "text" in backend ? backend.text : null;
  if (!text) return null;
  return (
    <p
      id={id}
      className="text-xs font-medium text-destructive"
      data-field-error={code ?? "backend"}
    >
      {text}
    </p>
  );
}

/** A section of the page: icon, title and hint, then its fields (design 02). */
function Section({
  id,
  icon,
  title,
  hint,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      data-section={id}
      className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center gap-3 border-b border-border px-4 py-4 sm:px-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
          {icon}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={`${id}-title`} className="text-base font-bold text-foreground">
            {title}
          </h2>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
      </header>
      <div className="flex flex-col gap-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** Title + switch, then the input (or "off"). Used by the main prices and the promotions. */
function SwitchCard({
  id,
  title,
  on,
  onToggle,
  value,
  onValue,
  suffix,
  error,
  backend,
  showError,
  offText,
  description,
}: {
  id: string;
  title: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  value: string;
  onValue: (value: string) => void;
  suffix: string;
  error: PriceErrorCode | undefined;
  backend?: FieldError;
  showError: boolean;
  offText: string;
  description?: string | null;
}) {
  return (
    <div
      className={cn(cardClass, on && "border-primary/40")}
      data-switch-card={id}
      data-on={on ? "true" : "false"}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <label htmlFor={`${id}-switch`} className={titleClass}>
            {title}
          </label>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
        <Toggle id={`${id}-switch`} checked={on} onChange={onToggle} label={title} />
      </div>
      {on ? (
        <>
          <SuffixInput
            id={id}
            value={value}
            onChange={onValue}
            suffix={suffix}
            inputMode="decimal"
            label={title}
            error={showError && error ? "invalid" : undefined}
          />
          <FieldMessage id={`${id}-error`} code={showError ? error : undefined} backend={backend} />
        </>
      ) : (
        <p className="text-xs text-muted-foreground">{offText}</p>
      )}
    </div>
  );
}

/** A switch row of the settings section ("weekend price", "deposit", "limit bookings"). */
function SwitchRow({
  id,
  title,
  on,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <div
      className="flex flex-col gap-4 border-b border-border pb-5 last:border-b-0 last:pb-0"
      data-setting={id}
    >
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`${id}-switch`} className={titleClass}>
          {title}
        </label>
        <Toggle id={`${id}-switch`} checked={on} onChange={onToggle} label={title} />
      </div>
      {on ? children : null}
    </div>
  );
}

/** A labelled input with its unit and error (settings section). */
function LabelledInput({
  id,
  label,
  value,
  onValue,
  suffix,
  placeholder,
  error,
  backend,
  showError,
  inputMode = "decimal",
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onValue: (value: string) => void;
  suffix: string;
  placeholder?: string;
  error: PriceErrorCode | undefined;
  backend?: FieldError;
  showError: boolean;
  inputMode?: "numeric" | "decimal";
  disabled?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <SuffixInput
        id={id}
        value={value}
        onChange={onValue}
        suffix={suffix}
        placeholder={placeholder}
        inputMode={inputMode}
        disabled={disabled}
        error={showError && error ? "invalid" : undefined}
      />
      <FieldMessage id={`${id}-error`} code={showError ? error : undefined} backend={backend} />
    </div>
  );
}

const same = (a: PriceForm, b: PriceForm) => JSON.stringify(a) === JSON.stringify(b);

/**
 * "Edit prices" of one unit (designs 02, 03): main prices (day / hour), promotions (percent off
 * the base price), weekend price (one for the three days or per ticked day), deposit and booking
 * limits. One save sends everything (src/lib/business/prices-actions.ts); "undo the changes"
 * goes back to the saved values.
 */
export function PriceEditForm({ prices, saved }: { prices: UnitPrices; saved: boolean }) {
  const t = useTranslations("web.business.prices.edit");
  const tw = useTranslations("web.business.wizard.steps.weekend.days");
  const currency = useTranslations("web.business")("currency");
  const locale = useLocale();
  const router = useRouter();
  const [form, setForm] = useState<PriceForm>(prices.form);
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, startTransition] = useTransition();
  const errors = priceFormErrors(form);
  const backend = failure?.fieldErrors ?? {};
  const changed = !same(form, prices.form);

  const set = (patch: Partial<PriceForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setFailure(null);
  };
  /** An error shows once the owner tried to save, or as soon as the value is typed. */
  const show = (value: string) => tried || value.trim() !== "";
  const setPromo = (id: string, patch: Partial<PriceForm["promos"][string]>) => {
    const current = form.promos[id] ?? { on: false, percent: "" };
    set({ promos: { ...form.promos, [id]: { ...current, ...patch } } });
  };
  const setDay = (day: WeekendDay, patch: Partial<PriceForm["weekendDays"][WeekendDay]>) =>
    set({ weekendDays: { ...form.weekendDays, [day]: { ...form.weekendDays[day], ...patch } } });

  function save() {
    setTried(true);
    if (Object.keys(errors).length > 0) {
      setFailure({ ok: false, error: "invalid" });
      return;
    }
    const body = new FormData();
    body.set("locale", locale);
    body.set("unitId", prices.unitId);
    body.set("form", JSON.stringify(form));
    startTransition(async () => {
      try {
        const result = await savePricesAction(body);
        if (!result.ok) {
          setFailure(result);
          return;
        }
        setFailure(null);
        router.replace(`${editPricesHref(prices.unitId)}?saved=1`, { scroll: false });
        router.refresh();
      } catch {
        setFailure({ ok: false, error: "unavailable" });
      }
    });
  }

  function reset() {
    setForm(prices.form);
    setTried(false);
    setFailure(null);
  }

  const modeCard = (
    mode: PriceForm["weekendMode"],
    icon: ReactNode,
    title: string,
    text: string,
  ) => (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-2 has-focus-visible:ring-ring",
      )}
    >
      <span className="text-primary">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={titleClass}>{title}</span>
        <span className="text-xs text-muted-foreground">{text}</span>
      </span>
      <input
        type="radio"
        name="weekend-mode"
        value={mode}
        checked={form.weekendMode === mode}
        onChange={() => set({ weekendMode: mode })}
        className="size-5 shrink-0 accent-primary"
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-5" data-price-form={prices.unitId}>
      {saved && !changed && !failure ? (
        <p
          role="status"
          data-saved="prices"
          className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm font-medium text-success"
        >
          {t("saved")}
        </p>
      ) : null}

      <Section
        id="main"
        icon={<CoinsIcon className="size-5" />}
        title={t("main.title")}
        hint={t("main.hint")}
      >
        <div className="grid gap-3 md:grid-cols-2">
          <SwitchCard
            id="price-daily"
            title={t("main.daily")}
            on={form.dailyOn}
            onToggle={(dailyOn) => set({ dailyOn })}
            value={form.dailyPrice}
            onValue={(dailyPrice) => set({ dailyPrice })}
            suffix={currency}
            error={errors.dailyPrice}
            backend={backend.dailyPrice}
            showError={show(form.dailyPrice)}
            offText={t("off")}
          />
          <SwitchCard
            id="price-hourly"
            title={t("main.hourly")}
            on={form.hourlyOn}
            onToggle={(hourlyOn) => set({ hourlyOn })}
            value={form.hourlyPrice}
            onValue={(hourlyPrice) => set({ hourlyPrice })}
            suffix={currency}
            error={errors.hourlyPrice}
            backend={backend.hourlyPrice}
            showError={show(form.hourlyPrice)}
            offText={t("off")}
          />
        </div>
        {tried && !form.dailyOn && !form.hourlyOn ? (
          <p className="text-xs font-medium text-destructive" data-field-error="price-kind">
            {t("main.oneNeeded")}
          </p>
        ) : null}
      </Section>

      <Section
        id="promos"
        icon={<TagIcon className="size-5" />}
        title={t("promos.title")}
        hint={t("promos.hint")}
      >
        {prices.promos.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("promos.empty")}</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {prices.promos.map((promo) => {
              const value = form.promos[promo.id] ?? { on: false, percent: "" };
              return (
                <SwitchCard
                  key={promo.id}
                  id={`promo-${promo.id}`}
                  title={promo.name}
                  description={promo.description}
                  on={value.on}
                  onToggle={(on) => setPromo(promo.id, { on })}
                  value={value.percent}
                  onValue={(percent) => setPromo(promo.id, { percent })}
                  suffix="%"
                  error={errors[`promo.${promo.id}`]}
                  showError={show(value.percent)}
                  offText={t("off")}
                />
              );
            })}
          </div>
        )}
        {backend.promos ? (
          <FieldMessage id="promos-error" code={undefined} backend={backend.promos} />
        ) : null}
      </Section>

      <Section
        id="settings"
        icon={<SlidersIcon className="size-5" />}
        title={t("settings.title")}
        hint={t("settings.hint")}
      >
        <SwitchRow
          id="weekend"
          title={t("settings.weekend")}
          on={form.weekendOn}
          onToggle={(weekendOn) => set({ weekendOn })}
        >
          <div
            className="grid gap-3 md:grid-cols-2"
            role="radiogroup"
            aria-label={t("settings.weekend")}
          >
            {modeCard(
              "same",
              <MoneyIcon className="size-5" />,
              t("settings.same"),
              t("settings.sameText"),
            )}
            {modeCard(
              "perDay",
              <ColumnsIcon className="size-5" />,
              t("settings.perDay"),
              t("settings.perDayText"),
            )}
          </div>
          {form.weekendMode === "same" ? (
            <div className="rounded-xl border border-border p-4 md:max-w-none" data-weekend="same">
              <div className="md:w-1/2">
                <LabelledInput
                  id="weekend-price"
                  label={t("settings.price")}
                  value={form.weekendPrice}
                  onValue={(weekendPrice) => set({ weekendPrice })}
                  suffix={currency}
                  placeholder={t("settings.pricePlaceholder")}
                  error={errors.weekendPrice}
                  backend={backend.weekend}
                  showError={show(form.weekendPrice)}
                />
              </div>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-3" data-weekend="perDay">
              {WEEKEND_DAYS.map((day) => {
                const value = form.weekendDays[day];
                return (
                  <div
                    key={day}
                    data-weekend-day={day}
                    data-on={value.on ? "true" : "false"}
                    className={cn(cardClass, value.on && "border-primary/40 bg-primary/5")}
                  >
                    <label className="flex cursor-pointer items-center justify-between gap-3">
                      <span className="flex items-center gap-2">
                        <CalendarIcon className="size-4 text-primary" />
                        <span className={titleClass}>{tw(day)}</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={value.on}
                        onChange={() => setDay(day, { on: !value.on })}
                        aria-label={t("settings.customDay", { day: tw(day) })}
                        className="size-5 shrink-0 rounded accent-primary"
                      />
                    </label>
                    <LabelledInput
                      id={`weekend-${day}`}
                      label={t("settings.dayPrice")}
                      value={value.on ? value.price : ""}
                      onValue={(price) => setDay(day, { price })}
                      suffix={currency}
                      placeholder={t("settings.basePrice")}
                      disabled={!value.on}
                      error={value.on ? errors[`weekend.${day}`] : undefined}
                      showError={value.on && show(value.price)}
                    />
                    <p
                      className={cn(
                        "flex items-center gap-1.5 text-xs",
                        value.on ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                      {value.on ? t("settings.custom") : t("settings.usesBase")}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </SwitchRow>

        <SwitchRow
          id="deposit"
          title={t("settings.deposit")}
          on={form.depositOn}
          onToggle={(depositOn) => set({ depositOn })}
        >
          <div className="md:w-1/2">
            <LabelledInput
              id="deposit-percent"
              label={t("settings.deposit")}
              value={form.depositPercent}
              onValue={(depositPercent) => set({ depositPercent })}
              suffix="%"
              error={errors.depositPercent}
              backend={backend.depositPercent}
              showError={show(form.depositPercent)}
            />
          </div>
        </SwitchRow>

        <SwitchRow
          id="limit"
          title={t("settings.limit")}
          on={form.limitOn}
          onToggle={(limitOn) => set({ limitOn })}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <LabelledInput
              id="limit-min"
              label={t("settings.min")}
              value={form.minBooking}
              onValue={(minBooking) => set({ minBooking })}
              suffix={t("settings.days")}
              placeholder={t("settings.duration")}
              inputMode="numeric"
              error={errors.minBooking}
              backend={backend.minBooking}
              showError={show(form.minBooking)}
            />
            <LabelledInput
              id="limit-max"
              label={t("settings.max")}
              value={form.maxBooking}
              onValue={(maxBooking) => set({ maxBooking })}
              suffix={t("settings.days")}
              placeholder={t("settings.duration")}
              inputMode="numeric"
              error={errors.maxBooking}
              backend={backend.maxBooking}
              showError={show(form.maxBooking)}
            />
          </div>
        </SwitchRow>
      </Section>

      {failure ? (
        <p
          role="alert"
          data-save-error={failure.error}
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          {failure.message ?? t(`failure.${failure.error}`)}
        </p>
      ) : null}

      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-border bg-card px-4 py-3 lg:-mx-8 lg:px-8">
        <button
          type="button"
          onClick={reset}
          disabled={pending || !changed}
          data-reset-prices="true"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <ResetIcon className="size-4" />
          {t("reset")}
        </button>
        <button
          type="button"
          onClick={save}
          disabled={pending}
          aria-busy={pending}
          data-save-prices="true"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground shadow-sm hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          <SaveIcon className="size-4" />
          {pending ? t("saving") : t("save")}
        </button>
      </div>
    </div>
  );
}
