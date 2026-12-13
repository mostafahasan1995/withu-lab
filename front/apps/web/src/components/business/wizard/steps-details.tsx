"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { BuildingIcon, ClockIcon, PlusIcon } from "@/components/business/icons";
import { ListingCard } from "@/components/cards/listing-card";
import {
  RULES_MAX,
  sentPrice,
  toggled,
  WEEKEND_DAYS,
  type WizardDraft,
} from "@/lib/business/wizard";
import { FeatureGrid, type StepProps } from "./steps-basics";
import {
  BellIcon,
  BoltIcon,
  CheckIcon,
  KeyIcon,
  ShieldIcon,
  TrashIcon,
  UserIcon,
} from "./wizard-icons";
import {
  ChoiceCard,
  CharCount,
  EmptyChoices,
  ErrorLine,
  Field,
  inputClass,
  labelClass,
  StepLayout,
  SuffixInput,
  textareaClass,
  Toggle,
} from "./wizard-ui";

/** Steps 10-18: vibe, booking, prices, services, discounts, entry, host and the preview. */

const T = "web.business.wizard.steps";
const CURRENCY = "SAR";

/** 10: vibe (main descriptions) and highlights (exceptions). */
export function VibeStep({ draft, set, lookups }: StepProps) {
  const t = useTranslations(`${T}.vibe`);
  return (
    <StepLayout title={t("title")} text={t("text")}>
      <section className="flex flex-col gap-3" aria-labelledby="vibe-main">
        <h2 id="vibe-main" className={labelClass}>
          {t("main")}
        </h2>
        <FeatureGrid
          name="mainItems"
          options={lookups.mainItems}
          selected={draft.mainItems}
          onToggle={(id) => set({ mainItems: toggled(draft.mainItems, id) })}
          empty={t("empty")}
        />
      </section>
      <section className="flex flex-col gap-3" aria-labelledby="vibe-exceptions">
        <h2 id="vibe-exceptions" className={labelClass}>
          {t("exceptions")}
        </h2>
        <FeatureGrid
          name="exceptions"
          options={lookups.exceptions}
          selected={draft.exceptions}
          onToggle={(id) => set({ exceptions: toggled(draft.exceptions, id) })}
          empty={t("empty")}
        />
      </section>
    </StepLayout>
  );
}

/** 11: instant booking or requests. */
export function BookingStep({ draft, set }: StepProps) {
  const t = useTranslations(`${T}.booking`);
  return (
    <StepLayout title={t("title")} text={t("text")}>
      <div className="flex flex-col gap-3" role="radiogroup" aria-labelledby="step-title">
        <ChoiceCard
          type="radio"
          name="reservationType"
          checked={draft.reservationType === "auto"}
          onChange={() => set({ reservationType: "auto" })}
          title={t("auto.title")}
          text={t("auto.text")}
          icon={BoltIcon}
        />
        <ChoiceCard
          type="radio"
          name="reservationType"
          checked={draft.reservationType === "request"}
          onChange={() => set({ reservationType: "request" })}
          title={t("request.title")}
          text={t("request.text")}
          icon={CheckIcon}
        />
      </div>
    </StepLayout>
  );
}

function PriceCard({
  id,
  title,
  on,
  onToggle,
  value,
  onValue,
  error,
  note,
}: {
  id: string;
  title: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  value: string;
  onValue: (v: string) => void;
  error: StepProps["errors"][string];
  /** A line under the price (the WithU commission). */
  note?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4",
        on ? "border-primary bg-primary/5" : "border-border",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`${id}-switch`} className={labelClass}>
          {title}
        </label>
        <Toggle id={`${id}-switch`} checked={on} onChange={onToggle} label={title} />
      </div>
      {on ? (
        <>
          <SuffixInput
            id={id}
            value={value}
            onChange={onValue}
            suffix={CURRENCY}
            label={title}
            error={error}
          />
          <ErrorLine id={`${id}-error`} code={value ? error : undefined} />
          {note ? <p className="text-xs text-primary">{note}</p> : null}
        </>
      ) : null}
    </div>
  );
}

/** 12: daily / hourly price and the booking length limits. */
export function PricesStep({ draft, set, errors }: StepProps) {
  const t = useTranslations(`${T}.prices`);
  const unit = draft.dailyOn ? t("days") : t("hours");
  return (
    <StepLayout title={t("title")} text={t("text")}>
      <div className="flex flex-col gap-3">
        <p className={labelClass}>{t("anytime")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <PriceCard
            id="wizard-daily"
            title={t("daily")}
            on={draft.dailyOn}
            onToggle={(dailyOn) => set({ dailyOn })}
            value={draft.dailyPrice}
            onValue={(dailyPrice) => set({ dailyPrice })}
            error={errors.dailyPrice}
            note={t("commission")}
          />
          <PriceCard
            id="wizard-hourly"
            title={t("hourly")}
            on={draft.hourlyOn}
            onToggle={(hourlyOn) => set({ hourlyOn })}
            value={draft.hourlyPrice}
            onValue={(hourlyPrice) => set({ hourlyPrice })}
            error={errors.hourlyPrice}
            note={t("commission")}
          />
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="wizard-limit" className={labelClass}>
            {t("limit")}
          </label>
          <Toggle
            id="wizard-limit"
            checked={draft.limitBooking}
            onChange={(limitBooking) => set({ limitBooking })}
            label={t("limit")}
          />
        </div>
        {draft.limitBooking ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              id="wizard-min"
              label={t("min")}
              error={draft.minBooking ? errors.minBooking : undefined}
            >
              <SuffixInput
                id="wizard-min"
                value={draft.minBooking}
                onChange={(minBooking) => set({ minBooking })}
                suffix={unit}
                placeholder={t("min")}
                error={errors.minBooking}
              />
            </Field>
            <Field
              id="wizard-max"
              label={t("max")}
              error={draft.maxBooking ? errors.maxBooking : undefined}
            >
              <SuffixInput
                id="wizard-max"
                value={draft.maxBooking}
                onChange={(maxBooking) => set({ maxBooking })}
                suffix={unit}
                placeholder={t("max")}
                error={errors.maxBooking}
              />
            </Field>
          </div>
        ) : null}
      </div>
    </StepLayout>
  );
}

/** 13: weekend price (same for the three days, or per day) and the deposit percent. */
export function WeekendStep({ draft, set, errors }: StepProps) {
  const t = useTranslations(`${T}.weekend`);
  const tab = (mode: WizardDraft["weekendMode"]) =>
    cn(
      "h-9 flex-1 rounded-md text-sm transition-colors",
      draft.weekendMode === mode
        ? "bg-card font-bold text-primary shadow-sm"
        : "text-muted-foreground hover:text-foreground",
    );
  return (
    <StepLayout title={t("title")} text={t("text")}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="wizard-weekend" className={labelClass}>
            {t("weekend")}
          </label>
          <Toggle
            id="wizard-weekend"
            checked={draft.weekendOn}
            onChange={(weekendOn) => set({ weekendOn })}
            label={t("weekend")}
          />
        </div>
        {draft.weekendOn ? (
          <>
            <div
              className="flex gap-1 rounded-lg bg-muted p-1"
              role="group"
              aria-label={t("weekend")}
            >
              <button
                type="button"
                aria-pressed={draft.weekendMode === "same"}
                className={tab("same")}
                onClick={() => set({ weekendMode: "same" })}
              >
                {t("same")}
              </button>
              <button
                type="button"
                aria-pressed={draft.weekendMode === "perDay"}
                className={tab("perDay")}
                onClick={() => set({ weekendMode: "perDay" })}
              >
                {t("perDay")}
              </button>
            </div>
            {draft.weekendMode === "same" ? (
              <Field
                id="wizard-weekend-price"
                label={t("sameLabel")}
                error={draft.weekendPrice ? errors.weekendPrice : undefined}
              >
                <SuffixInput
                  id="wizard-weekend-price"
                  value={draft.weekendPrice}
                  onChange={(weekendPrice) => set({ weekendPrice })}
                  suffix={CURRENCY}
                  inputMode="decimal"
                  error={errors.weekendPrice}
                />
              </Field>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                {WEEKEND_DAYS.map((day) => (
                  <Field
                    key={day}
                    id={`wizard-weekend-${day}`}
                    label={t(`days.${day}`)}
                    error={draft.weekendDays[day] ? errors[`weekend.${day}`] : undefined}
                  >
                    <SuffixInput
                      id={`wizard-weekend-${day}`}
                      value={draft.weekendDays[day]}
                      onChange={(v) => set({ weekendDays: { ...draft.weekendDays, [day]: v } })}
                      suffix={CURRENCY}
                      inputMode="decimal"
                      error={errors[`weekend.${day}`]}
                    />
                  </Field>
                ))}
              </div>
            )}
          </>
        ) : null}
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="wizard-deposit" className={labelClass}>
            {t("deposit")}
          </label>
          <Toggle
            id="wizard-deposit"
            checked={draft.depositOn}
            onChange={(depositOn) => set({ depositOn })}
            label={t("deposit")}
          />
        </div>
        {draft.depositOn ? (
          <Field
            id="wizard-deposit-percent"
            label={t("depositLabel")}
            error={draft.depositPercent ? errors.depositPercent : undefined}
          >
            <SuffixInput
              id="wizard-deposit-percent"
              value={draft.depositPercent}
              onChange={(depositPercent) => set({ depositPercent })}
              suffix="%"
              error={errors.depositPercent}
            />
          </Field>
        ) : null}
      </div>
    </StepLayout>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 14: special features and extra paid services (saved ones and new ones). */
export function ServicesStep({ draft, set, errors, lookups }: StepProps) {
  const t = useTranslations(`${T}.services`);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const priceOk = /^\d+(\.\d{1,2})?$/.test(price.trim());
  const canAdd = name.trim() !== "" && name.trim().length <= 255 && priceOk;

  function add() {
    if (!canAdd) return;
    set({ newServices: [...draft.newServices, { name: name.trim(), price: price.trim() }] });
    setName("");
    setPrice("");
    setAdding(false);
  }

  return (
    <StepLayout title={t("title")} text={t("text")}>
      <section className="flex flex-col gap-3" aria-labelledby="services-special">
        <h2 id="services-special" className={labelClass}>
          {t("special")}
        </h2>
        <FeatureGrid
          name="exceptional"
          options={lookups.exceptional}
          selected={draft.features}
          onToggle={(id) => set({ features: toggled(draft.features, id) })}
          empty={t("emptySpecial")}
        />
      </section>
      <section className="flex flex-col gap-3" aria-labelledby="services-extra">
        <div className="flex items-center justify-between gap-3">
          <h2 id="services-extra" className={labelClass}>
            {t("extra")}
          </h2>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            <PlusIcon className="size-4" />
            {t("add")}
          </button>
        </div>
        {lookups.services.length > 0 ? (
          <>
            <p className="text-xs text-muted-foreground">{t("saved")}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {lookups.services.map((s) => (
                <ChoiceCard
                  key={s.id}
                  type="checkbox"
                  name="services"
                  checked={draft.services.includes(s.id)}
                  onChange={() => set({ services: toggled(draft.services, s.id) })}
                  title={s.name}
                  text={`${s.price} ${CURRENCY}`}
                  layout="stack"
                />
              ))}
            </div>
          </>
        ) : null}
        {adding ? (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-end">
            <Field id="wizard-service-name" label={t("name")}>
              <input
                id="wizard-service-name"
                value={name}
                onChange={(e) => setName(e.currentTarget.value)}
                maxLength={255}
                className={inputClass}
              />
            </Field>
            <Field id="wizard-service-price" label={t("price")}>
              <SuffixInput
                id="wizard-service-price"
                value={price}
                onChange={setPrice}
                suffix={CURRENCY}
                inputMode="decimal"
                error={price && !priceOk ? "number" : undefined}
              />
            </Field>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={add}
                disabled={!canAdd}
                className="h-12 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground disabled:opacity-50"
              >
                {t("addButton")}
              </button>
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="h-12 rounded-lg border border-border px-4 text-sm text-foreground hover:bg-accent"
              >
                {t("cancel")}
              </button>
            </div>
          </div>
        ) : null}
        {draft.newServices.length > 0 ? (
          <ul className="flex flex-col divide-y divide-border border-y border-border">
            {draft.newServices.map((s, i) => (
              <li key={`${s.name}-${i}`} className="flex items-center justify-between gap-3 py-3">
                <span className="flex min-w-0 items-center gap-3 text-sm font-bold">
                  <span dir="ltr">{pad(i + 1)}</span>
                  <span className="truncate">{s.name}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-xs font-bold" dir="ltr">{`${s.price} ${CURRENCY}`}</span>
                  <button
                    type="button"
                    onClick={() =>
                      set({ newServices: draft.newServices.filter((_, j) => j !== i) })
                    }
                    aria-label={t("remove", { name: s.name })}
                    title={t("remove", { name: s.name })}
                    className="flex size-7 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
                  >
                    <TrashIcon className="size-4" />
                  </button>
                </span>
                <ErrorLine id={`new-service-${i}-error`} code={errors[`newServices.${i}.price`]} />
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </StepLayout>
  );
}

/** 15: discounts (backend `long_prices`), each a percent. */
export function DiscountsStep({ draft, set, errors, lookups }: StepProps) {
  const t = useTranslations(`${T}.discounts`);
  function toggle(id: string) {
    const next = { ...draft.discounts };
    if (id in next) delete next[id];
    else next[id] = "";
    set({ discounts: next });
  }
  return (
    <StepLayout title={t("title")} text={t("text")}>
      {lookups.longPrices.length === 0 ? (
        <EmptyChoices text={t("empty")} />
      ) : (
        <ul className="flex flex-col divide-y divide-border border-b border-border">
          {lookups.longPrices.map((p) => {
            const on = p.id in draft.discounts;
            const value = draft.discounts[p.id] ?? "";
            const error = errors[`discount.${p.id}`];
            return (
              <li key={p.id} className="flex items-center justify-between gap-4 py-3">
                <label className="flex min-w-0 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggle(p.id)}
                    className="size-5 shrink-0 rounded accent-primary"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-bold text-foreground">{p.name}</span>
                    {p.description ? (
                      <span className="text-xs text-muted-foreground">{p.description}</span>
                    ) : null}
                  </span>
                </label>
                {on ? (
                  <div className="flex w-28 shrink-0 flex-col gap-1">
                    <SuffixInput
                      id={`wizard-discount-${p.id}`}
                      value={value}
                      onChange={(v) => set({ discounts: { ...draft.discounts, [p.id]: v } })}
                      suffix="%"
                      label={t("percent", { name: p.name })}
                      error={error}
                    />
                    <ErrorLine
                      id={`wizard-discount-${p.id}-error`}
                      code={value ? error : undefined}
                    />
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">{t("off")}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </StepLayout>
  );
}

const ENTRY_ICONS = [BellIcon, ShieldIcon, KeyIcon];

/** 16: how guests get in (backend entry methods). */
export function EntryStep({ draft, set, lookups }: StepProps) {
  const t = useTranslations(`${T}.entry`);
  return (
    <StepLayout title={t("title")} text={t("text")}>
      <fieldset className="flex flex-col gap-3">
        <legend className={cn(labelClass, "mb-3")}>{t("label")}</legend>
        {lookups.entryMethods.length === 0 ? (
          <EmptyChoices text={t("empty")} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {lookups.entryMethods.map((m, i) => (
              <ChoiceCard
                key={m.id}
                type="radio"
                name="entryMethod"
                checked={draft.entryMethodId === m.id}
                onChange={() => set({ entryMethodId: m.id })}
                title={m.name}
                icon={ENTRY_ICONS[i % ENTRY_ICONS.length]}
                layout="stack"
              />
            ))}
          </div>
        )}
      </fieldset>
    </StepLayout>
  );
}

/** 17: hosting type, check-in / check-out times and house rules. */
export function HostStep({ draft, set, errors, lookups }: StepProps) {
  const t = useTranslations(`${T}.host`);
  return (
    <StepLayout title={t("title")} text={t("text")}>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 flex flex-col gap-2">
          <span className="text-lg font-bold text-primary">{t("eyebrow")}</span>
          <span className={labelClass}>{t("question")}</span>
        </legend>
        {lookups.hostings.length === 0 ? (
          <EmptyChoices text={t("empty")} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {lookups.hostings.map((h, i) => (
              <ChoiceCard
                key={h.id}
                type="radio"
                name="hosting"
                checked={draft.hostingId === h.id}
                onChange={() => set({ hostingId: h.id })}
                title={h.name}
                icon={i % 2 === 0 ? UserIcon : BuildingIcon}
              />
            ))}
          </div>
        )}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["checkIn", "checkOut"] as const).map((name) => (
          <Field key={name} id={`wizard-${name}`} label={t(name)} error={errors[name]} required>
            <div className="relative">
              <input
                id={`wizard-${name}`}
                type="time"
                required
                value={draft[name]}
                onChange={(e) => set({ [name]: e.currentTarget.value.slice(0, 5) })}
                className={cn(inputClass, "pe-12")}
              />
              <ClockIcon className="pointer-events-none absolute end-4 top-1/2 size-5 -translate-y-1/2 text-primary" />
            </div>
          </Field>
        ))}
      </div>
      <Field id="wizard-rules" label={t("rules")} error={errors.houseRules}>
        <textarea
          id="wizard-rules"
          value={draft.houseRules}
          onChange={(e) => set({ houseRules: e.currentTarget.value.slice(0, RULES_MAX) })}
          rows={5}
          maxLength={RULES_MAX}
          placeholder={t("rulesPlaceholder")}
          className={textareaClass}
        />
        <CharCount value={draft.houseRules} max={RULES_MAX} />
      </Field>
    </StepLayout>
  );
}

/** 18: the stay card as guests will see it, and what happens next. */
export function PreviewStep({
  draft,
  cover,
  categoryName,
}: {
  draft: WizardDraft;
  cover: string | null;
  categoryName: string | null;
}) {
  const t = useTranslations(`${T}.preview`);
  const price = sentPrice(draft)?.price ?? 0;
  const place = [draft.city, draft.neighborhood]
    .map((s) => s.trim())
    .filter(Boolean)
    .join("، ");
  const next = ["publish", "calendar", "settings"] as const;
  return (
    <StepLayout
      title={t("title")}
      text={t("text")}
      aside={
        <div className="flex flex-col gap-5">
          {next.map((key) => (
            <div key={key} className="flex flex-col gap-2">
              <h2 className="text-lg font-bold text-foreground">{t(`${key}.title`)}</h2>
              <p className="text-sm leading-7 text-muted-foreground">{t(`${key}.text`)}</p>
            </div>
          ))}
        </div>
      }
    >
      {/* The real stay card; inert, since the stay has no public page yet. */}
      <div inert className="w-full max-w-[18.75rem] justify-self-center">
        <ListingCard
          stay={{
            id: "preview",
            title: draft.title.trim() || t("untitled"),
            location: place || categoryName || "-",
            image: cover ?? "/mock/stay-1.webp",
            rating: 0,
            reviewCount: 0,
            currency: CURRENCY,
            pricePerNight: price,
            totalPrice: price,
            furnishing: draft.furnishing,
          }}
        />
      </div>
    </StepLayout>
  );
}
