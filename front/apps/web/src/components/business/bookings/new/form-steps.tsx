"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { RichTextEditor } from "@/components/business/contracts/rich-text-editor";
import { BuildingIcon, CalendarIcon, ChevronEndIcon } from "@/components/business/icons";
import {
  bankLabel,
  dayRanges,
  deskMethods,
  guestLimit,
  needsBank,
  paidOf,
  periodCount,
  propertiesOf,
  servicesOf,
  unitsOfProperty,
  type BookedDay,
  type BookingDraft,
  type BookingFormData,
  type DraftErrors,
  type PaymentDraft,
  type RentKind,
} from "@/lib/business/booking-form";
import { formatDay, money } from "@/lib/business/format";
import { CardIcon, InfoIcon, MoneyIcon, SlidersIcon, TrashIcon, UserIcon } from "../booking-icons";
import { usePaymentLabel } from "../booking-expanded";
import type { QuoteState } from "./booking-form";
import { CustomerPicker } from "./customer-picker";
import {
  Counter,
  ErrorText,
  Field,
  FormSection,
  inputClass,
  labelClass,
  Select,
  SuffixInput,
  ToggleCard,
} from "./form-ui";

type StepProps = {
  draft: BookingDraft;
  data: BookingFormData;
  update: (patch: Partial<BookingDraft>) => void;
  errors: DraftErrors;
};

const invalid = (errors: DraftErrors, key: string) => Boolean(errors[key]);

/** A day or a range of days: `20/12/2026` or `20/12/2026 - 22/12/2026` (Latin digits, LTR). */
const rangeText = ([from, to]: [string, string]) =>
  from === to ? formatDay(from) : `${formatDay(from)} - ${formatDay(to)}`;

/**
 * Under the period: the booked or blocked days of the picked units, and the problem of the chosen
 * period (taken days, or the backend's refusal of the quote) that stops "متابعة".
 */
function BookedDays({ booked, problem }: { booked: BookedDay[]; problem: PeriodProblem }) {
  const t = useTranslations("web.business.bookings.form");
  const whole = booked.filter((b) => b.hours.length === 0).map((b) => b.day);
  const partial = booked.filter((b) => b.hours.length > 0);
  const items = [
    ...dayRanges(whole).map((range) => ({ key: range[0], text: rangeText(range) })),
    ...partial.map((b) => ({
      key: b.day,
      text: t("someHours", { day: formatDay(b.day), hours: b.hours.join(" , ") }),
    })),
  ].sort((a, b) => a.key.localeCompare(b.key));
  return (
    <>
      {items.length ? (
        <div className="flex flex-col gap-2" data-booked-days={items.length}>
          <p className="text-xs font-bold text-muted-foreground">{t("bookedDays")}</p>
          <ul className="flex flex-wrap gap-2">
            {items.map((item) => (
              <li
                key={item.key}
                dir="ltr"
                className="rounded-md bg-muted px-2 py-1 text-xs font-medium text-foreground"
              >
                {item.text}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {problem ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm font-medium text-destructive"
          data-period-problem={"clashes" in problem ? "taken" : "quote"}
        >
          {"clashes" in problem
            ? t("errors.taken", { days: dayRanges(problem.clashes).map(rangeText).join("، ") })
            : problem.message}
        </p>
      ) : null}
    </>
  );
}

/** Why the chosen period cannot go on: days that are taken, or the quote's refusal. */
export type PeriodProblem = { clashes: string[] } | { message: string } | null;

/** Step 1 (design 05): booking type and source, property and units, period, customer. */
export function StepBooking({
  draft,
  data,
  update,
  errors,
  booked,
  problem,
}: StepProps & { booked: BookedDay[]; problem: PeriodProblem }) {
  const t = useTranslations("web.business.bookings.form");
  const tb = useTranslations("web.business.bookings");
  const properties = propertiesOf(data.units);
  const units = unitsOfProperty(data.units, draft.propertyId);
  const count = periodCount(draft);
  const limit = guestLimit(data.units, draft.unitIds);
  const pickedUnits = data.units.filter((u) => draft.unitIds.includes(u.id));
  const over = limit > 0 && draft.escorts + draft.escortsChild > limit;
  const dateType = draft.rentType === "day" ? "date" : "datetime-local";

  const toggleUnit = (id: string, on: boolean) => {
    const unitIds = on ? [...draft.unitIds, id] : draft.unitIds.filter((u) => u !== id);
    // Services belong to units: drop the ones of a unit that is not picked any more.
    const kept = new Set(servicesOf(data.units, unitIds).map((s) => s.service.id));
    update({ unitIds, services: draft.services.filter((s) => kept.has(s)) });
  };

  return (
    <>
      <FormSection
        id="booking-info"
        title={t("sections.booking")}
        icon={<InfoIcon className="size-5" />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="booking-rent-type" label={t("rentType")}>
            <Select
              id="booking-rent-type"
              value={draft.rentType}
              onChange={(v) => {
                const rentType: RentKind = v === "hour" ? "hour" : "day";
                // Dates have another format and other units fit: start the period again.
                if (rentType !== draft.rentType)
                  update({ rentType, unitIds: [], services: [], from: "", to: "" });
              }}
            >
              <option value="day">{tb("rentTypes.day")}</option>
              <option value="hour">{tb("rentTypes.hour")}</option>
            </Select>
          </Field>
          <Field id="booking-source" label={t("source")}>
            <Select id="booking-source" value="reception" onChange={() => undefined}>
              <option value="reception">{t("sources.reception")}</option>
            </Select>
          </Field>
        </div>
      </FormSection>

      <FormSection
        id="booking-property"
        title={t("sections.property")}
        icon={<BuildingIcon className="size-5" />}
      >
        <Field id="booking-property-id" label={t("property")} error={errors.propertyId}>
          <Select
            id="booking-property-id"
            value={draft.propertyId}
            invalid={invalid(errors, "propertyId")}
            onChange={(propertyId) => update({ propertyId, unitIds: [], services: [] })}
          >
            <option value="">{t("pickProperty")}</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        {properties.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-state="no-units">
            {t("noUnits")}
          </p>
        ) : null}
        {draft.propertyId ? (
          <fieldset className="flex flex-col gap-3" aria-describedby="booking-units-hint">
            <legend className="flex w-full items-center justify-between">
              <span className={labelClass}>{t("units")}</span>
              <span className="text-xs text-muted-foreground">
                {t("picked", { count: draft.unitIds.length })}
              </span>
            </legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {units.map((unit) => {
                const other = unit.rentType !== null && unit.rentType !== draft.rentType;
                const checked = draft.unitIds.includes(unit.id);
                return (
                  <label
                    key={unit.id}
                    data-unit={unit.id}
                    className={cn(
                      "relative flex cursor-pointer flex-col gap-2 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-2 has-focus-visible:ring-ring",
                      other && "cursor-not-allowed opacity-50 hover:border-border",
                    )}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <BuildingIcon className="size-5 text-primary" />
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={other}
                        onChange={(e) => toggleUnit(unit.id, e.currentTarget.checked)}
                        className="size-4 accent-primary"
                      />
                    </span>
                    <span className="text-sm font-bold text-foreground">{unit.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {unit.rentType ? tb(`rentTypes.${unit.rentType}`) : "-"}
                    </span>
                  </label>
                );
              })}
            </div>
            <p id="booking-units-hint" className="text-xs text-muted-foreground">
              {t("unitsHint")}
            </p>
            {errors.unitIds ? (
              <p className="text-xs font-medium text-destructive" data-field-error={errors.unitIds}>
                {t(`errors.units_${errors.unitIds}`)}
              </p>
            ) : null}
          </fieldset>
        ) : null}
      </FormSection>

      <FormSection
        id="booking-period"
        title={t("sections.period")}
        icon={<CalendarIcon className="size-5" />}
      >
        <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto_1fr_8rem]">
          <Field id="booking-from" label={t("from")} error={errors.from}>
            <input
              id="booking-from"
              type={dateType}
              value={draft.from}
              onChange={(e) => update({ from: e.currentTarget.value })}
              dir="ltr"
              {...(invalid(errors, "from") ? { "aria-invalid": true as const } : {})}
              className={inputClass}
            />
          </Field>
          <span
            aria-hidden="true"
            className="hidden h-11 items-center text-muted-foreground sm:flex"
            data-period-arrow="true"
          >
            <ChevronEndIcon className="size-4 rtl:rotate-180" />
          </span>
          <Field id="booking-to" label={t("to")} error={errors.to}>
            <input
              id="booking-to"
              type={dateType}
              value={draft.to}
              min={draft.from || undefined}
              onChange={(e) => update({ to: e.currentTarget.value })}
              dir="ltr"
              {...(invalid(errors, "to") ? { "aria-invalid": true as const } : {})}
              className={inputClass}
            />
          </Field>
          <Field id="booking-count" label={t(draft.rentType === "day" ? "days" : "hours")}>
            <input
              id="booking-count"
              value={count}
              readOnly
              dir="ltr"
              className={cn(inputClass, "bg-muted text-center")}
            />
          </Field>
        </div>
        {draft.unitIds.length ? <BookedDays booked={booked} problem={problem} /> : null}
      </FormSection>

      <FormSection
        id="booking-customer-section"
        title={t("sections.customer")}
        icon={<UserIcon className="size-5" />}
      >
        <div className="flex flex-col gap-2">
          <CustomerPicker
            value={draft.customer}
            onChange={(customer) => update({ customer })}
            invalid={invalid(errors, "customer")}
          />
          {errors.customer ? (
            <p
              id="booking-customer-error"
              className="text-xs font-medium text-destructive"
              data-field-error="required"
            >
              {t("errors.customer")}
            </p>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Counter
            id="booking-escorts"
            label={t("escorts")}
            value={draft.escorts}
            onChange={(escorts) => update({ escorts })}
          />
          <Counter
            id="booking-escorts-child"
            label={t("escortsChild")}
            value={draft.escortsChild}
            onChange={(escortsChild) => update({ escortsChild })}
          />
        </div>
        {limit > 0 ? (
          <p
            className={cn("text-xs", over ? "font-medium text-warning" : "text-muted-foreground")}
            data-guest-limit={limit}
          >
            {t("guestLimit", {
              count: limit,
              unitCount: pickedUnits.length,
              units: pickedUnits.map((u) => u.title).join("، "),
            })}
          </p>
        ) : null}
      </FormSection>
    </>
  );
}

/** Step 2 (design 06): contract, prices, services, discount, insurance, VAT, coupon. */
export function StepPricing({
  draft,
  data,
  update,
  errors,
  quote,
  appliedCoupon,
  onApplyCoupon,
}: StepProps & { quote: QuoteState; appliedCoupon: string; onApplyCoupon: () => void }) {
  const t = useTranslations("web.business.bookings.form");
  const tb = useTranslations("web.business.bookings");
  const currency = useTranslations("web.business")("currencyShort");
  const picked = data.units.filter((u) => draft.unitIds.includes(u.id));
  const services = servicesOf(data.units, draft.unitIds);
  const required = picked.flatMap((unit) => {
    const own = unit.services.filter((s) => s.required);
    return own.length ? [{ unit, services: own }] : [];
  });
  const optional = services.filter((s) => !s.service.required);
  // A new template puts its text in the editor (a new editor, which reads its text once).
  const [editorKey, setEditorKey] = useState(0);

  return (
    <>
      <FormSection
        id="booking-contract"
        title={t("sections.contract")}
        icon={<InfoIcon className="size-5" />}
      >
        <Field id="booking-contract-id" label={t("contractTemplate")}>
          <Select
            id="booking-contract-id"
            value={draft.contractId}
            onChange={(contractId) => {
              const template = data.contracts.find((c) => c.id === contractId);
              update({ contractId, contract: template ? template.content : draft.contract });
              if (template) setEditorKey((k) => k + 1);
            }}
          >
            <option value="">{data.contracts.length ? t("pickContract") : t("noContracts")}</option>
            {data.contracts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex min-w-0 flex-col gap-2" data-booking-contract="true">
          <p id="booking-contract-label" className={labelClass}>
            {t("contractText")}
          </p>
          <RichTextEditor
            key={editorKey}
            name="contract"
            initialHtml={draft.contract}
            labelId="booking-contract-label"
            placeholder={t("contractPlaceholder")}
            invalid={invalid(errors, "contract")}
            describedBy={errors.contract ? "booking-contract-error" : undefined}
            onChange={(contract) => update({ contract })}
          />
          <ErrorText id="booking-contract-error" code={errors.contract} />
        </div>
      </FormSection>

      <FormSection
        id="booking-prices"
        title={t("sections.prices")}
        icon={<MoneyIcon className="size-5" />}
      >
        <ul className="flex flex-col gap-3">
          {picked.map((unit) => (
            <li
              key={unit.id}
              className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-foreground"
              data-unit-price={unit.id}
            >
              {t("unitPrice", { unit: unit.title })} <strong>{money(unit.price, currency)}</strong>{" "}
              / {unit.rentType ? tb(`rentTypes.${unit.rentType}`) : "-"}
            </li>
          ))}
        </ul>
        {required.map(({ unit, services: own }) => (
          <div
            key={unit.id}
            className="flex flex-col gap-2 border-t border-border pt-4"
            data-required-services={unit.id}
          >
            <p className="text-sm text-foreground">{t("requiredServices", { unit: unit.title })}</p>
            <ul className="flex flex-col gap-2">
              {own.map((service, i) => (
                <li
                  key={service.id}
                  className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm"
                  data-required-service={service.id}
                >
                  <span>
                    <span dir="ltr">#{i + 1}</span> {service.name}
                  </span>
                  <strong dir="ltr">{money(service.price, currency)}</strong>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </FormSection>

      <FormSection
        id="booking-extra"
        title={t("sections.extra")}
        icon={<SlidersIcon className="size-5" />}
      >
        <div className="flex flex-col gap-2">
          <p className={labelClass}>{t("services")}</p>
          {optional.length ? (
            <ul className="flex flex-col gap-2">
              {optional.map(({ unit, service }, i) => (
                <li key={`${unit.id}-${service.id}`}>
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 text-sm has-checked:border-primary">
                    <span className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={draft.services.includes(service.id)}
                        data-service={service.id}
                        onChange={(e) =>
                          update({
                            services: e.currentTarget.checked
                              ? [...new Set([...draft.services, service.id])]
                              : draft.services.filter((s) => s !== service.id),
                          })
                        }
                      />
                      <span className="rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground">
                        {unit.title}
                      </span>
                      <span>
                        <span dir="ltr">#{i + 1}</span> {service.name}
                      </span>
                    </span>
                    <strong dir="ltr">{money(service.price, currency)}</strong>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("noServices")}</p>
          )}
        </div>

        <ToggleCard
          id="booking-discount"
          label={t("discountQ")}
          checked={draft.discountOn}
          onChange={(discountOn) => update({ discountOn })}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="booking-discount-type" label={t("discountType")}>
              <Select
                id="booking-discount-type"
                value={draft.discountType}
                onChange={(v) => update({ discountType: v === "fixed" ? "fixed" : "percent" })}
              >
                <option value="percent">{t("discountTypes.percent")}</option>
                <option value="fixed">{t("discountTypes.fixed")}</option>
              </Select>
            </Field>
            <Field
              id="booking-discount-value"
              label={t("discountValue")}
              error={errors.discountValue}
            >
              <SuffixInput
                id="booking-discount-value"
                value={draft.discountValue}
                onChange={(discountValue) => update({ discountValue })}
                suffix={draft.discountType === "percent" ? "%" : currency}
                invalid={invalid(errors, "discountValue")}
              />
            </Field>
          </div>
        </ToggleCard>

        <ToggleCard
          id="booking-insurance"
          label={t("insuranceQ")}
          checked={draft.insuranceOn}
          onChange={(insuranceOn) => update({ insuranceOn })}
        >
          <Field id="booking-insurance-value" label={t("insurance")} error={errors.insurance}>
            <SuffixInput
              id="booking-insurance-value"
              value={draft.insurance}
              onChange={(insurance) => update({ insurance })}
              suffix={currency}
              invalid={invalid(errors, "insurance")}
            />
          </Field>
        </ToggleCard>

        <ToggleCard
          id="booking-tax"
          label={t("taxQ")}
          checked={draft.tax}
          onChange={(tax) => update({ tax })}
        />

        <ToggleCard
          id="booking-coupon"
          label={t("couponQ")}
          checked={draft.couponOn}
          onChange={(couponOn) => update({ couponOn })}
        >
          <Field id="booking-coupon-code" label={t("coupon")} error={errors.coupon}>
            <div className="flex gap-3">
              <input
                id="booking-coupon-code"
                value={draft.coupon}
                onChange={(e) => update({ coupon: e.currentTarget.value })}
                placeholder={t("couponPlaceholder")}
                dir="ltr"
                maxLength={64}
                className={inputClass}
              />
              <button
                type="button"
                onClick={onApplyCoupon}
                disabled={!draft.coupon.trim()}
                data-apply-coupon="true"
                className="h-11 shrink-0 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {t("apply")}
              </button>
            </div>
          </Field>
          {appliedCoupon && quote.state === "error" ? (
            <p
              role="alert"
              className="text-xs font-medium text-destructive"
              data-coupon-error="true"
            >
              {quote.message}
            </p>
          ) : null}
          {appliedCoupon && quote.state === "ok" ? (
            <p className="text-xs font-medium text-success" data-coupon-ok="true">
              {t("couponApplied", { code: appliedCoupon })}
            </p>
          ) : null}
        </ToggleCard>
      </FormSection>
    </>
  );
}

/**
 * Step 3 (design 07): the payments taken at the desk: the designed methods (cash, bank transfer,
 * card), several at once, each with its amount (and the bank of a transfer or card), then what is
 * paid and what remains of the quote's final price.
 */
export function StepPayment({
  draft,
  data,
  update,
  errors,
  final,
}: StepProps & { final: number | null }) {
  const t = useTranslations("web.business.bookings.form");
  const currency = useTranslations("web.business")("currencyShort");
  const methodLabel = usePaymentLabel();
  const methods = deskMethods(data.methods ?? []);
  const nameOf = (id: string) => methods.find((m) => m.id === id)?.name ?? "";
  const paid = paidOf(draft);
  const remaining = final === null ? null : Math.round((final - paid) * 100) / 100;
  const setLine = (i: number, patch: Partial<PaymentDraft>) =>
    update({ payments: draft.payments.map((line, j) => (j === i ? { ...line, ...patch } : line)) });

  if (data.methods === null) {
    return (
      <FormSection
        id="booking-payment"
        title={t("sections.payment")}
        icon={<CardIcon className="size-5" />}
      >
        <p
          role="alert"
          className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-foreground"
          data-state="no-methods"
        >
          {data.methodsProblem ?? t("noMethods")}
        </p>
      </FormSection>
    );
  }

  return (
    <FormSection
      id="booking-payment"
      title={t("sections.payment")}
      icon={<CardIcon className="size-5" />}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className={labelClass}>{t("pickMethod")}</legend>
        <div className="mt-3 flex flex-wrap gap-3">
          {methods.map((method) => {
            const on = draft.payments.some((line) => line.methodId === method.id);
            return (
              <label
                key={method.id}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-2.5 text-sm font-medium has-checked:border-primary has-checked:bg-primary/5"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={on}
                  data-method={method.name}
                  onChange={(e) =>
                    update({
                      payments: e.currentTarget.checked
                        ? [...draft.payments, { methodId: method.id, amount: "", bankId: "" }]
                        : draft.payments.filter((line) => line.methodId !== method.id),
                    })
                  }
                />
                {methodLabel(method.name)}
              </label>
            );
          })}
        </div>
      </fieldset>

      <ul className="flex flex-col divide-y divide-border border-b border-border">
        {draft.payments.map((line, i) => {
          const name = nameOf(line.methodId);
          const bank = needsBank(name);
          return (
            <li
              key={line.methodId}
              className="grid items-end gap-3 py-4 sm:grid-cols-[1fr_1fr_auto]"
              data-payment-line={name}
            >
              {bank ? (
                <Field id={`payment-${i}-bank`} label={t("bank")}>
                  <Select
                    id={`payment-${i}-bank`}
                    value={line.bankId}
                    onChange={(bankId) => setLine(i, { bankId })}
                  >
                    <option value="">{t("pickBank")}</option>
                    {data.banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {bankLabel(b, data.banks)}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : (
                <Field id={`payment-${i}-method`} label={t("method")}>
                  <input
                    id={`payment-${i}-method`}
                    value={methodLabel(name)}
                    readOnly
                    className={cn(inputClass, "bg-muted")}
                  />
                </Field>
              )}
              <Field
                id={`payment-${i}-amount`}
                label={t("amount")}
                error={errors[`payments.${i}.amount`]}
              >
                <SuffixInput
                  id={`payment-${i}-amount`}
                  value={line.amount}
                  onChange={(amount) => setLine(i, { amount })}
                  suffix={currency}
                  placeholder="0.00"
                  invalid={invalid(errors, `payments.${i}.amount`)}
                />
              </Field>
              <button
                type="button"
                onClick={() => update({ payments: draft.payments.filter((_, j) => j !== i) })}
                aria-label={t("removePayment", { method: methodLabel(name) })}
                className="flex size-11 items-center justify-center rounded-lg border border-border text-destructive hover:bg-destructive/10"
              >
                <TrashIcon className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>
      <p
        className="flex flex-wrap items-center justify-between gap-3 text-sm font-bold"
        data-payment-totals="true"
      >
        <span className="text-primary" data-payment-paid={paid}>
          {t("summary.paid")} <span dir="ltr">{money(paid, currency)}</span>
        </span>
        <span className="text-destructive" data-payment-remaining={remaining ?? ""}>
          {t("summary.remaining")} <span dir="ltr">{money(remaining, currency)}</span>
        </span>
      </p>
      {final !== null && paid > final ? (
        <p role="alert" className="text-sm font-medium text-destructive" data-field-error="total">
          {t("errors.total")}
        </p>
      ) : null}
    </FormSection>
  );
}
