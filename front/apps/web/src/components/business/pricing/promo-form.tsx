"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { CloseIcon, PencilIcon, PlusIcon } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import {
  checkCoupon,
  checkDeal,
  checkOffer,
  type PromoFieldError,
  type PromoFormState,
  type PromoValues,
} from "@/lib/business/promo-forms";
import type { UnitOption } from "@/lib/business/promo-rows";
import { DISCOUNT_TYPES, type PromoKind } from "@/lib/business/promos";
import { savePromoAction } from "@/lib/business/promos-actions";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive read-only:bg-muted read-only:text-muted-foreground";
const labelClass = "text-sm font-bold text-foreground";

/** The field that gets the focus when the dialog opens. */
export const firstFieldId = (kind: PromoKind) => (kind === "deals" ? "promo-price" : "promo-name");

type Props = {
  kind: PromoKind;
  /** The coupon / offer being edited, or the running deal; none to add. */
  id?: string;
  initial: PromoValues;
  /** The list href to come back to (also the cancel link). */
  back: string;
  /** Offers: the owner's units for the select. */
  units?: UnitOption[];
  /** Deals: the unit the deal is for, and its price. */
  unitId?: string;
  unitName?: string;
  unitPrice?: number | null;
};

const checkerOf = (kind: PromoKind, editing: boolean, unitPrice: number | null) =>
  kind === "coupons"
    ? (v: PromoValues) => checkCoupon(v, editing)
    : kind === "offers"
      ? (v: PromoValues) => checkOffer(v, editing)
      : (v: PromoValues) => checkDeal(v, unitPrice);

function ErrorText({ id, error }: { id: string; error: PromoFieldError | undefined }) {
  const t = useTranslations("web.business.pricing.common.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error="true">
      {"code" in error ? t(error.code) : error.text}
    </p>
  );
}

/** What went wrong with the last save (not shown for field errors alone). */
function Failure({ state, visible }: { state: PromoFormState; visible: boolean }) {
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
 * The add / edit dialog body of a coupon, an offer or a deal price (designs 02-03 / 01): saved
 * with a server action (works without JavaScript); on success the list comes back with a
 * notice. Errors of a field go as soon as its value is valid again.
 */
export function PromoForm({
  kind,
  id,
  initial,
  back,
  units = [],
  unitId,
  unitName,
  unitPrice = null,
}: Props) {
  const t = useTranslations("web.business.pricing");
  const locale = useLocale();
  const editing = Boolean(id);
  const [state, action, pending] = useActionState<PromoFormState, FormData>(savePromoAction, {});
  const seq = state.seq ?? 0;
  const start = state.values ?? initial;
  // Values typed since the last answer, to hide the errors of the fields fixed since.
  const [typed, setTyped] = useState<{ seq: number; values: PromoValues }>({ seq, values: {} });
  const changed = typed.seq === seq ? typed.values : {};
  const live = checkerOf(kind, editing, unitPrice)({ ...start, ...changed });
  const liveErrors = live.ok ? {} : live.fieldErrors;
  const errors = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(
      ([field]) => !(field in changed) || field in liveErrors,
    ),
  );
  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    if (!target.name) return;
    setTyped({ seq, values: { ...changed, [target.name]: target.value } });
  };
  // Field checks show next to the fields; the banner is for everything else.
  const visible =
    Boolean(state.error) &&
    state.error !== "invalid" &&
    !(state.error === "backend" && !state.message);

  const value = (name: string) => start[name] ?? "";
  const described = (name: string) =>
    errors[name]
      ? { "aria-invalid": true as const, "aria-describedby": `promo-${name}-error` }
      : {};

  const field = (name: string, label: string, control: ReactNode, note?: string) => (
    <div className="flex min-w-0 flex-col gap-2">
      <label
        htmlFor={`promo-${name}`}
        className={cn(labelClass, "flex flex-wrap items-baseline gap-1")}
      >
        {label}
        {note ? <span className="text-xs font-normal text-muted-foreground">({note})</span> : null}
      </label>
      {control}
      <ErrorText id={`promo-${name}-error`} error={errors[name]} />
    </div>
  );

  const text = (name: string) => (
    <input
      id={`promo-${name}`}
      name={name}
      type="text"
      maxLength={255}
      autoComplete="off"
      defaultValue={value(name)}
      placeholder={t(`${kind}.placeholders.${name}`)}
      {...described(name)}
      className={inputClass}
    />
  );

  const number = (name: string, decimals: boolean) => (
    <input
      id={`promo-${name}`}
      name={name}
      type="text"
      inputMode={decimals ? "decimal" : "numeric"}
      dir="ltr"
      autoComplete="off"
      defaultValue={value(name)}
      placeholder={t(`${kind}.placeholders.${name}`)}
      {...described(name)}
      className={cn(inputClass, "text-end")}
    />
  );

  const select = (
    name: string,
    options: { value: string; label: string }[],
    placeholder?: string,
  ) => (
    <div className="relative">
      <select
        id={`promo-${name}`}
        name={name}
        defaultValue={value(name)}
        {...described(name)}
        className={cn(inputClass, "appearance-none pe-9")}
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

  // The active period: two days in one field, like the design's range.
  const dates = (
    <fieldset className="flex min-w-0 flex-col gap-2" data-field="period">
      <legend className={cn(labelClass, "mb-2 flex flex-wrap items-baseline gap-1")}>
        {t("common.fields.period")}
        {kind === "offers" ? (
          <span className="text-xs font-normal text-muted-foreground" data-offer-rule="true">
            ({t("offers.periodNote")})
          </span>
        ) : null}
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {(["from", "to"] as const).map((name) => (
          <div key={name} className="flex min-w-0 flex-col gap-1">
            <label htmlFor={`promo-${name}`} className="text-xs text-muted-foreground">
              {t(`common.fields.${name}`)}
            </label>
            <input
              id={`promo-${name}`}
              name={name}
              type="date"
              dir="ltr"
              defaultValue={value(name)}
              {...described(name)}
              className={inputClass}
            />
            <ErrorText id={`promo-${name}-error`} error={errors[name]} />
          </div>
        ))}
      </div>
    </fieldset>
  );

  const types = DISCOUNT_TYPES.map((type) => ({ value: type, label: t(`common.types.${type}`) }));

  return (
    <form
      key={seq}
      action={action}
      noValidate
      onChange={onChange}
      className="flex flex-col"
      data-promo-form={kind}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="back" value={back} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {unitId ? <input type="hidden" name="unitId" value={unitId} /> : null}
      {unitPrice !== null ? (
        <input type="hidden" name="unitPrice" value={String(unitPrice)} />
      ) : null}

      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        <Failure state={state} visible={visible} />
        {kind === "coupons" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {field("name", t("coupons.fields.name"), text("name"))}
            {field(
              "code",
              t("coupons.fields.code"),
              <input
                id="promo-code"
                name="code"
                type="text"
                maxLength={255}
                autoComplete="off"
                dir="ltr"
                readOnly={editing}
                aria-readonly={editing || undefined}
                defaultValue={value("code")}
                placeholder={t("coupons.placeholders.code")}
                {...described("code")}
                className={cn(inputClass, "text-end")}
              />,
            )}
            {field("usage", t("coupons.fields.usage"), number("usage", false))}
            {dates}
            {field("type", t("coupons.fields.type"), select("type", types))}
            {field("value", t("coupons.fields.value"), number("value", true))}
          </div>
        ) : kind === "offers" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {field("name", t("offers.fields.name"), text("name"))}
            {field("usage", t("offers.fields.usage"), number("usage", false))}
            {field(
              "unitId",
              t("offers.fields.unit"),
              select(
                "unitId",
                units.map((unit) => ({ value: unit.id, label: unit.title })),
                t("offers.placeholders.unitId"),
              ),
            )}
            {dates}
            {field("type", t("offers.fields.type"), select("type", types))}
            {field("value", t("offers.fields.value"), number("value", true))}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {unitName ? (
              <p className="text-sm text-muted-foreground" data-deal-unit="true">
                {t("deals.dialog.unit", {
                  name: unitName,
                  price: unitPrice === null ? "-" : `${unitPrice}`,
                })}
              </p>
            ) : null}
            {field(
              "price",
              t("deals.fields.price"),
              <input
                id="promo-price"
                name="price"
                type="text"
                inputMode="decimal"
                dir="ltr"
                autoComplete="off"
                defaultValue={value("price")}
                placeholder={t("deals.placeholders.price")}
                aria-invalid={errors.price ? true : undefined}
                aria-describedby={errors.price ? "promo-price-error" : undefined}
                className={cn(inputClass, "text-end")}
              />,
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={pending}
            aria-busy={pending || undefined}
            data-save-promo="true"
            className="inline-flex h-11 min-w-24 items-center justify-center rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {pending
              ? t("common.dialog.saving")
              : editing
                ? t("common.dialog.save")
                : t("common.dialog.add")}
          </button>
          <Link
            href={back}
            scroll={false}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("common.dialog.cancel")}
          </Link>
        </div>
        <p className="text-xs text-muted-foreground">{t("common.dialog.note")}</p>
      </div>
    </form>
  );
}

/** Header of the add / edit dialog: icon tile, title and subtitle, and ✕. */
export function PromoDialogHeader({
  titleId,
  title,
  subtitle,
  editing,
  closeHref,
}: {
  titleId: string;
  title: string;
  subtitle: string;
  editing: boolean;
  closeHref: string;
}) {
  const t = useTranslations("web.business.pricing.common.dialog");
  const Icon = editing ? PencilIcon : PlusIcon;
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-accent text-primary">
          <Icon className="size-5" />
        </span>
        <div className="flex flex-col gap-0.5">
          <h2 id={titleId} className="text-lg font-bold text-foreground">
            {title}
          </h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      <Link
        href={closeHref}
        scroll={false}
        aria-label={t("close")}
        className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CloseIcon className="size-4" />
      </Link>
    </div>
  );
}
