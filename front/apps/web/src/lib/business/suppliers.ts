import { isRow, str } from "./map";
import type { SearchParams } from "./query";

/**
 * The owner's suppliers ("الموردون", design business-suppliers): the list, its URLs and the add /
 * edit dialog. Real backend data only (withunew-back `business/ERP/Inventory/supplier`, every row
 * scoped to the signed-in owner):
 * - GET    supplier?search=&page=&per_page=   Laravel page; search: name, company, phone, email,
 *          address or the readable id (`#12`)
 * - POST   supplier                            name, company_name, phone, email, address,
 *          payment_method (all required; phone and email unique among the owner's suppliers)
 * - PUT    supplier/:id                         the same fields (only `name` is required there)
 * - DELETE supplier/:id                         soft delete (an unknown or foreign id is ignored)
 * Every choice of the list is a URL search param: `?search=&hide=&page=` and one dialog at a
 * time: `?add=1`, `?edit=<id>` or `?delete=<id>` (repeated for the ticked rows).
 */

/** The page (no shared route constant: the sidebar owns lib/business/routes.ts). */
export const SUPPLIERS_PATH = "/business/accounting/suppliers";
export const SUPPLIERS_API = "/api/v1/business/ERP/Inventory/supplier";

export const SUPPLIER_COLUMNS = [
  "number",
  "name",
  "companyName",
  "phone",
  "email",
  "address",
  "paymentMethod",
] as const;
export type SupplierColumn = (typeof SUPPLIER_COLUMNS)[number];

/** `cache` is the backend's spelling of cash. */
export const PAYMENT_METHODS = ["cache", "delivery"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
const isPaymentMethod = (value: unknown): value is PaymentMethod =>
  (PAYMENT_METHODS as readonly unknown[]).includes(value);

export type SupplierRow = {
  id: string;
  /** `unique_id`, the readable number (`#12`). */
  number: string | null;
  name: string;
  companyName: string;
  /** As stored: `9665XXXXXXXX`. */
  phone: string;
  email: string;
  address: string;
  paymentMethod: PaymentMethod | null;
};

export type SupplierFilters = { search: string | null; hide: SupplierColumn[]; page: number };
export type SuppliersPage = { rows: SupplierRow[]; total: number; page: number; lastPage: number };
export type SuppliersResult = ({ state: "ok" } & SuppliersPage) | { state: "error" };

export const SUPPLIER_NOTICES = ["created", "updated", "deleted", "delete_failed"] as const;
export type SupplierNotice = (typeof SUPPLIER_NOTICES)[number];

export type SupplierDialog =
  { type: "add" } | { type: "edit"; id: string } | { type: "delete"; ids: string[] };

export const SUPPLIERS_PER_PAGE = 10;
const MAX_SEARCH = 50;
const MAX_PAGE = 100_000;
/** Most rows deleted at once (one page). */
const MAX_DELETE = 100;
const ID = /^[0-9a-f-]{36}$/i;

export const noSupplierFilters: SupplierFilters = { search: null, hide: [], page: 1 };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";
const all = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value : value ? [value] : [];

export function parseSupplierFilters(params: SearchParams): SupplierFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    hide: SUPPLIER_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseSupplierNotice = (params: SearchParams): SupplierNotice | null => {
  const notice = first(params.notice);
  return (SUPPLIER_NOTICES as readonly string[]).includes(notice)
    ? (notice as SupplierNotice)
    : null;
};

export function parseSupplierDialog(params: SearchParams): SupplierDialog | null {
  if (first(params.add) === "1") return { type: "add" };
  const edit = first(params.edit).trim();
  if (ID.test(edit)) return { type: "edit", id: edit };
  const ids = [...new Set(all(params.delete).filter((id) => ID.test(id)))].slice(0, MAX_DELETE);
  return ids.length ? { type: "delete", ids } : null;
}

export function suppliersHref(
  f: SupplierFilters,
  extra: { notice?: SupplierNotice; dialog?: SupplierDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "delete") dialog.ids.forEach((id) => query.append("delete", id));
  const text = query.toString();
  return text ? `${SUPPLIERS_PATH}?${text}` : SUPPLIERS_PATH;
}

/** The list filters of a `back` href sent by a form (anything else: no filters). */
export function filtersOfSuppliersHref(href: unknown): SupplierFilters {
  if (
    typeof href !== "string" ||
    (href !== SUPPLIERS_PATH && !href.startsWith(`${SUPPLIERS_PATH}?`))
  ) {
    return noSupplierFilters;
  }
  const query = new URLSearchParams(href.slice(SUPPLIERS_PATH.length + 1));
  return parseSupplierFilters(Object.fromEntries(query.entries()));
}

export function toggledSupplierColumns(
  hide: SupplierColumn[],
  column: SupplierColumn,
): SupplierColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  // At least one column stays.
  return next.length >= SUPPLIER_COLUMNS.length ? hide : next;
}

export function suppliersQuery(f: SupplierFilters): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(SUPPLIERS_PER_PAGE));
  if (f.search) query.set("search", f.search);
  return query.toString();
}

export function toSupplierRow(raw: unknown): SupplierRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    number: str(raw.unique_id),
    name: str(raw.name) ?? "",
    companyName: str(raw.company_name) ?? "",
    phone: str(raw.phone) ?? "",
    email: str(raw.email) ?? "",
    address: str(raw.address) ?? "",
    paymentMethod: isPaymentMethod(raw.payment_method) ? raw.payment_method : null,
  };
}

export function suppliersPageOf(body: unknown): SuppliersPage | null {
  // `per_page` is always sent, so the backend answers a Laravel page.
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const int = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const rows = body.data.map(toSupplierRow).filter((row): row is SupplierRow => row !== null);
  return {
    rows,
    total: int(body.total, rows.length),
    page: int(body.current_page, 1),
    lastPage: Math.max(1, int(body.last_page, 1)),
  };
}

/** `9665XXXXXXXX` -> `5XXXXXXXX` (the dialog shows +966 before it). */
export const localMobile = (stored: string) => stored.replace(/^966(?=5\d{8}$)/, "");

// ---- the dialog -----------------------------------------------------------------------------

export type SupplierValues = {
  name: string;
  companyName: string;
  phone: string;
  email: string;
  address: string;
  paymentMethod: string;
};
export type SupplierField = keyof SupplierValues;
export const SUPPLIER_FIELDS: readonly SupplierField[] = [
  "name",
  "companyName",
  "phone",
  "email",
  "address",
  "paymentMethod",
];

export type SupplierErrorCode = "required" | "phone" | "email" | "tooLong";
export type SupplierErrors = Partial<Record<SupplierField, SupplierErrorCode>>;

const TEXT_MAX = 255;
/** What the backend accepts: `05` / `5` / `9665` + 8 digits (spaces and dashes are dropped). */
const SAUDI_MOBILE = /^(?:05|5|9665)\d{8}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const cleanPhone = (value: string) => value.replace(/[\s-]/g, "").replace(/^\+/, "");

export const supplierValuesOf = (row: SupplierRow | null): SupplierValues => ({
  name: row?.name ?? "",
  companyName: row?.companyName ?? "",
  phone: row ? localMobile(row.phone) : "",
  email: row?.email ?? "",
  address: row?.address ?? "",
  paymentMethod: row?.paymentMethod ?? "",
});

/**
 * Every field of the dialog is required. The edit dialog has no payment method (design 02): the
 * supplier keeps its own, so it is neither checked nor sent there.
 */
export function checkSupplier(v: SupplierValues, editing = false): SupplierErrors {
  const errors: SupplierErrors = {};
  for (const field of SUPPLIER_FIELDS) {
    if (editing && field === "paymentMethod") continue;
    const value = v[field].trim();
    if (!value) errors[field] = "required";
    else if (value.length > TEXT_MAX) errors[field] = "tooLong";
  }
  if (!errors.phone && !SAUDI_MOBILE.test(cleanPhone(v.phone))) errors.phone = "phone";
  if (!errors.email && !EMAIL.test(v.email.trim())) errors.email = "email";
  if (!editing && !errors.paymentMethod && !isPaymentMethod(v.paymentMethod))
    errors.paymentMethod = "required";
  return errors;
}

/** The JSON body of POST `supplier` (add) or PUT `supplier/:id` (edit: no payment method). */
export function supplierBody(v: SupplierValues, editing = false): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: v.name.trim(),
    company_name: v.companyName.trim(),
    phone: cleanPhone(v.phone),
    email: v.email.trim(),
    address: v.address.trim(),
  };
  if (!editing) body.payment_method = v.paymentMethod;
  return body;
}
