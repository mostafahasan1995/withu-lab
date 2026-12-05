import { isRow, num, str } from "./map";
import type { SearchParams } from "./query";

/**
 * Purchase invoices ("المشتريات", design business-purchases): the purchase and returned
 * invoice lists, their URLs, the add page / returned dialog values and the invoice maths.
 * Real backend data only (withunew-back `business/ERP/Accounting/accountingInvoice`, every row
 * scoped to the signed-in owner):
 * - GET  purchases?search=&page=&per_page=   Laravel page of purchase invoices (search: invoice
 *        number, readable id BIL…, supplier name)
 * - GET  purchases/:id                       one invoice (purchase or returned) with its lines,
 *        supplier and payment term; `data: null` when it is not the owner's
 * - POST purchases                           invoice_number, payment_term_id, supplier_id,
 *        release_date, due_date, supply_date, products[] (adds the stock, posts the journal entry)
 * - PUT / DELETE purchases/:id               edit (the same body) or delete a purchase invoice;
 *        400 once a payment was made on it (status no longer `approved`)
 * - GET  returned?search=&page=&per_page=    returned invoices (`parent_invoice_id`: BIL… of the
 *        purchase invoice)
 * - POST returned                            the same + parent_invoice_id (BIL…) and
 *        account_paid_id (takes the stock out, lowers the parent's balance, posts the entry)
 * - GET  payment-terms                       shared payment terms
 * Lookups: GET business/ERP/Inventory/supplier and /product (the owner's), GET business/taxes,
 * GET business/ERP/Accounting/COA/account-tree/index.
 */

export const PURCHASES_PATH = "/business/accounting/purchases";
export const RETURNED_PATH = `${PURCHASES_PATH}/returned`;
export const NEW_PURCHASE_PATH = `${PURCHASES_PATH}/new`;
export const invoicePath = (id: string) => `${PURCHASES_PATH}/${encodeURIComponent(id)}`;
export const editInvoicePath = (id: string) => `${invoicePath(id)}/edit`;

export const INVOICES_API = "/api/v1/business/ERP/Accounting/accountingInvoice";

export type InvoiceKind = "purchases" | "returned";

export const INVOICE_COLUMNS = [
  "number",
  "invoiceNumber",
  "amount",
  "balance",
  "date",
  "dueDate",
] as const;
export type InvoiceColumn = (typeof INVOICE_COLUMNS)[number];

export type InvoiceRow = {
  id: string;
  /** `unique_id`, the readable number (BIL000012). */
  number: string | null;
  invoiceNumber: string;
  /** Total including VAT. */
  amount: number | null;
  /** What is still to pay. */
  balance: number | null;
  /** `YYYY-MM-DD`: release (issue) date. */
  date: string | null;
  dueDate: string | null;
  supplyDate: string | null;
  supplierId: string | null;
  supplierName: string;
  type: "purchase" | "returned";
  status: string | null;
  /** Returned invoices: the purchase invoice (BIL… in lists, its uuid in `show`). */
  parent: string | null;
};

export type InvoiceFilters = { search: string | null; hide: InvoiceColumn[]; page: number };
export type InvoicesPage = { rows: InvoiceRow[]; total: number; page: number; lastPage: number };
export type InvoicesResult = ({ state: "ok" } & InvoicesPage) | { state: "error" };

export const INVOICE_NOTICES = [
  "created",
  "updated",
  "deleted",
  "delete_failed",
  "delete_paid",
] as const;
export type InvoiceNotice = (typeof INVOICE_NOTICES)[number];

export const INVOICES_PER_PAGE = 10;
const MAX_SEARCH = 50;
const MAX_PAGE = 100_000;

export const noInvoiceFilters: InvoiceFilters = { search: null, hide: [], page: 1 };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export const basePath = (kind: InvoiceKind) =>
  kind === "purchases" ? PURCHASES_PATH : RETURNED_PATH;

export function parseInvoiceFilters(params: SearchParams): InvoiceFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    hide: INVOICE_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseInvoiceNotice = (params: SearchParams): InvoiceNotice | null =>
  (INVOICE_NOTICES as readonly string[]).includes(first(params.notice))
    ? (first(params.notice) as InvoiceNotice)
    : null;

/** The returned-invoice dialog is open (`?add=1` on the returned list). */
export const parseAddDialog = (params: SearchParams) => first(params.add) === "1";

const UUID = /^[0-9a-f-]{36}$/i;

/** The purchase invoice whose delete dialog is open (`?delete=<id>`), or null. */
export const parseDeleteDialog = (params: SearchParams): string | null => {
  const id = first(params.delete).trim();
  return UUID.test(id) ? id : null;
};

/** A purchase invoice can be edited or deleted until a payment was made on it. */
export const isEditable = (row: Pick<InvoiceRow, "type" | "status">) =>
  row.type === "purchase" && row.status === "approved";

export function invoicesHref(
  kind: InvoiceKind,
  f: InvoiceFilters,
  extra: { notice?: InvoiceNotice; add?: boolean; delete?: string } = {},
): string {
  const base = basePath(kind);
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  if (extra.add) query.set("add", "1");
  if (extra.delete) query.set("delete", extra.delete);
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

/** The list filters of a `back` href sent by a form (anything else: no filters). */
export function filtersOfInvoicesHref(kind: InvoiceKind, href: unknown): InvoiceFilters {
  const base = basePath(kind);
  if (typeof href !== "string" || (href !== base && !href.startsWith(`${base}?`))) {
    return noInvoiceFilters;
  }
  const query = new URLSearchParams(href.slice(base.length + 1));
  return parseInvoiceFilters(Object.fromEntries(query.entries()));
}

export function toggledInvoiceColumns(
  hide: InvoiceColumn[],
  column: InvoiceColumn,
): InvoiceColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return next.length >= INVOICE_COLUMNS.length ? hide : next;
}

export function invoicesQuery(f: InvoiceFilters): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(INVOICES_PER_PAGE));
  if (f.search) query.set("search", f.search.replace(/^#/, ""));
  return query.toString();
}

const day = (value: unknown) => {
  const text = str(value);
  return text && /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
};

export function toInvoiceRow(raw: unknown): InvoiceRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    number: str(raw.unique_id),
    invoiceNumber: str(raw.invoice_number) ?? "",
    amount: num(raw.total_balance),
    balance: num(raw.remaining_balance),
    date: day(raw.release_date),
    dueDate: day(raw.due_date),
    supplyDate: day(raw.supply_date),
    supplierId: str(raw.supplier_id),
    supplierName: str(raw.supplier_name) ?? "",
    type: raw.type === "returned" ? "returned" : "purchase",
    status: str(raw.status),
    parent: str(raw.parent_invoice_id),
  };
}

/** A Laravel page (`per_page` sent) or a plain array (every row). */
export function invoicesPageOf(body: unknown): InvoicesPage | null {
  const rowsOf = (data: unknown[]) =>
    data.map(toInvoiceRow).filter((row): row is InvoiceRow => row !== null);
  if (Array.isArray(body)) {
    const rows = rowsOf(body);
    return { rows, total: rows.length, page: 1, lastPage: 1 };
  }
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const int = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const rows = rowsOf(body.data);
  return {
    rows,
    total: int(body.total, rows.length),
    page: int(body.current_page, 1),
    lastPage: Math.max(1, int(body.last_page, 1)),
  };
}

// ---- one invoice ----------------------------------------------------------------------------

export type InvoiceLine = {
  productId: string | null;
  categoryName: string;
  accountId: string | null;
  count: number;
  priceUnit: number;
  discountType: DiscountType;
  discountValue: number;
  discount: number;
  taxId: string | null;
  vat: number;
  total: number;
};

export type InvoiceDetails = InvoiceRow & {
  paymentTerm: string | null;
  paymentTermId: string | null;
  note: string;
  totalDiscount: number;
  totalTaxable: number;
  totalVat: number;
  lines: InvoiceLine[];
};

export function toInvoiceDetails(raw: unknown): InvoiceDetails | null {
  const row = toInvoiceRow(raw);
  if (!row || !isRow(raw)) return null;
  const term = isRow(raw.payment_term) ? str(raw.payment_term.name) : null;
  const lines = Array.isArray(raw.products) ? raw.products : [];
  return {
    ...row,
    paymentTerm: term,
    paymentTermId: str(raw.payment_term_id),
    note: str(raw.note) ?? "",
    totalDiscount: num(raw.total_discount) ?? 0,
    totalTaxable: num(raw.total_taxable) ?? 0,
    totalVat: num(raw.total_VAT) ?? 0,
    lines: lines.filter(isRow).map((line) => ({
      productId: str(line.product_id),
      categoryName: str(line.category_name) ?? "",
      accountId: str(line.account_tree_id),
      count: num(line.count) ?? 0,
      priceUnit: num(line.price_unit) ?? 0,
      discountType: line.discount_type === "percent" ? "percent" : "fixed",
      discountValue: num(line.discount_value) ?? 0,
      discount: num(line.amount_discount_value) ?? 0,
      taxId: str(line.tax_id),
      vat: num(line.amount_tax) ?? 0,
      total: num(line.total) ?? 0,
    })),
  };
}

// ---- lookups --------------------------------------------------------------------------------

export type Option = { id: string; label: string };
export type ProductOption = Option & {
  name: string;
  price: string;
  accountId: string | null;
  taxId: string | null;
};
export type TaxOption = Option & { rate: string };
export type ParentOption = Option & { supplierId: string | null; balance: number | null };

export type PurchaseLookups = {
  suppliers: Option[];
  products: ProductOption[];
  paymentTerms: Option[];
  taxes: TaxOption[];
  accounts: Option[];
};

const listOf = (body: unknown): unknown[] =>
  Array.isArray(body) ? body : isRow(body) && Array.isArray(body.data) ? body.data : [];

export const productOptionsOf = (body: unknown): ProductOption[] =>
  listOf(body).flatMap((raw) => {
    if (!isRow(raw)) return [];
    const id = str(raw.id);
    const name = str(raw.name) ?? "";
    if (!id) return [];
    const code = str(raw.code);
    return [
      {
        id,
        label: [code, name].filter(Boolean).join(" - ") || id,
        name,
        price: str(raw.purchase_price) ?? "",
        accountId: str(raw.account_tree_id),
        taxId: str(raw.tax_id),
      },
    ];
  });

export const paymentTermOptionsOf = (body: unknown): Option[] =>
  listOf(body).flatMap((raw) => {
    const id = isRow(raw) ? str(raw.id) : null;
    return id && isRow(raw) ? [{ id, label: str(raw.name) ?? id }] : [];
  });

export const taxOptionsOf = (body: unknown): TaxOption[] =>
  listOf(body).flatMap((raw) => {
    const id = isRow(raw) ? str(raw.id) : null;
    if (!id || !isRow(raw)) return [];
    const rate = str(raw.value) ?? "0";
    return [{ id, label: str(raw.name) ?? id, rate }];
  });

/** Purchase invoices a return can be made against: some balance is left. */
export const parentOptionsOf = (rows: InvoiceRow[]): ParentOption[] =>
  rows
    .filter((row) => row.number && (row.balance ?? 0) > 0)
    .map((row) => ({
      id: row.number!,
      label: [row.number, row.invoiceNumber].filter(Boolean).join(" - "),
      supplierId: row.supplierId,
      balance: row.balance,
    }));

// ---- maths (the backend's invoice-totals.ts, in halalas) -------------------------------------

export const DISCOUNT_TYPES = ["fixed", "percent"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

/** `12.5` -> 1250 (hundredths); null for anything that is not a number with up to 2 decimals. */
export function hundredths(value: string): number | null {
  const text = value.trim();
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** a / b rounded half up, for whole numbers >= 0. */
const divHalfUp = (a: number, b: number) => Math.floor((2 * a + b) / (2 * b));

export type LineAmounts = {
  /** All amounts in halalas. */
  units: number;
  discount: number;
  taxable: number;
  vat: number;
  total: number;
};

export function lineAmounts(input: {
  count: string;
  priceUnit: string;
  discountType: DiscountType;
  discount: string;
  vatRate: string;
}): LineAmounts {
  const count = /^\d+$/.test(input.count.trim()) ? Number(input.count.trim()) : 0;
  const price = hundredths(input.priceUnit) ?? 0;
  const units = count * price;
  const value = hundredths(input.discount) ?? 0;
  let discount = 0;
  if (value > 0) {
    discount =
      input.discountType === "percent" ? divHalfUp(units * value, 10_000) : Math.min(value, units);
  }
  const taxable = units - discount;
  const rate = hundredths(input.vatRate) ?? 0;
  const vat = rate > 0 ? divHalfUp(taxable * rate, 10_000) : 0;
  return { units, discount, taxable, vat, total: taxable + vat };
}

export type Totals = { discount: number; taxable: number; vat: number; total: number };

export const totalsOf = (lines: LineAmounts[]): Totals =>
  lines.reduce(
    (sum, line) => ({
      discount: sum.discount + line.discount,
      taxable: sum.taxable + line.taxable,
      vat: sum.vat + line.vat,
      total: sum.total + line.total,
    }),
    { discount: 0, taxable: 0, vat: 0, total: 0 },
  );

/** Halalas -> riyals. */
export const riyals = (halalas: number) => halalas / 100;

const amount2 = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `1,450.00 SAR` (the design always shows the halalas); "-" without an amount. */
export const formatAmount = (value: number | null, currency: string) =>
  value === null ? "-" : `${amount2.format(value)} ${currency}`;

// ---- the add page and the returned dialog ---------------------------------------------------

export type LineDraft = {
  productId: string;
  categoryName: string;
  accountId: string;
  count: string;
  priceUnit: string;
  taxId: string;
  discountType: DiscountType;
  discount: string;
};

export type InvoiceDraft = {
  invoiceNumber: string;
  supplierId: string;
  paymentTermId: string;
  releaseDate: string;
  dueDate: string;
  supplyDate: string;
  /** Returned invoices only: BIL… of the purchase invoice, and the paying account. */
  parentInvoice: string;
  accountPaidId: string;
  lines: LineDraft[];
};

export const MAX_LINES = 50;

export const emptyLine = (): LineDraft => ({
  productId: "",
  categoryName: "",
  accountId: "",
  count: "",
  priceUnit: "",
  taxId: "",
  discountType: "fixed",
  discount: "",
});

export const emptyDraft = (): InvoiceDraft => ({
  invoiceNumber: "",
  supplierId: "",
  paymentTermId: "",
  releaseDate: "",
  dueDate: "",
  supplyDate: "",
  parentInvoice: "",
  accountPaidId: "",
  lines: [emptyLine()],
});

/** The add page's values of a saved purchase invoice (its edit page). */
export function draftOfInvoice(invoice: InvoiceDetails): InvoiceDraft {
  const amount = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2));
  return {
    invoiceNumber: invoice.invoiceNumber,
    supplierId: invoice.supplierId ?? "",
    paymentTermId: invoice.paymentTermId ?? "",
    releaseDate: invoice.date ?? "",
    dueDate: invoice.dueDate ?? "",
    supplyDate: invoice.supplyDate ?? "",
    parentInvoice: "",
    accountPaidId: "",
    lines: invoice.lines.length
      ? invoice.lines.map((line) => ({
          productId: line.productId ?? "",
          categoryName: line.categoryName,
          accountId: line.accountId ?? "",
          count: String(line.count),
          priceUnit: amount(line.priceUnit),
          taxId: line.taxId ?? "",
          discountType: line.discountType,
          discount: line.discountValue > 0 ? amount(line.discountValue) : "",
        }))
      : [emptyLine()],
  };
}

const text = (value: unknown, max = 255) => (typeof value === "string" ? value.slice(0, max) : "");

/** The draft a form posted as JSON; null when it is not one. */
export function parseInvoiceDraft(json: string): InvoiceDraft | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRow(raw) || !Array.isArray(raw.lines)) return null;
  const lines = raw.lines.slice(0, MAX_LINES).filter(isRow);
  return {
    invoiceNumber: text(raw.invoiceNumber),
    supplierId: text(raw.supplierId, 64),
    paymentTermId: text(raw.paymentTermId, 64),
    releaseDate: text(raw.releaseDate, 10),
    dueDate: text(raw.dueDate, 10),
    supplyDate: text(raw.supplyDate, 10),
    parentInvoice: text(raw.parentInvoice, 64),
    accountPaidId: text(raw.accountPaidId, 64),
    lines: lines.map((line) => ({
      productId: text(line.productId, 64),
      categoryName: text(line.categoryName),
      accountId: text(line.accountId, 64),
      count: text(line.count, 12),
      priceUnit: text(line.priceUnit, 16),
      taxId: text(line.taxId, 64),
      discountType: line.discountType === "percent" ? "percent" : "fixed",
      discount: text(line.discount, 16),
    })),
  };
}

export type DraftErrorCode =
  "required" | "number" | "integer" | "percent" | "date" | "tooLong" | "tooBig" | "lines";
/** Keys: a draft field, or `lines.<i>.<field>`. */
export type DraftErrors = Record<string, DraftErrorCode>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_COUNT = 1_000_000;

/** The add page's (or the returned dialog's) checks; the backend checks the same and more. */
export function checkInvoiceDraft(d: InvoiceDraft, kind: InvoiceKind): DraftErrors {
  const errors: DraftErrors = {};
  if (!d.invoiceNumber.trim()) errors.invoiceNumber = "required";
  else if (d.invoiceNumber.trim().length > 255) errors.invoiceNumber = "tooLong";
  if (!d.supplierId) errors.supplierId = "required";
  if (!d.paymentTermId) errors.paymentTermId = "required";
  for (const field of ["releaseDate", "dueDate", "supplyDate"] as const) {
    if (d[field] && !DAY.test(d[field])) errors[field] = "date";
  }
  if (kind === "returned") {
    if (!d.parentInvoice) errors.parentInvoice = "required";
    if (!d.accountPaidId) errors.accountPaidId = "required";
  }
  if (!d.lines.length) errors.lines = "lines";
  d.lines.forEach((line, i) => {
    const at = (field: string) => `lines.${i}.${field}`;
    if (!line.productId) errors[at("productId")] = "required";
    const count = line.count.trim();
    if (!count) errors[at("count")] = "required";
    else if (!/^\d+$/.test(count)) errors[at("count")] = "integer";
    else if (Number(count) > MAX_COUNT) errors[at("count")] = "tooBig";
    if (!line.priceUnit.trim()) errors[at("priceUnit")] = "required";
    else if (hundredths(line.priceUnit) === null) errors[at("priceUnit")] = "number";
    if (line.discount.trim()) {
      const value = hundredths(line.discount);
      if (value === null) errors[at("discount")] = "number";
      else if (line.discountType === "percent" && value > 10_000)
        errors[at("discount")] = "percent";
    }
    if (line.categoryName.length > 255) errors[at("categoryName")] = "tooLong";
  });
  return errors;
}

/** The JSON body of POST `purchases` / `returned`; `rates`: VAT percent of each tax id. */
export function invoiceBody(
  d: InvoiceDraft,
  kind: InvoiceKind,
  rates: ReadonlyMap<string, string>,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    invoice_number: d.invoiceNumber.trim(),
    payment_term_id: d.paymentTermId,
    supplier_id: d.supplierId,
    release_date: d.releaseDate || null,
    due_date: d.dueDate || null,
    supply_date: d.supplyDate || null,
    products: d.lines.map((line) => ({
      product_id: line.productId,
      category_name: line.categoryName.trim() || null,
      account_tree_id: line.accountId || null,
      count: Number(line.count.trim()),
      price_unit: line.priceUnit.trim(),
      discount_value: line.discount.trim() || null,
      discount_type: line.discountType,
      tax_id: line.taxId || null,
      VAT_percent: line.taxId ? (rates.get(line.taxId) ?? null) : null,
    })),
  };
  if (kind === "returned") {
    body.parent_invoice_id = d.parentInvoice;
    body.account_paid_id = d.accountPaidId;
  }
  return body;
}
