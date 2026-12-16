import { normalizeCustomerPhone } from "./customers";
import { isRow, num, str } from "./map";
import { isUuid, toDay, type SearchParams } from "./query";

/**
 * The owner's sales e-invoices ("الفواتير الالكترونية", design business-invoices). Pure: used by
 * the pages, the dialogs and the server actions. Backend (withunew-back, `business/ERP/*`, every
 * route scoped to the signed-in owner):
 * - GET  electronicInvoices?page=&per_page=&search=       the list (search: part of the customer
 *        name, phone or tax number; `#<number>`: that invoice), each row with its lines (`products`)
 * - GET  electronicInvoices/:id                            one invoice (null data if not yours)
 * - POST electronicInvoices                                create (booked in the journal; a ZATCA
 *        document is made and sent only when the owner is onboarded with ZATCA)
 * - GET  electronicInvoices/payment-details/:id            remaining balance + receiving accounts
 * - PUT  electronicInvoices/pay/:id                        record a payment
 * - GET  CustomerList/FiltersAndSearch, ERP/Inventory/product, taxes   the form's choices
 * Every list choice is a URL search param (`?q=&hide=&page=`, the payment dialog: `?pay=<id>`).
 */

export const eInvoicesHref = "/business/e-invoices";
export const newEInvoiceHref = `${eInvoicesHref}/new`;
export const eInvoiceHref = (id: string) => `${eInvoicesHref}/${encodeURIComponent(id)}`;

export const INVOICE_COLUMNS = [
  "customer",
  "type",
  "date",
  "total",
  "balance",
  "partial",
  "status",
] as const;
export type InvoiceColumn = (typeof INVOICE_COLUMNS)[number];

export type InvoiceFilters = { q: string | null; hide: InvoiceColumn[]; page: number };
export const noInvoiceFilters: InvoiceFilters = { q: null, hide: [], page: 1 };

export const INVOICE_NOTICES = ["created", "paid", "pay_failed", "not_found"] as const;
export type InvoiceNotice = (typeof INVOICE_NOTICES)[number];

export const INVOICES_PER_PAGE = 10;
export const INVOICE_SEARCH_MAX = 100;
const MAX_PAGE = 100_000;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export function parseInvoiceFilters(params: SearchParams): InvoiceFilters {
  const q = first(params.q).trim().slice(0, INVOICE_SEARCH_MAX);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    q: q || null,
    hide: INVOICE_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseInvoiceNotice = (params: SearchParams): InvoiceNotice | null => {
  const value = first(params.notice);
  return (INVOICE_NOTICES as readonly string[]).includes(value) ? (value as InvoiceNotice) : null;
};

/** `?pay=<invoice id>`: the "record a payment" dialog. */
export function parsePayDialog(params: SearchParams): string | null {
  const id = first(params.pay).trim();
  return isUuid(id) ? id : null;
}

export function invoiceListHref(
  f: InvoiceFilters,
  extra: { notice?: InvoiceNotice; pay?: string } = {},
): string {
  const query = new URLSearchParams();
  if (f.q) query.set("q", f.q);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  if (extra.pay) query.set("pay", extra.pay);
  const text = query.toString();
  return text ? `${eInvoicesHref}?${text}` : eInvoicesHref;
}

export function filtersOfInvoiceHref(href: unknown): InvoiceFilters {
  if (typeof href !== "string" || (href !== eInvoicesHref && !href.startsWith(`${eInvoicesHref}?`)))
    return noInvoiceFilters;
  const query = new URLSearchParams(href.slice(eInvoicesHref.length + 1));
  return parseInvoiceFilters(Object.fromEntries(query.entries()));
}

export function toggledInvoiceColumns(
  hide: InvoiceColumn[],
  column: InvoiceColumn,
): InvoiceColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return INVOICE_COLUMNS.filter((c) => next.includes(c));
}

export function invoiceQuery(f: InvoiceFilters, perPage = INVOICES_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  const q = f.q?.trim();
  if (q) query.set("search", q);
  return query.toString();
}

/* ---------- Records ---------- */

export const INVOICE_STATUSES = [
  "paid",
  "unpaid",
  "partiallyPaid",
  "deferredPayment",
  "cancelled",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export type InvoiceType = "simplified" | "tax";

export type InvoiceLine = {
  id: string;
  name: string | null;
  category: string | null;
  quantity: number | null;
  unit: string | null;
  price: number | null;
  total: number | null;
  taxPercent: number | null;
  taxAmount: number | null;
  totalWithVat: number | null;
};

export type InvoiceRecord = {
  id: string;
  number: string | null;
  type: InvoiceType | null;
  /** Invoice date, `YYYY-MM-DD`. */
  date: string | null;
  supplyDate: string | null;
  status: InvoiceStatus | null;
  customer: string | null;
  phone: string | null;
  email: string | null;
  taxNumber: string | null;
  partial: number | null;
  balance: number | null;
  discount: number | null;
  discountType: "fixed" | "percent" | null;
  totalDiscount: number | null;
  taxable: number | null;
  vat: number | null;
  total: number | null;
  insurance: number | null;
  coupon: string | null;
  lines: InvoiceLine[];
};

const statusOf = (v: unknown): InvoiceStatus | null =>
  (INVOICE_STATUSES as readonly unknown[]).includes(v) ? (v as InvoiceStatus) : null;

function toLine(raw: unknown): InvoiceLine | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    name: str(raw.item_name),
    category: str(raw.category_name),
    quantity: num(raw.quantity),
    unit: str(raw.unit),
    price: num(raw.price),
    total: num(raw.total_price),
    taxPercent: num(raw.tax_percent),
    taxAmount: num(raw.tax_amount),
    totalWithVat: num(raw.final_with_VAT),
  };
}

export function toInvoiceRecord(raw: unknown): InvoiceRecord | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const n = num(raw.unique_id);
  const type =
    raw.invoice_type === "tax" || raw.invoice_type === "simplified" ? raw.invoice_type : null;
  const discountType =
    raw.discount_type === "fixed" || raw.discount_type === "percent" ? raw.discount_type : null;
  return {
    id,
    number: str(raw.unique_id) ?? (n === null ? null : String(n)),
    type,
    date: toDay(str(raw.date)?.slice(0, 10) ?? ""),
    supplyDate: toDay(str(raw.supply_date)?.slice(0, 10) ?? ""),
    status: statusOf(raw.status),
    customer: str(raw.client_name),
    phone: str(raw.client_phone),
    email: str(raw.client_email),
    taxNumber: str(raw.client_tax_number),
    partial: num(raw.partial_payment),
    balance: num(raw.remaining_balance),
    discount: num(raw.discount),
    discountType,
    totalDiscount: num(raw.total_discount),
    taxable: num(raw.total_taxable),
    vat: num(raw.total_VAT),
    total: num(raw.total_including_VAT),
    insurance: num(raw.insurance_amount),
    coupon: str(raw.coupon_code),
    lines: Array.isArray(raw.products)
      ? raw.products.map(toLine).filter((line): line is InvoiceLine => line !== null)
      : [],
  };
}

/** A payment can be recorded while something is left to pay. */
export const canPay = (row: InvoiceRecord) =>
  row.status !== "paid" && row.status !== "cancelled" && (row.balance ?? 0) > 0;

export type InvoicesPage = { rows: InvoiceRecord[]; total: number; page: number; lastPage: number };
export type InvoicesResult = ({ state: "ok" } & InvoicesPage) | { state: "error" };

export function invoicesPageOf(body: unknown): InvoicesPage | null {
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const rows = body.data.map(toInvoiceRecord).filter((r): r is InvoiceRecord => r !== null);
  const int = (v: unknown, fallback: number) => {
    const n = num(v);
    return n !== null && n > 0 ? Math.trunc(n) : fallback;
  };
  return {
    rows,
    total: num(body.total) ?? rows.length,
    page: int(body.current_page, 1),
    lastPage: int(body.last_page, 1),
  };
}

/* ---------- The form's choices ---------- */

export type CustomerChoice = {
  /** `business_tenants` id: the invoice's `to`. */
  id: string;
  /** Tenant account id (for the email in the client card). */
  accountId: string | null;
  name: string;
  phone: string | null;
  taxNumber: string | null;
};

export function customerChoicesOf(body: unknown): CustomerChoice[] {
  const rows =
    isRow(body) && Array.isArray(body.data) ? body.data : Array.isArray(body) ? body : [];
  return rows.flatMap((raw) => {
    if (!isRow(raw)) return [];
    const id = str(raw.id);
    const name = str(raw.username) ?? str(raw.company_name) ?? str(raw.phone);
    if (!id || !name) return [];
    return [
      {
        id,
        accountId: str(raw.user_ordinary_id),
        name,
        phone: str(raw.phone),
        taxNumber: str(raw.tax_number),
      },
    ];
  });
}

export type ProductChoice = {
  id: string;
  name: string;
  /** The backend prices the line at this when the product is for sale (and not 0). */
  sellingPrice: number | null;
  forSale: boolean;
  taxId: string | null;
  stock: number | null;
};

export function productChoicesOf(body: unknown): ProductChoice[] {
  const rows =
    isRow(body) && Array.isArray(body.data) ? body.data : Array.isArray(body) ? body : [];
  return rows.flatMap((raw) => {
    if (!isRow(raw)) return [];
    const id = str(raw.id);
    const name = str(raw.name);
    if (!id || !name) return [];
    return [
      {
        id,
        name,
        sellingPrice: num(raw.selling_price),
        forSale: raw.for_sale === true || raw.for_sale === 1,
        taxId: str(raw.tax_id),
        stock: num(raw.count),
      },
    ];
  });
}

/** The price the backend uses for a line: the product's selling price when it is for sale. */
export const fixedPriceOf = (product: ProductChoice | undefined): number | null =>
  product?.forSale && product.sellingPrice ? product.sellingPrice : null;

export type TaxChoice = { id: string; name: string; percent: number };

export function taxChoicesOf(data: unknown): TaxChoice[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((raw) => {
    if (!isRow(raw)) return [];
    const id = str(raw.id);
    const name = str(raw.name);
    if (!id || !name) return [];
    return [{ id, name, percent: num(raw.value) ?? 0 }];
  });
}

/* ---------- Totals (the summary card; the backend's `calculateInvoiceTotals`) ---------- */

export type DiscountType = "fixed" | "percent";
export type PricedLine = { price: number; quantity: number; taxPercent: number };
export type InvoiceTotals = { discount: number; taxable: number; vat: number; total: number };

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * - percent (or no) discount: taken off each line before VAT;
 * - fixed discount: taken off the total after VAT (the taxable total and VAT stay undiscounted).
 */
export function invoiceTotals(
  lines: readonly PricedLine[],
  discount: number,
  type: DiscountType | null,
  coupon: InvoiceCoupon | null = null,
): InvoiceTotals {
  let taxable = 0;
  let vat = 0;
  let total = 0;
  let gross = 0;
  let afterCoupon = 0;
  const count = Math.max(lines.length, 1);
  for (const line of lines) {
    const raw = line.price * line.quantity;
    const base = couponedBase(raw, coupon, count);
    const rate = line.taxPercent / 100;
    gross += raw;
    afterCoupon += base;
    if (type === "fixed") {
      taxable += base;
      vat += base * rate;
      total += base + base * rate;
    } else {
      const net = type === "percent" ? base - (base * discount) / 100 : base;
      taxable += net;
      vat += net * rate;
      total += net + net * rate;
    }
  }
  const own =
    type === "fixed" && discount > 0
      ? discount
      : type === "percent" && discount > 0
        ? (afterCoupon * discount) / 100
        : 0;
  if (type === "fixed" && lines.length) total -= discount;
  return {
    discount: round2(gross - afterCoupon + own),
    taxable: round2(taxable),
    vat: round2(vat),
    total: round2(total),
  };
}

/** The owner's coupon checked by the backend (`electronicInvoices/coupon/:code`). */
export type InvoiceCoupon = { code: string; type: DiscountType; value: number };

/**
 * A line's taxable amount after the coupon, as the backend (and the booking price engine) does
 * it: a percent coupon comes off each line, a fixed one is split equally; never below 0.
 */
function couponedBase(base: number, coupon: InvoiceCoupon | null, count: number): number {
  if (!coupon || coupon.value <= 0) return base;
  const after =
    coupon.type === "percent" ? base - (base * coupon.value) / 100 : base - coupon.value / count;
  return Math.max(after, 0);
}

/** `electronicInvoices/coupon/:code` data -> the coupon, or null. */
export function couponOf(data: unknown): InvoiceCoupon | null {
  if (!isRow(data)) return null;
  const code = str(data.code);
  const value = num(data.value_coupon);
  const type =
    data.type_coupon === "fixed" || data.type_coupon === "percent" ? data.type_coupon : null;
  return code && type && value !== null ? { code, type, value } : null;
}

/* ---------- The add form (design 1) ---------- */

export const LINE_FIELDS = [
  "name",
  "product",
  "quantity",
  "unit",
  "price",
  "tax",
  "category",
] as const;
export type LineField = (typeof LINE_FIELDS)[number];
export type LineValues = Partial<Record<LineField, string>>;

export const HEAD_FIELDS = [
  "type",
  "supplyDate",
  "date",
  "customer",
  "phone",
  "taxNumber",
  "email",
  "hasDiscount",
  "discountType",
  "discount",
  "hasInsurance",
  "insurance",
  "hasVat",
  "hasCoupon",
  "coupon",
] as const;
export type HeadField = (typeof HEAD_FIELDS)[number];
export type InvoiceValues = Partial<Record<HeadField, string>> & { lines: LineValues[] };

/** Form field of a line: `line.0.price`. */
export const lineKey = (index: number, field: LineField) => `line.${index}.${field}`;
export type InvoiceFormField = HeadField | `line.${number}.${LineField}`;

export const INVOICE_FIELD_CODES = [
  "required",
  "too_long",
  "number",
  "positive",
  "percent",
  "date",
  "phone",
  "tax_number",
  "over",
  "past_date",
  "coupon",
] as const;
export type InvoiceFieldCode = (typeof INVOICE_FIELD_CODES)[number];
export type InvoiceFieldError = { code: InvoiceFieldCode } | { text: string };

export type InvoiceFormState = {
  error?: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
  message?: string;
  fieldErrors?: Partial<Record<string, InvoiceFieldError>>;
  values?: InvoiceValues;
  seq?: number;
};

export const MAX_LINES = 50;
const TEXT_MAX = 255;
const COUPON_MAX = 100;
/** The backend's rule: 15 digits, first and last 3. */
const TAX_NUMBER = /^3\d{13}3$/;
const DECIMAL = /^\d+(\.\d{1,2})?$/;

/** A trimmed text field of a values object (`lines` and other non-text keys read as ""). */
const at = (v: object, key: string) => {
  const value = (v as Record<string, unknown>)[key];
  return typeof value === "string" ? value.trim() : "";
};
const on = (v: object, key: string) => at(v, key) === "1";

/** Backend field -> form field, for the backend's validation errors. */
export function invoiceBackendFields(lines: number): Record<string, string> {
  const map: Record<string, string> = {
    invoice_type: "type",
    date: "date",
    supply_date: "supplyDate",
    to: "customer",
    client_name: "customer",
    client_phone: "phone",
    client_tax_number: "taxNumber",
    client_email: "email",
    discount: "discount",
    discount_type: "discountType",
    insurance: "insurance",
    coupon_code: "coupon",
  };
  const backend: Record<LineField, string> = {
    name: "item_name",
    product: "product_id",
    quantity: "quantity",
    unit: "unit",
    price: "price",
    tax: "tax_id",
    category: "category_name",
  };
  for (let i = 0; i < lines; i += 1) {
    for (const field of LINE_FIELDS) map[`items.${i}.${backend[field]}`] = lineKey(i, field);
  }
  return map;
}

export type CheckedInvoice =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; fieldErrors: Partial<Record<string, { code: InvoiceFieldCode }>> };

/**
 * The backend's checks and the body sent (`POST electronicInvoices`, no payment lines: the
 * invoice starts unpaid and payments are recorded from the list). A tax invoice needs the
 * customer's phone and tax number; without VAT the lines need no tax (0%).
 */
export function checkInvoice(
  values: InvoiceValues,
  customers: readonly CustomerChoice[],
  /** `YYYY-MM-DD` in app time: the invoice date may not be before it. */
  today: string,
): CheckedInvoice {
  const errors: Partial<Record<string, { code: InvoiceFieldCode }>> = {};
  const type = at(values, "type");
  if (type !== "simplified" && type !== "tax") errors.type = { code: "required" };
  for (const key of ["date", "supplyDate"] as const) {
    const day = at(values, key);
    if (!day) errors[key] = { code: "required" };
    else if (!toDay(day)) errors[key] = { code: "date" };
  }
  const invoiceDate = at(values, "date");
  if (!errors.date && invoiceDate < today) errors.date = { code: "past_date" };
  const customer = customers.find((c) => c.id === at(values, "customer"));
  if (!customer) errors.customer = { code: "required" };
  const phoneText = at(values, "phone");
  const phone = phoneText ? normalizeCustomerPhone(phoneText) : null;
  if (phoneText && !phone) errors.phone = { code: "phone" };
  const taxNumber = at(values, "taxNumber");
  if (taxNumber && !TAX_NUMBER.test(taxNumber)) errors.taxNumber = { code: "tax_number" };
  if (type === "tax") {
    if (!phoneText) errors.phone = { code: "required" };
    if (!taxNumber) errors.taxNumber = { code: "required" };
  }
  const email = at(values, "email");
  if (email.length > TEXT_MAX) errors.email = { code: "too_long" };

  const hasVat = at(values, "hasVat") !== "0";
  const lines = values.lines.slice(0, MAX_LINES);
  if (!lines.length) errors["line.0.name"] = { code: "required" };
  lines.forEach((line, i) => {
    // The product is optional: the backend prices a line without one (a service) at its price.
    for (const field of ["name", "quantity", "unit", "price", "category"] as const) {
      const value = at(line, field);
      if (!value) errors[lineKey(i, field)] = { code: "required" };
      else if (value.length > TEXT_MAX) errors[lineKey(i, field)] = { code: "too_long" };
    }
    if (at(line, "product") && !isUuid(at(line, "product"))) {
      errors[lineKey(i, "product")] = { code: "required" };
    }
    const quantity = at(line, "quantity");
    if (quantity && (!DECIMAL.test(quantity) || Number(quantity) <= 0)) {
      errors[lineKey(i, "quantity")] = { code: "positive" };
    }
    const price = at(line, "price");
    if (price && !DECIMAL.test(price)) errors[lineKey(i, "price")] = { code: "number" };
    if (hasVat && !isUuid(at(line, "tax"))) errors[lineKey(i, "tax")] = { code: "required" };
  });

  const hasDiscount = on(values, "hasDiscount");
  const discountType = at(values, "discountType");
  const discount = at(values, "discount");
  if (hasDiscount) {
    if (discountType !== "fixed" && discountType !== "percent") {
      errors.discountType = { code: "required" };
    }
    if (!discount) errors.discount = { code: "required" };
    else if (!DECIMAL.test(discount) || Number(discount) <= 0)
      errors.discount = { code: "positive" };
    else if (discountType === "percent" && Number(discount) > 100) {
      errors.discount = { code: "percent" };
    }
  }
  const hasInsurance = on(values, "hasInsurance");
  const insurance = at(values, "insurance");
  if (hasInsurance) {
    if (!insurance) errors.insurance = { code: "required" };
    else if (!DECIMAL.test(insurance)) errors.insurance = { code: "number" };
  }
  const hasCoupon = on(values, "hasCoupon");
  const coupon = at(values, "coupon");
  if (hasCoupon) {
    if (!coupon) errors.coupon = { code: "required" };
    else if (coupon.length > COUPON_MAX) errors.coupon = { code: "too_long" };
  }
  if (Object.keys(errors).length || !customer) return { ok: false, fieldErrors: errors };

  return {
    ok: true,
    body: {
      invoice_type: type,
      date: at(values, "date"),
      supply_date: at(values, "supplyDate"),
      to: customer.id,
      client_name: customer.name,
      ...(phone ? { client_phone: phone } : {}),
      ...(taxNumber ? { client_tax_number: taxNumber } : {}),
      ...(email ? { client_email: email } : {}),
      has_vat: hasVat,
      items: lines.map((line) => ({
        ...(at(line, "product") ? { product_id: at(line, "product") } : {}),
        item_name: at(line, "name"),
        category_name: at(line, "category"),
        quantity: at(line, "quantity"),
        unit: at(line, "unit"),
        price: at(line, "price"),
        ...(hasVat ? { tax_id: at(line, "tax") } : {}),
      })),
      ...(hasDiscount ? { discount: discount, discount_type: discountType } : {}),
      ...(hasInsurance ? { insurance } : {}),
      ...(hasCoupon ? { coupon_code: coupon } : {}),
    },
  };
}

/** Form values from the submitted form data (`line.<i>.<field>` for the lines). */
export function invoiceValuesOf(entries: Iterable<[string, FormDataEntryValue]>): InvoiceValues {
  const values: InvoiceValues = { lines: [] };
  const head = values as Partial<Record<string, string>>;
  for (const [key, value] of entries) {
    if (typeof value !== "string") continue;
    const match = /^line\.(\d{1,2})\.(\w+)$/.exec(key);
    if (match) {
      const index = Number(match[1]);
      const field = match[2] as LineField;
      if (index >= MAX_LINES || !(LINE_FIELDS as readonly string[]).includes(field)) continue;
      values.lines[index] = { ...values.lines[index], [field]: value };
    } else if ((HEAD_FIELDS as readonly string[]).includes(key)) {
      head[key] = value;
    }
  }
  values.lines = Array.from(values.lines, (line) => line ?? {});
  return values;
}

/* ---------- The payment dialog ---------- */

export type PayAccount = { id: string; name: string };
export type PayDetails = { entity: string | null; balance: number; accounts: PayAccount[] };

/** `payment-details/:id` -> what the dialog shows. */
export function payDetailsOf(data: unknown): PayDetails | null {
  if (!isRow(data)) return null;
  const head = isRow(data["0"]) ? data["0"] : {};
  const balance = num(head.remaining_balance);
  if (balance === null) return null;
  const accounts = Array.isArray(data.accounts)
    ? data.accounts.flatMap((raw) => {
        if (!isRow(raw)) return [];
        const id = str(raw.id);
        const name = str(raw.name);
        return id && name ? [{ id, name }] : [];
      })
    : [];
  return { entity: str(head.entity), balance, accounts };
}

export const PAY_FIELDS = ["account", "date", "amount", "description"] as const;
export type PayField = (typeof PAY_FIELDS)[number];
export type PayValues = Partial<Record<PayField, string>>;
export type PayFormState = {
  error?: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
  message?: string;
  fieldErrors?: Partial<Record<PayField, InvoiceFieldError>>;
  values?: PayValues;
  seq?: number;
};
export const PAY_BACKEND_FIELDS: Record<string, PayField> = {
  account_tree_id: "account",
  date: "date",
  amount: "amount",
  description: "description",
};

export type CheckedPay =
  | { ok: true; body: Record<string, string | number> }
  | { ok: false; fieldErrors: Partial<Record<PayField, { code: InvoiceFieldCode }>> };

/** At least 0.01 and at most the remaining balance (the backend refuses more). */
export function checkPay(values: PayValues, balance: number | null): CheckedPay {
  const errors: Partial<Record<PayField, { code: InvoiceFieldCode }>> = {};
  const account = at(values, "account");
  if (!isUuid(account)) errors.account = { code: "required" };
  const date = at(values, "date");
  if (!date) errors.date = { code: "required" };
  else if (!toDay(date)) errors.date = { code: "date" };
  const amount = at(values, "amount");
  if (!amount) errors.amount = { code: "required" };
  else if (!DECIMAL.test(amount) || Number(amount) < 0.01) errors.amount = { code: "positive" };
  else if (balance !== null && Number(amount) > balance + 1e-9) errors.amount = { code: "over" };
  const description = at(values, "description");
  if (description.length > TEXT_MAX) errors.description = { code: "too_long" };
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return {
    ok: true,
    body: {
      account_tree_id: account,
      date,
      amount: Number(amount),
      ...(description ? { description } : {}),
    },
  };
}
