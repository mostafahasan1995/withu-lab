"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { PlusIcon, SearchIcon } from "@/components/business/icons";
import type { CustomerOption } from "@/lib/business/booking-form";
import {
  addCustomerAction,
  searchCustomersAction,
  type NewCustomer,
} from "@/lib/business/bookings-actions";
import { XIcon } from "../booking-icons";
import { Field, inputClass, Select } from "./form-ui";

/**
 * Finds a customer of the owner by name or phone (`CustomerList/search?type=1&q=`), or adds a
 * new one ("إضافة عميل", `CustomerList/add`) and picks it (design 05).
 */
export function CustomerPicker({
  value,
  onChange,
  invalid,
}: {
  value: CustomerOption | null;
  onChange: (customer: CustomerOption | null) => void;
  invalid?: boolean;
}) {
  const t = useTranslations("web.business.bookings.form.customer");
  const locale = useLocale();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<CustomerOption[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const listId = useId();

  useEffect(() => {
    if (value) return;
    const text = q.trim();
    if (!text) return;
    let live = true;
    const timer = setTimeout(async () => {
      const result = await searchCustomersAction(locale, text);
      if (!live) return;
      setFailed(!result.ok);
      setFound(result.ok ? result.customers : []);
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, value, locale]);

  if (value) {
    return (
      <div
        className="flex items-center justify-between gap-3 rounded-lg border border-primary bg-accent px-4 py-3"
        data-customer={value.id}
      >
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-bold text-foreground">{value.name}</span>
          {value.phone ? (
            <span className="text-xs text-muted-foreground" dir="ltr">
              {value.phone}
            </span>
          ) : null}
        </span>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={t("change")}
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-card"
        >
          <XIcon className="size-4" />
        </button>
      </div>
    );
  }

  const shown = q.trim() ? found : null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <SearchIcon className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" />
          <input
            id="booking-customer"
            type="search"
            value={q}
            onChange={(e) => setQ(e.currentTarget.value)}
            placeholder={t("search")}
            aria-label={t("search")}
            aria-controls={listId}
            autoComplete="off"
            {...(invalid
              ? { "aria-invalid": true as const, "aria-describedby": "booking-customer-error" }
              : {})}
            className={`${inputClass} ps-9`}
          />
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          data-add-customer="true"
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </button>
      </div>
      {shown ? (
        <ul
          id={listId}
          className="flex max-h-56 flex-col overflow-y-auto rounded-lg border border-border bg-popover"
        >
          {shown.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted-foreground">
              {failed ? t("failed") : t("none")}
            </li>
          ) : (
            shown.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onChange(c)}
                  data-customer-option={c.id}
                  className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-start text-sm hover:bg-accent"
                >
                  <span className="font-medium text-foreground">{c.name}</span>
                  {c.phone ? (
                    <span className="text-xs text-muted-foreground" dir="ltr">
                      {c.phone}
                    </span>
                  ) : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
      {adding ? (
        <NewCustomerDialog
          onClose={() => setAdding(false)}
          onAdded={(customer) => {
            setAdding(false);
            onChange(customer);
          }}
        />
      ) : null}
    </div>
  );
}

const emptyCustomer: NewCustomer = {
  username: "",
  phone: "",
  identityType: "identity",
  identity: "",
  nationality: "",
  city: "",
  country: "",
  type: "individual",
};

/** The fields `CustomerList/add` needs. */
function NewCustomerDialog({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (customer: CustomerOption) => void;
}) {
  const t = useTranslations("web.business.bookings.form.customer");
  const errors = useTranslations("web.business.bookings.errors");
  const locale = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<NewCustomer>(emptyCustomer);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const set = <K extends keyof NewCustomer>(key: K, value: NewCustomer[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  const required: (keyof NewCustomer)[] = [
    "username",
    "phone",
    "identity",
    "nationality",
    "city",
    "country",
  ];
  const missing = required.some((key) => !String(values[key]).trim());

  const save = () =>
    start(async () => {
      if (missing) {
        setProblem(t("fillAll"));
        return;
      }
      const result = await addCustomerAction(locale, values);
      if (result.ok) {
        dialog.current?.close();
        onAdded(result.customer);
      } else setProblem(result.message ?? errors(result.error));
    });

  const text = (key: keyof NewCustomer, type: "text" | "tel" = "text") => (
    <Field id={`new-customer-${key}`} label={t(`fields.${key}`)}>
      <input
        id={`new-customer-${key}`}
        type={type}
        value={String(values[key])}
        onChange={(e) => set(key, e.currentTarget.value as never)}
        dir={type === "tel" ? "ltr" : undefined}
        className={inputClass}
        maxLength={key === "phone" ? 20 : 255}
      />
    </Field>
  );

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="new-customer-title"
      data-dialog="new-customer"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl backdrop:bg-scrim/40"
    >
      <h2 id="new-customer-title" className="mb-4 text-lg font-bold text-foreground">
        {t("addTitle")}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {text("username")}
        {text("phone", "tel")}
        <Field id="new-customer-identityType" label={t("fields.identityType")}>
          <Select
            id="new-customer-identityType"
            value={values.identityType}
            onChange={(v) => set("identityType", v === "residence" ? "residence" : "identity")}
          >
            <option value="identity">{t("identityTypes.identity")}</option>
            <option value="residence">{t("identityTypes.residence")}</option>
          </Select>
        </Field>
        {text("identity")}
        {text("nationality")}
        <Field id="new-customer-type" label={t("fields.type")}>
          <Select
            id="new-customer-type"
            value={values.type}
            onChange={(v) => set("type", v === "company" ? "company" : "individual")}
          >
            <option value="individual">{t("types.individual")}</option>
            <option value="company">{t("types.company")}</option>
          </Select>
        </Field>
        {text("city")}
        {text("country")}
      </div>
      {problem ? (
        <p role="alert" className="mt-4 text-sm font-medium text-destructive">
          {problem}
        </p>
      ) : null}
      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="h-11 rounded-lg border border-border px-5 text-sm font-bold text-foreground hover:bg-accent"
        >
          {t("cancel")}
        </button>
        <button
          type="button"
          onClick={save}
          disabled={pending}
          aria-busy={pending}
          data-save-customer="true"
          className="h-11 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
        </button>
      </div>
    </dialog>
  );
}
