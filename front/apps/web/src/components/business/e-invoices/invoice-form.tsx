"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState, useTransition, type ReactNode } from "react";
import { ChevronDownIcon, TrashIcon } from "@/components/business/contracts/contract-icons";
import { localPhone } from "@/lib/business/customers";
import {
  checkInvoice,
  eInvoicesHref,
  fixedPriceOf,
  invoiceTotals,
  lineKey,
  MAX_LINES,
  type CustomerChoice,
  type DiscountType,
  type HeadField,
  type InvoiceFieldError,
  type InvoiceFormState,
  type InvoiceValues,
  type LineField,
  type LineValues,
  type ProductChoice,
  type TaxChoice,
} from "@/lib/business/e-invoices";
import {
  checkCouponAction,
  createInvoiceAction,
  customerEmailAction,
  type CouponCheck,
} from "@/lib/business/e-invoices-actions";
import { PlusIcon } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import { inventoryRoutes } from "@/lib/business/routes";
import {
  HashIcon,
  InfoIcon,
  MailIcon,
  OptionsIcon,
  PageIcon,
  PersonIcon,
  PhoneIcon,
} from "./finance-icons";
import { FieldError, FormFailure } from "./pay-dialog";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive read-only:bg-muted/50";
const labelClass = "text-sm font-bold text-foreground";
const card = "rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5";
const sectionTitle = "flex items-center gap-2 text-base font-bold text-foreground";

const amountFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

type Props = {
  customers: CustomerChoice[];
  products: ProductChoice[];
  taxes: TaxChoice[];
  /** `YYYY-MM-DD` in app time: the default of both dates. */
  today: string;
};

/**
 * "اضافة فاتورة" (design business-invoices 1): information, customer, lines ("اضافة منتج" adds
 * one; each folds), extra options (discount, insurance, VAT, coupon), the customer card and the
 * live summary (the backend's own totals rule). Saved with a server action; the invoice starts
 * unpaid and payments are recorded from the list.
 */
export function InvoiceForm(props: Props) {
  const locale = useLocale();
  const [state, action, pending] = useActionState<InvoiceFormState, FormData>(
    createInvoiceAction,
    {},
  );
  const seq = state.seq ?? 0;
  return (
    <form action={action} noValidate data-invoice-form="true" className="flex flex-col gap-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={eInvoicesHref} />
      <Fields key={seq} {...props} state={state} pending={pending} />
    </form>
  );
}

function InvalidNote() {
  const t = useTranslations("web.business.pricing.common.failure");
  return (
    <p role="alert" data-form-error="invalid" className="text-sm font-bold text-destructive">
      {t("invalid")}
    </p>
  );
}

const emptyLine = (): LineValues => ({ quantity: "1" });

function Switch({
  id,
  checked,
  onChange,
  label,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <span className="relative inline-flex">
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer h-7 w-12 cursor-pointer appearance-none rounded-full border-2 border-primary bg-card transition-colors checked:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute start-1 top-1 size-5 rounded-full bg-primary shadow-sm transition-transform peer-checked:translate-x-5 peer-checked:bg-card rtl:peer-checked:-translate-x-5"
      />
    </span>
  );
}

function Fields({
  customers,
  products,
  taxes,
  today,
  state,
  pending,
}: Props & { state: InvoiceFormState; pending: boolean }) {
  const t = useTranslations("web.business.eInvoices.form");
  const tb = useTranslations("web.business");
  const locale = useLocale();
  const start: InvoiceValues = state.values ?? {
    date: today,
    supplyDate: today,
    hasVat: "1",
    lines: [emptyLine()],
  };
  const [head, setHead] = useState<Partial<Record<HeadField, string>>>(() =>
    Object.fromEntries(Object.entries(start).filter(([key]) => key !== "lines")),
  );
  const [lines, setLines] = useState<LineValues[]>(() =>
    start.lines.length ? start.lines : [emptyLine()],
  );
  // Folded lines (by position); every line starts open.
  const [folded, setFolded] = useState<boolean[]>([]);
  const [changed, setChanged] = useState<Set<string>>(() => new Set());
  const [, startEmail] = useTransition();
  // The coupon field's check (by the backend), for the code it was made for.
  const [couponCheck, setCouponCheck] = useState<{ code: string; result: CouponCheck } | null>(
    null,
  );
  const [, startCoupon] = useTransition();

  // A field's error from the last submit stays until that field is changed to a valid value;
  // the notes above the form go once nothing is left to fix (or, for a backend failure, once
  // the owner changes anything).
  const live = checkInvoice({ ...head, lines }, customers, today);
  const liveErrors = live.ok ? {} : live.fieldErrors;
  const errors = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(
      ([field]) => !changed.has(field) || field in liveErrors,
    ),
  ) as Partial<Record<string, InvoiceFieldError>>;
  const failureVisible =
    Boolean(state.error) &&
    state.error !== "invalid" &&
    !(state.error === "backend" && !state.message) &&
    changed.size === 0;
  const invalidVisible = state.error === "invalid" && Object.keys(errors).length > 0;
  const touch = (key: string) => setChanged((prev) => new Set(prev).add(key));

  const setField = (key: HeadField, value: string) => {
    setHead((prev) => ({ ...prev, [key]: value }));
    touch(key);
  };
  const on = (key: HeadField) => head[key] === "1";
  const toggle = (key: HeadField) => (checked: boolean) => setField(key, checked ? "1" : "0");
  const hasVat = head.hasVat !== "0";

  const setLine = (index: number, patch: LineValues) => {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)));
    for (const key of Object.keys(patch)) touch(lineKey(index, key as LineField));
  };

  const customer = customers.find((c) => c.id === head.customer);
  const chooseCustomer = (id: string) => {
    const chosen = customers.find((c) => c.id === id);
    setHead((prev) => ({
      ...prev,
      customer: id,
      phone: chosen ? localPhone(chosen.phone) : "",
      taxNumber: chosen?.taxNumber ?? "",
      email: "",
    }));
    for (const key of ["customer", "phone", "taxNumber", "email"]) touch(key);
    if (chosen?.accountId) {
      const accountId = chosen.accountId;
      startEmail(async () => {
        const email = await customerEmailAction(locale, accountId);
        setHead((prev) => (prev.customer === id ? { ...prev, email: email ?? "" } : prev));
      });
    }
  };

  const productOf = (line: LineValues) => products.find((p) => p.id === line.product);
  const chooseProduct = (index: number, id: string) => {
    const product = products.find((p) => p.id === id);
    const line = lines[index] ?? {};
    const fixed = fixedPriceOf(product);
    setLine(index, {
      product: id,
      ...(product && !line.name?.trim() ? { name: product.name } : {}),
      ...(fixed !== null ? { price: String(fixed) } : {}),
      ...(product?.taxId && taxes.some((tax) => tax.id === product.taxId) && !line.tax
        ? { tax: product.taxId }
        : {}),
    });
  };

  const priced = lines.map((line) => {
    const fixed = fixedPriceOf(productOf(line));
    const price = fixed ?? Number(line.price);
    const quantity = Number(line.quantity);
    const tax = taxes.find((x) => x.id === line.tax);
    return {
      price: Number.isFinite(price) ? price : 0,
      quantity: Number.isFinite(quantity) ? quantity : 0,
      taxPercent: hasVat ? (tax?.percent ?? 0) : 0,
    };
  });
  const discountType =
    on("hasDiscount") && (head.discountType === "fixed" || head.discountType === "percent")
      ? (head.discountType as DiscountType)
      : null;
  const discount = Number(head.discount);
  const couponCode = (head.coupon ?? "").trim();
  const checkedCoupon =
    on("hasCoupon") && couponCheck?.code === couponCode ? couponCheck.result : null;
  const coupon = checkedCoupon?.state === "ok" ? checkedCoupon.coupon : null;
  const checkCoupon = () => {
    const code = (head.coupon ?? "").trim();
    if (!code || couponCheck?.code === code) return;
    startCoupon(async () => {
      const result = await checkCouponAction(locale, code);
      setCouponCheck({ code, result });
    });
  };
  const totals = invoiceTotals(
    priced,
    discountType && Number.isFinite(discount) ? discount : 0,
    discountType,
    coupon,
  );
  const sar = (value: number) => `${amountFormat.format(value)} ${tb("currency")}`;

  const described = (key: string) =>
    errors[key] ? { "aria-invalid": true as const, "aria-describedby": `${key}-error` } : {};
  const field = (key: string, label: string, control: ReactNode, required = false) => (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={key} className={labelClass}>
        {label}
        {/* The design marks no field; screen readers still hear which ones are required. */}
        {required ? <span className="sr-only"> {t("required")}</span> : null}
      </label>
      {control}
      <FieldError id={`${key}-error`} error={errors[key]} />
    </div>
  );
  const select = (
    key: string,
    name: string,
    value: string,
    onChange: (value: string) => void,
    placeholder: string,
    options: { id: string; label: string }[],
  ) => (
    <div className="relative">
      <select
        id={key}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(inputClass, "appearance-none pe-9", !value && "text-muted-foreground")}
        {...described(key)}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id} className="text-foreground">
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
  const headInput = (key: HeadField, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      id={key}
      name={key}
      type="text"
      value={head[key] ?? ""}
      onChange={(event) => setField(key, event.target.value)}
      placeholder={t(`placeholders.${key}`)}
      className={inputClass}
      {...described(key)}
      {...extra}
    />
  );
  const option = (
    key: "hasDiscount" | "hasInsurance" | "hasVat" | "hasCoupon",
    body: ReactNode,
  ) => (
    <div className="flex flex-col gap-4 rounded-xl bg-muted/50 p-4" data-option={key}>
      <div className="flex items-center justify-between gap-3">
        <span id={`${key}-label`} className="text-sm font-bold text-foreground">
          {t(`options.${key}`)}
        </span>
        <Switch
          id={key}
          checked={key === "hasVat" ? hasVat : on(key)}
          onChange={toggle(key)}
          label={t(`options.${key}`)}
        />
        <input type="hidden" name={key} value={(key === "hasVat" ? hasVat : on(key)) ? "1" : "0"} />
      </div>
      {(key === "hasVat" ? hasVat : on(key)) ? body : null}
    </div>
  );

  return (
    <>
      <FormFailure
        error={state.error}
        message={state.message}
        seq={state.seq}
        visible={failureVisible}
      />
      {invalidVisible ? <InvalidNote /> : null}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className={card} aria-labelledby="invoice-info">
            <h2 id="invoice-info" className={cn(sectionTitle, "mb-4")}>
              <InfoIcon className="size-5 text-primary" />
              {t("sections.info")}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {field(
                "type",
                t("fields.type"),
                select(
                  "type",
                  "type",
                  head.type ?? "",
                  (value) => setField("type", value),
                  t("placeholders.type"),
                  [
                    { id: "simplified", label: t("types.simplified") },
                    { id: "tax", label: t("types.tax") },
                  ],
                ),
                true,
              )}
              {field(
                "supplyDate",
                t("fields.supplyDate"),
                headInput("supplyDate", { type: "date" }),
                true,
              )}
              {field(
                "date",
                t("fields.date"),
                headInput("date", { type: "date", min: today }),
                true,
              )}
            </div>
          </section>

          <section className={card} aria-labelledby="invoice-customer">
            <h2 id="invoice-customer" className={cn(sectionTitle, "mb-4")}>
              <PersonIcon className="size-5 text-primary" />
              {t("sections.customer")}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {field(
                "customer",
                t("fields.customer"),
                select(
                  "customer",
                  "customer",
                  head.customer ?? "",
                  chooseCustomer,
                  t("placeholders.customer"),
                  customers.map((c) => ({ id: c.id, label: c.name })),
                ),
                true,
              )}
              {field(
                "phone",
                t("fields.phone"),
                <div
                  dir="ltr"
                  className="flex min-w-0 items-stretch overflow-hidden rounded-lg border border-border bg-card focus-within:ring-2 focus-within:ring-ring has-aria-invalid:border-destructive"
                >
                  <span className="flex shrink-0 items-center gap-1 border-e border-border bg-muted/50 px-3 text-sm font-bold text-foreground">
                    <span aria-hidden="true">🇸🇦</span>
                    +966
                  </span>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    value={head.phone ?? ""}
                    onChange={(event) => setField("phone", event.target.value)}
                    placeholder="5X XXX XXXX"
                    maxLength={24}
                    className="h-11 w-full min-w-0 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
                    {...described("phone")}
                  />
                </div>,
                head.type === "tax",
              )}
              {field(
                "taxNumber",
                t("fields.taxNumber"),
                headInput("taxNumber", { inputMode: "numeric", dir: "ltr", maxLength: 15 }),
                head.type === "tax",
              )}
            </div>
            {customers.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground" data-no-customers>
                {t("noCustomers")}
              </p>
            ) : null}
            <input type="hidden" name="email" value={head.email ?? ""} />
          </section>

          <section className={card} aria-labelledby="invoice-lines">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="invoice-lines" className={sectionTitle}>
                <PageIcon className="size-5 text-primary" />
                {t("lines")}
              </h2>
              <button
                type="button"
                data-add-line="true"
                disabled={lines.length >= MAX_LINES}
                onClick={() => {
                  setLines((prev) => [...prev, emptyLine()]);
                  setFolded((prev) => lines.map((_, i) => prev[i] ?? false));
                }}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-bold text-foreground hover:bg-accent disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <PlusIcon className="size-4" />
                {t("addLine")}
              </button>
            </div>
            <ol className="flex flex-col gap-4">
              {lines.map((line, index) => {
                const open = !folded[index];
                const product = productOf(line);
                const fixed = fixedPriceOf(product);
                const key = (f: LineField) => lineKey(index, f);
                const lineInput = (
                  f: LineField,
                  extra: React.InputHTMLAttributes<HTMLInputElement> = {},
                ) => (
                  <input
                    id={key(f)}
                    name={key(f)}
                    type="text"
                    value={line[f] ?? ""}
                    onChange={(event) => setLine(index, { [f]: event.target.value })}
                    placeholder={t(`placeholders.line.${f}`)}
                    maxLength={255}
                    className={inputClass}
                    {...described(key(f))}
                    {...extra}
                  />
                );
                const hasError = Object.keys(errors).some((k) => k.startsWith(`line.${index}.`));
                return (
                  <li
                    key={index}
                    data-line={index}
                    className={cn("rounded-xl bg-muted/50", hasError && "ring-1 ring-destructive")}
                  >
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <h3 className="text-sm font-bold text-foreground">
                        {t("line", { number: index + 1 })}
                        {!open && line.name ? (
                          <span className="ms-2 font-normal text-muted-foreground">
                            {line.name}
                          </span>
                        ) : null}
                      </h3>
                      <div className="flex items-center gap-1">
                        {lines.length > 1 ? (
                          <button
                            type="button"
                            data-remove-line={index}
                            aria-label={t("removeLine", { number: index + 1 })}
                            onClick={() => {
                              setLines((prev) => prev.filter((_, i) => i !== index));
                              setFolded((prev) => prev.filter((_, i) => i !== index));
                            }}
                            className="flex size-9 items-center justify-center rounded-md text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <TrashIcon className="size-5" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          data-fold-line={index}
                          aria-expanded={open}
                          aria-label={t(open ? "foldLine" : "unfoldLine", { number: index + 1 })}
                          onClick={() =>
                            setFolded((prev) => {
                              const next = lines.map((_, i) => prev[i] ?? false);
                              next[index] = open;
                              return next;
                            })
                          }
                          className="flex size-9 items-center justify-center rounded-md text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <ChevronDownIcon className={cn("size-5", !open && "rotate-90")} />
                        </button>
                      </div>
                    </div>
                    {/* Folded lines stay in the form (hidden), so their values are sent. */}
                    <div className={cn("grid gap-4 px-4 pb-4 sm:grid-cols-3", !open && "hidden")}>
                      {field(key("name"), t("fields.line.name"), lineInput("name"), true)}
                      {field(
                        key("product"),
                        t("fields.line.product"),
                        select(
                          key("product"),
                          key("product"),
                          line.product ?? "",
                          (value) => chooseProduct(index, value),
                          t("placeholders.line.product"),
                          products.map((p) => ({ id: p.id, label: p.name })),
                        ),
                      )}
                      {field(
                        key("quantity"),
                        t("fields.line.quantity"),
                        lineInput("quantity", { inputMode: "decimal", dir: "ltr" }),
                        true,
                      )}
                      {field(key("unit"), t("fields.line.unit"), lineInput("unit"), true)}
                      {field(
                        key("price"),
                        t("fields.line.price"),
                        <div className="relative">
                          {lineInput("price", {
                            inputMode: "decimal",
                            readOnly: fixed !== null,
                            className: cn(inputClass, "pe-12"),
                          })}
                          <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-bold text-foreground">
                            {tb("currency")}
                          </span>
                        </div>,
                        true,
                      )}
                      {hasVat
                        ? field(
                            key("tax"),
                            t("fields.line.tax"),
                            select(
                              key("tax"),
                              key("tax"),
                              line.tax ?? "",
                              (value) => setLine(index, { tax: value }),
                              t("placeholders.line.tax"),
                              taxes.map((x) => ({ id: x.id, label: `${x.name} (${x.percent}%)` })),
                            ),
                            true,
                          )
                        : null}
                      {field(
                        key("category"),
                        t("fields.line.category"),
                        lineInput("category"),
                        true,
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            {products.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground" data-no-products>
                {t("noProducts")}{" "}
                <Link
                  href={`${inventoryRoutes.items}?add=1`}
                  data-add-product="true"
                  className="font-bold text-primary underline-offset-2 hover:underline"
                >
                  {t("addProduct")}
                </Link>
              </p>
            ) : null}
          </section>

          <section className={card} aria-labelledby="invoice-options">
            <h2 id="invoice-options" className={cn(sectionTitle, "mb-4")}>
              <OptionsIcon className="size-5 text-primary" />
              {t("sections.options")}
            </h2>
            <div className="flex flex-col gap-4">
              {option(
                "hasDiscount",
                <div className="grid gap-4 sm:grid-cols-2">
                  {field(
                    "discountType",
                    t("fields.discountType"),
                    select(
                      "discountType",
                      "discountType",
                      head.discountType ?? "",
                      (value) => setField("discountType", value),
                      t("placeholders.discountType"),
                      [
                        { id: "fixed", label: t("discountTypes.fixed") },
                        { id: "percent", label: t("discountTypes.percent") },
                      ],
                    ),
                    true,
                  )}
                  {field(
                    "discount",
                    t("fields.discount"),
                    headInput("discount", { inputMode: "decimal", dir: "ltr" }),
                    true,
                  )}
                </div>,
              )}
              {option(
                "hasInsurance",
                field(
                  "insurance",
                  t("fields.insurance"),
                  headInput("insurance", { inputMode: "decimal", dir: "ltr" }),
                  true,
                ),
              )}
              {option("hasVat", null)}
              {option(
                "hasCoupon",
                <div className="flex flex-col gap-2">
                  {field(
                    "coupon",
                    t("fields.coupon"),
                    headInput("coupon", { maxLength: 100, onBlur: checkCoupon }),
                    true,
                  )}
                  {checkedCoupon && !errors.coupon ? (
                    checkedCoupon.state === "ok" ? (
                      <p className="text-xs font-medium text-success" data-coupon="ok">
                        {t("couponApplied", {
                          value:
                            checkedCoupon.coupon.type === "percent"
                              ? `${checkedCoupon.coupon.value}%`
                              : sar(checkedCoupon.coupon.value),
                        })}
                      </p>
                    ) : (
                      <p
                        className="text-xs font-medium text-destructive"
                        data-coupon={checkedCoupon.state}
                      >
                        {t(checkedCoupon.state === "invalid" ? "couponInvalid" : "couponError")}
                      </p>
                    )
                  ) : null}
                </div>,
              )}
            </div>
          </section>

          <div>
            <button
              type="submit"
              disabled={pending}
              data-create-invoice="true"
              className="inline-flex h-14 items-center justify-center gap-2 rounded-xl bg-success px-8 text-base font-bold text-success-foreground hover:bg-success/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PlusIcon className="size-5" />
              {pending ? t("creating") : t("create")}
            </button>
          </div>
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-24">
          <section className={card} aria-labelledby="invoice-client-card" data-client-card>
            <h2
              id="invoice-client-card"
              className="mb-2 rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-bold text-primary-foreground"
            >
              {t("clientCard")}
            </h2>
            <dl>
              {(
                [
                  ["name", PersonIcon, customer?.name ?? "-", false],
                  [
                    "phone",
                    PhoneIcon,
                    head.phone ? `+966${head.phone.replace(/^0/, "")}` : "-",
                    true,
                  ],
                  ["email", MailIcon, head.email || "-", true],
                  ["taxNumber", HashIcon, head.taxNumber || "-", true],
                ] as const
              ).map(([key, Icon, value, ltr]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-3 border-b border-border py-3 last:border-b-0"
                >
                  <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Icon className="size-4 text-primary" />
                    {t(`card.${key}`)}
                  </dt>
                  <dd
                    dir={ltr ? "ltr" : undefined}
                    className="min-w-0 truncate text-sm font-bold text-foreground"
                    data-card={key}
                  >
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <section className={card} aria-labelledby="invoice-summary" data-summary>
            <h2
              id="invoice-summary"
              className="mb-2 rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-bold text-primary-foreground"
            >
              {t("summary.title")}
            </h2>
            <dl>
              {(
                [
                  ["discount", totals.discount],
                  ["taxable", totals.taxable],
                  ["vat", totals.vat],
                  ["total", totals.total],
                ] as const
              ).map(([key, value]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-3 border-b border-dashed border-border py-3 last:border-b-0"
                >
                  <dt className="text-sm text-muted-foreground">{t(`summary.${key}`)}</dt>
                  <dd
                    dir="ltr"
                    data-sum={key}
                    className={cn(
                      "shrink-0 text-sm font-bold whitespace-nowrap text-foreground",
                      key === "total" && "text-base font-extrabold",
                    )}
                  >
                    {sar(value)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>
      </div>
    </>
  );
}
