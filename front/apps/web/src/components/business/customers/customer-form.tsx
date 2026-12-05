"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { CloseIcon, CalendarIcon, PencilIcon, PlusIcon } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import {
  checkCustomer,
  customerHref,
  CUSTOMER_REQUIRED,
  type CustomerField,
  type CustomerFieldError,
  type CustomerFormState,
  type CustomerValues,
  type PhoneCheck,
} from "@/lib/business/customers";
import { checkCustomerPhoneAction, saveCustomerAction } from "@/lib/business/customers-actions";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const labelClass = "text-sm font-bold text-foreground";

export const CUSTOMER_FIRST_FIELD = "customer-username";

/** Title row of the dialog: the icon tile, title and subtitle, and the ✕ link. */
export function CustomerDialogHeader({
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
  return (
    <header className="flex items-start gap-3 border-b border-border px-5 py-4 sm:px-6">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-accent text-primary">
        {editing ? <PencilIcon className="size-5" /> : <PlusIcon className="size-5" />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 id={titleId} className="text-lg font-bold text-foreground">
          {title}
        </h2>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </div>
      <Link
        href={closeHref}
        scroll={false}
        aria-label={t("close")}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CloseIcon className="size-4" />
      </Link>
    </header>
  );
}

function ErrorText({ id, error }: { id: string; error: CustomerFieldError | undefined }) {
  const t = useTranslations("web.business.customers.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error="true">
      {"code" in error ? t(error.code) : error.text}
    </p>
  );
}

function Failure({ state, visible }: { state: CustomerFormState; visible: boolean }) {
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

/** The phone check's answer under the phone field. */
function CheckNote({ check }: { check: PhoneCheck | null }) {
  const t = useTranslations("web.business.customers.form.check");
  if (!check) return null;
  const tone =
    check.state === "account"
      ? "text-success"
      : check.state === "new"
        ? "text-muted-foreground"
        : "text-destructive";
  return (
    <p role="status" data-phone-check={check.state} className={cn("text-xs font-medium", tone)}>
      {t(check.state)}{" "}
      {check.state === "listed" && check.accountId ? (
        <Link href={customerHref(check.accountId)} className="underline">
          {t("open")}
        </Link>
      ) : null}
    </p>
  );
}

type Props = {
  /** Tenant account id of the customer being edited; none to add. */
  id?: string;
  initial: CustomerValues;
  /** The list href to come back to (also the cancel link). */
  back: string;
};

/**
 * The add / edit dialog body (designs 00 and 01), saved with a server action (works without
 * JavaScript). Adding has the "تحقق" button: it says whether the phone is already a customer,
 * a WithU account (its details fill the empty fields) or new. "Has a tax number?" shows the
 * company name and tax number (CSS only, so it also works without JavaScript).
 */
export function CustomerForm({ id, initial, back }: Props) {
  const t = useTranslations("web.business.customers.form");
  const tc = useTranslations("web.business.pricing.common.dialog");
  const locale = useLocale();
  const editing = Boolean(id);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<CustomerFormState, FormData>(
    saveCustomerAction,
    {},
  );
  const seq = state.seq ?? 0;
  // Values filled by the phone check; `fill` remounts the fields with them.
  const [filled, setFilled] = useState<{ seq: number; fill: number; values: CustomerValues }>({
    seq,
    fill: 0,
    values: {},
  });
  const [check, setCheck] = useState<PhoneCheck | null>(null);
  const [checking, startCheck] = useTransition();
  const fillValues = filled.seq === seq ? filled.values : {};
  const start: CustomerValues = { ...(state.values ?? initial), ...fillValues };
  const [typed, setTyped] = useState<{ seq: number; values: CustomerValues }>({
    seq,
    values: {},
  });
  const changed = typed.seq === seq ? typed.values : {};
  const live = checkCustomer({ ...start, ...changed }, editing);
  const liveErrors = live.ok ? {} : live.fieldErrors;
  const errors = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(
      ([field]) => !(field in changed) || field in liveErrors,
    ),
  ) as Partial<Record<CustomerField, CustomerFieldError>>;
  const visible =
    Boolean(state.error) &&
    state.error !== "invalid" &&
    !(state.error === "backend" && !state.message);

  const current = (): CustomerValues => {
    const form = formRef.current;
    if (!form) return start;
    const data = new FormData(form);
    const values: CustomerValues = {};
    for (const [key, value] of data.entries()) {
      if (typeof value === "string") values[key as CustomerField] = value;
    }
    values.hasTax = data.has("hasTax") ? "1" : "0";
    return values;
  };

  const onCheck = () => {
    const values = current();
    startCheck(async () => {
      const result = await checkCustomerPhoneAction(locale, values.phone ?? "");
      setCheck(result);
      if (result.state !== "account") return;
      // Only the empty fields take the account's details.
      const next: CustomerValues = { ...values };
      for (const [key, value] of Object.entries(result.values)) {
        const field = key as CustomerField;
        if (!values[field]?.trim() || (field === "hasTax" && values.hasTax === "0")) {
          next[field] = value;
        }
      }
      // The filled values count as typed: errors of the fields they fixed go.
      setTyped({ seq, values: next });
      setFilled({ seq, fill: filled.fill + 1, values: next });
    });
  };

  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    if (!target.name) return;
    const value = target.type === "checkbox" ? (target.checked ? "1" : "0") : target.value;
    setTyped({ seq, values: { ...changed, [target.name]: value } });
    if (target.name === "phone") setCheck(null);
  };

  const value = (name: CustomerField) => start[name] ?? "";
  const described = (name: CustomerField) =>
    errors[name]
      ? { "aria-invalid": true as const, "aria-describedby": `customer-${name}-error` }
      : {};
  const required = (name: CustomerField) => CUSTOMER_REQUIRED.includes(name);

  const field = (name: CustomerField, control: ReactNode, wide = false) => (
    <div className={cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2")}>
      <label htmlFor={`customer-${name}`} className={labelClass}>
        {t(`fields.${name}`)}
        {required(name) ? (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        ) : null}
      </label>
      {control}
      <ErrorText id={`customer-${name}-error`} error={errors[name]} />
    </div>
  );

  const text = (name: CustomerField, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      id={`customer-${name}`}
      name={name}
      type="text"
      defaultValue={value(name)}
      placeholder={t(`placeholders.${name}`)}
      maxLength={255}
      required={!editing && required(name)}
      className={inputClass}
      {...described(name)}
      {...extra}
    />
  );

  return (
    <form
      ref={formRef}
      key={`${seq}-${filled.fill}`}
      action={action}
      onChange={onChange}
      noValidate
      className="group/customer flex flex-col gap-5 px-5 py-5 sm:px-6"
      data-customer-form={editing ? "edit" : "add"}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      {id ? <input type="hidden" name="id" value={id} /> : null}

      <Failure state={state} visible={visible} />

      <div className="grid gap-4 sm:grid-cols-2">
        {field("username", text("username", { autoComplete: "name" }))}
        {field(
          "phone",
          <div className="flex flex-col gap-2">
            <div className="flex items-stretch gap-2">
              <div
                dir="ltr"
                className="flex min-w-0 flex-1 items-stretch overflow-hidden rounded-lg border border-border bg-card focus-within:ring-2 focus-within:ring-ring has-aria-invalid:border-destructive"
              >
                <span className="flex shrink-0 items-center gap-1 border-e border-border bg-muted/50 px-3 text-sm font-bold text-foreground">
                  <span aria-hidden="true">🇸🇦</span>
                  +966
                </span>
                <input
                  id="customer-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  defaultValue={value("phone")}
                  placeholder="5X XXX XXXX"
                  maxLength={24}
                  required={!editing}
                  className="h-11 w-full min-w-0 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
                  {...described("phone")}
                />
              </div>
              {editing ? null : (
                <button
                  type="button"
                  onClick={onCheck}
                  disabled={checking}
                  data-phone-check-button="true"
                  className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {checking ? t("check.checking") : t("check.button")}
                </button>
              )}
            </div>
            <CheckNote check={check} />
          </div>,
        )}
        {field("identity", text("identity", { inputMode: "numeric" }))}
        {field(
          "identityType",
          <div className="relative">
            <select
              id="customer-identityType"
              name="identityType"
              defaultValue={value("identityType") || "identity"}
              className={cn(inputClass, "appearance-none pe-9")}
              {...described("identityType")}
            >
              <option value="identity">{t("identityTypes.identity")}</option>
              <option value="residence">{t("identityTypes.residence")}</option>
            </select>
            <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>,
        )}
        {field("nationality", text("nationality"))}
        {field(
          "birthDate",
          <div className="relative">
            <input
              id="customer-birthDate"
              name="birthDate"
              type="date"
              defaultValue={value("birthDate")}
              max={new Date().toISOString().slice(0, 10)}
              className={cn(inputClass, "pe-10")}
              {...described("birthDate")}
            />
            <CalendarIcon className="pointer-events-none absolute end-3 top-1/2 size-5 -translate-y-1/2 text-primary" />
          </div>,
        )}
        {field("country", text("country", { autoComplete: "country-name" }))}
        {field("address", text("address", { autoComplete: "street-address" }))}
        {field("city", text("city", { autoComplete: "address-level2" }), true)}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
        <label htmlFor="customer-hasTax" className={labelClass}>
          {t("fields.hasTax")}
        </label>
        <span className="relative inline-flex">
          <input
            id="customer-hasTax"
            name="hasTax"
            type="checkbox"
            value="1"
            defaultChecked={value("hasTax") === "1"}
            role="switch"
            className="peer h-6 w-11 cursor-pointer appearance-none rounded-full border border-border bg-border-strong transition-colors checked:border-primary checked:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute start-0.5 top-0.5 size-5 rounded-full bg-card shadow-sm transition-transform peer-checked:translate-x-5 rtl:peer-checked:-translate-x-5"
          />
        </span>
      </div>
      <div className="hidden gap-4 group-has-[#customer-hasTax:checked]/customer:grid sm:grid-cols-2">
        {field("company", text("company", { autoComplete: "organization" }))}
        {field("taxNumber", text("taxNumber", { inputMode: "numeric" }))}
      </div>

      <div className="flex flex-col items-center gap-1" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static logo; next/image would add style="" */}
        <img
          src="/business/national-address.webp"
          alt=""
          width={280}
          height={250}
          className="h-16 w-auto"
        />
      </div>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="sr-only">{t("nationalAddress")}</legend>
        {field("neighborhood", text("neighborhood"))}
        {field("street", text("street"))}
        {field("buildingNum", text("buildingNum", { inputMode: "numeric" }))}
        {field("postalCode", text("postalCode", { inputMode: "numeric" }))}
        {field("subNumber", text("subNumber", { inputMode: "numeric" }), true)}
      </fieldset>

      <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">{tc("note")}</p>
        <div className="flex gap-2">
          <Link
            href={back}
            scroll={false}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-card px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {tc("cancel")}
          </Link>
          <button
            type="submit"
            disabled={pending}
            data-save-customer="true"
            className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {pending ? tc("saving") : tc("save")}
          </button>
        </div>
      </div>
    </form>
  );
}
