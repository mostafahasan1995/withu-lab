import { isRow, num, obj, str } from "./map";
import { isUuid, type SearchParams } from "./query";

/**
 * The owner's warehouses ("المستودعات", design business-warehouses). Pure: used by the pages,
 * the dialogs and the server actions. Backend (withunew-back `business/ERP/Inventory/*`, every
 * route scoped to the signed-in owner):
 * - GET    wareHouse?search=&page=&per_page=   the list (search: part of the name) with the
 *          city and `products_count`
 * - GET    wareHouse/:id                       one warehouse with its products (null if not own)
 * - GET    wareHouse/:id/invoices?type=&page=  invoices with its products (400 if not own):
 *          `sales` (e-invoices) or `purchases` (purchase invoices)
 * - POST   wareHouse                           add (every field required; phone and email
 *          unique among the owner's warehouses)
 * - PUT    wareHouse/:id                       edit (400 for another owner's warehouse)
 * - DELETE wareHouse/:id                       soft delete (only the owner's own)
 * - GET    business/translatedConfig           `cities` for the city select
 * Every choice is a URL search param (`?q=&hide=&page=`, one dialog: `?add=1`, `?edit=<id>`,
 * `?delete=<id>`), so the page renders on the server and works without JavaScript.
 */

export const warehousesHref = "/business/inventory/warehouses";
/**
 * The details page: `tab` (products by default), `page` (the products or sales invoices page)
 * and `ppage` (the purchase invoices page of the invoices tab).
 */
export const warehouseHref = (id: string, tab: WarehouseTab = "products", page = 1, ppage = 1) => {
  const query = new URLSearchParams();
  if (tab !== "products") query.set("tab", tab);
  if (page > 1) query.set("page", String(page));
  if (tab === "invoices" && ppage > 1) query.set("ppage", String(ppage));
  const text = query.toString();
  const base = `${warehousesHref}/${encodeURIComponent(id)}`;
  return text ? `${base}?${text}` : base;
};

/** Columns the owner may hide (the number and actions columns always stay). */
export const WAREHOUSE_COLUMNS = [
  "name",
  "phone",
  "country",
  "city",
  "email",
  "productsCount",
  "products",
  "invoices",
] as const;
export type WarehouseColumn = (typeof WAREHOUSE_COLUMNS)[number];

export type WarehouseFilters = {
  /** Part of the name. */
  q: string | null;
  hide: WarehouseColumn[];
  page: number;
};

export const noWarehouseFilters: WarehouseFilters = { q: null, hide: [], page: 1 };

export const WAREHOUSE_NOTICES = [
  "created",
  "updated",
  "deleted",
  "delete_failed",
  "not_found",
] as const;
export type WarehouseNotice = (typeof WAREHOUSE_NOTICES)[number];

export type WarehouseDialog =
  { type: "add" } | { type: "edit"; id: string } | { type: "delete"; id: string };

/** The two lists of the details page (the row buttons "المنتجات" and "الفواتير"). */
export const WAREHOUSE_TABS = ["products", "invoices"] as const;
export type WarehouseTab = (typeof WAREHOUSE_TABS)[number];

export const WAREHOUSES_PER_PAGE = 10;
const MAX_PAGE = 100_000;
/** The backend searches the name; longer texts are cut. */
export const WAREHOUSE_SEARCH_MAX = 100;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

const oneOf = <T extends string>(list: readonly T[], value: string): T | null =>
  (list as readonly string[]).includes(value) ? (value as T) : null;

const pageOf = (value: string) => {
  const page = Number.parseInt(value, 10);
  return Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1;
};

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parseWarehouseFilters(params: SearchParams): WarehouseFilters {
  const q = first(params.q).trim().slice(0, WAREHOUSE_SEARCH_MAX);
  const hidden = new Set(first(params.hide).split(","));
  return {
    q: q || null,
    hide: WAREHOUSE_COLUMNS.filter((c) => hidden.has(c)),
    page: pageOf(first(params.page)),
  };
}

export const parseWarehouseNotice = (params: SearchParams): WarehouseNotice | null =>
  oneOf(WAREHOUSE_NOTICES, first(params.notice));

/** The dialog of the URL; the first one wins. */
export function parseWarehouseDialog(params: SearchParams): WarehouseDialog | null {
  const remove = first(params.delete).trim();
  if (isUuid(remove)) return { type: "delete", id: remove };
  const edit = first(params.edit).trim();
  if (isUuid(edit)) return { type: "edit", id: edit };
  return first(params.add) === "1" ? { type: "add" } : null;
}

/** Tab and pages of the details page. */
export function parseWarehouseTab(params: SearchParams): {
  tab: WarehouseTab;
  page: number;
  ppage: number;
} {
  return {
    tab: oneOf(WAREHOUSE_TABS, first(params.tab)) ?? "products",
    page: pageOf(first(params.page)),
    ppage: pageOf(first(params.ppage)),
  };
}

/** Href of the list with these filters, optionally with a notice or a dialog open. */
export function warehousesListHref(
  f: WarehouseFilters,
  extra: { notice?: WarehouseNotice; dialog?: WarehouseDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.q) query.set("q", f.q);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "delete") query.set("delete", dialog.id);
  const text = query.toString();
  return text ? `${warehousesHref}?${text}` : warehousesHref;
}

/** The filters of a list href sent back by a form; anything else gives the plain list. */
export function filtersOfWarehousesHref(href: unknown): WarehouseFilters {
  if (
    typeof href !== "string" ||
    (href !== warehousesHref && !href.startsWith(`${warehousesHref}?`))
  )
    return noWarehouseFilters;
  const query = new URLSearchParams(href.slice(warehousesHref.length + 1));
  return parseWarehouseFilters(Object.fromEntries(query.entries()));
}

/** The same columns with one shown or hidden. */
export function toggledWarehouseColumns(
  hide: WarehouseColumn[],
  column: WarehouseColumn,
): WarehouseColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return WAREHOUSE_COLUMNS.filter((c) => next.includes(c));
}

/** Query of `GET wareHouse`: `page`, `per_page` and the name search. */
export function warehousesQuery(f: WarehouseFilters, perPage = WAREHOUSES_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  if (f.q) query.set("search", f.q);
  return query.toString();
}

/** A readable number (`5`, `"000010"`) as text, or null. */
const numberText = (v: unknown): string | null =>
  typeof v === "number" && Number.isFinite(v) ? String(v) : str(v);

/** A city of the backend (`name` Arabic, `name_en` English) in the page's language. */
export function cityName(city: unknown, locale: string): string | null {
  const row = obj(city);
  return locale === "en"
    ? (str(row.name_en) ?? str(row.name))
    : (str(row.name) ?? str(row.name_en));
}

/** One warehouse of the owner. */
export type WarehouseRecord = {
  id: string;
  number: string | null;
  name: string;
  /** As stored: `9665…`. */
  phone: string | null;
  country: string | null;
  cityId: string | null;
  city: string | null;
  street: string | null;
  email: string | null;
  productsCount: number;
};

/** A `ware_houses` row -> record, or null without an id. */
export function toWarehouseRecord(raw: unknown, locale: string): WarehouseRecord | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const products = Array.isArray(raw.products) ? raw.products.length : 0;
  return {
    id,
    number: numberText(raw.unique_id),
    name: str(raw.name) ?? "-",
    phone: str(raw.phone),
    country: str(raw.country),
    cityId: str(raw.city_id),
    city: cityName(raw.city, locale),
    street: str(raw.street),
    email: str(raw.email),
    productsCount: Math.max(0, Math.trunc(num(raw.products_count) ?? products)),
  };
}

export type ListPage<Row> = { rows: Row[]; total: number; page: number; lastPage: number };
export type WarehousesResult = ({ state: "ok" } & ListPage<WarehouseRecord>) | { state: "error" };

/** A Laravel page body -> rows and counts, or null when it is not one. */
export function listPageOf<Row>(
  body: unknown,
  toRow: (raw: unknown) => Row | null,
): ListPage<Row> | null {
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const rows = body.data.map(toRow).filter((row): row is Row => row !== null);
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

/* ---------- Details page: products and invoices ---------- */

export type WarehouseProduct = {
  id: string;
  number: string | null;
  code: string | null;
  name: string;
  category: string | null;
  brand: string | null;
  unit: string | null;
  /** Quantity in stock. */
  count: number;
  purchasePrice: number | null;
  sellingPrice: number | null;
  forSale: boolean;
};

function toProduct(raw: unknown): WarehouseProduct | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    number: numberText(raw.unique_id),
    code: str(raw.code),
    name: str(raw.name) ?? "-",
    category: str(obj(raw.product_category).name),
    brand: str(obj(raw.product_brand).name),
    unit: str(obj(raw.product_unit).name),
    count: Math.trunc(num(raw.count) ?? 0),
    purchasePrice: num(raw.purchase_price),
    sellingPrice: num(raw.selling_price),
    forSale: raw.for_sale === true || raw.for_sale === 1,
  };
}

export type WarehouseDetail = { record: WarehouseRecord; products: WarehouseProduct[] };

/** `GET wareHouse/:id` -> the warehouse and its products; null for `data: null`. */
export function toWarehouseDetail(data: unknown, locale: string): WarehouseDetail | null {
  const record = toWarehouseRecord(data, locale);
  if (!record || !isRow(data)) return null;
  const products = Array.isArray(data.products)
    ? data.products.map(toProduct).filter((p): p is WarehouseProduct => p !== null)
    : [];
  return { record: { ...record, productsCount: products.length }, products };
}

/** Products per page of the details table (paged in memory: the backend returns them all). */
export const WAREHOUSE_PRODUCTS_PER_PAGE = 10;

export function productsPage(
  products: WarehouseProduct[],
  page: number,
): ListPage<WarehouseProduct> {
  const lastPage = Math.max(1, Math.ceil(products.length / WAREHOUSE_PRODUCTS_PER_PAGE));
  const current = Math.min(Math.max(1, page), lastPage);
  const start = (current - 1) * WAREHOUSE_PRODUCTS_PER_PAGE;
  return {
    rows: products.slice(start, start + WAREHOUSE_PRODUCTS_PER_PAGE),
    total: products.length,
    page: current,
    lastPage,
  };
}

export const INVOICE_STATUSES = [
  "paid",
  "unpaid",
  "partiallyPaid",
  "deferredPayment",
  "cancelled",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** A sales e-invoice that sold products of the warehouse. */
export type WarehouseInvoice = {
  id: string;
  number: string | null;
  /** `YYYY-MM-DD`. */
  date: string | null;
  type: "simplified" | "tax" | null;
  status: InvoiceStatus | null;
  client: string | null;
  total: number | null;
  /** Lines of this warehouse's products: `name × quantity`. */
  items: { name: string; quantity: number }[];
};

export function toWarehouseInvoice(raw: unknown): WarehouseInvoice | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const type = str(raw.invoice_type);
  const lines = Array.isArray(raw.products) ? raw.products.filter(isRow) : [];
  return {
    id,
    number: numberText(raw.unique_id),
    date: str(raw.date)?.slice(0, 10) ?? null,
    type: type === "simplified" || type === "tax" ? type : null,
    status: oneOf(INVOICE_STATUSES, str(raw.status) ?? ""),
    client: str(raw.client_name),
    total: num(raw.total_including_VAT),
    items: lines.map((line) => ({
      name: str(line.item_name) ?? "-",
      quantity: num(line.quantity) ?? 0,
    })),
  };
}

export const PURCHASE_STATUSES = ["approved", "partially_paid", "paid"] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

/** A purchase invoice that bought products of the warehouse. */
export type WarehousePurchase = {
  id: string;
  /** Readable number (`BIL000001`). */
  number: string | null;
  /** The supplier's invoice number. */
  invoiceNumber: string | null;
  /** `YYYY-MM-DD`. */
  date: string | null;
  supplier: string | null;
  status: PurchaseStatus | null;
  /** Total including VAT. */
  total: number | null;
  /** Lines of this warehouse's products: `name × count`. */
  items: { name: string; quantity: number }[];
};

export function toWarehousePurchase(raw: unknown): WarehousePurchase | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const lines = Array.isArray(raw.products) ? raw.products.filter(isRow) : [];
  return {
    id,
    number: numberText(raw.unique_id),
    invoiceNumber: str(raw.invoice_number),
    date: str(raw.release_date)?.slice(0, 10) ?? str(raw.created_at)?.slice(0, 10) ?? null,
    supplier: str(raw.supplier_name),
    status: oneOf(PURCHASE_STATUSES, str(raw.status) ?? ""),
    total: num(raw.total_balance),
    items: lines.map((line) => ({
      name: str(line.product_name) ?? "-",
      quantity: num(line.count) ?? 0,
    })),
  };
}

export type InvoiceKind = "sales" | "purchases";

/** Query of `GET wareHouse/:id/invoices`. */
export const invoicesQuery = (kind: InvoiceKind, page: number, perPage = WAREHOUSES_PER_PAGE) =>
  new URLSearchParams({ type: kind, page: String(page), per_page: String(perPage) }).toString();

/* ---------- The add / edit dialog ---------- */

/** Form field names (also the input ids, prefixed with `warehouse-`), in the design's order. */
export const WAREHOUSE_FIELDS = ["name", "phone", "country", "cityId", "street", "email"] as const;
export type WarehouseField = (typeof WAREHOUSE_FIELDS)[number];
export type WarehouseValues = Partial<Record<WarehouseField, string>>;

/** Backend field -> form field, for the backend's validation errors. */
export const WAREHOUSE_BACKEND_FIELDS: Record<string, WarehouseField> = {
  name: "name",
  phone: "phone",
  country: "country",
  city_id: "cityId",
  street: "street",
  email: "email",
};

export const WAREHOUSE_FIELD_CODES = ["required", "too_long", "phone", "email", "city"] as const;
export type WarehouseFieldCode = (typeof WAREHOUSE_FIELD_CODES)[number];
export type WarehouseFieldError = { code: WarehouseFieldCode } | { text: string };

export type WarehouseFormState = {
  error?: "invalid" | "backend" | "not_found" | "unavailable" | "rate_limited" | "session";
  message?: string;
  fieldErrors?: Partial<Record<WarehouseField, WarehouseFieldError>>;
  values?: WarehouseValues;
  seq?: number;
};

/** Backend limits (`WarehouseDto`): name, street and email 255, country 100. */
const MAX: Partial<Record<WarehouseField, number>> = {
  name: 255,
  country: 100,
  street: 255,
  email: 255,
};

const SAUDI_MOBILE = /^(?:05|5|9665)(\d{8})$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The phone as the backend stores it (`9665` + 8 digits), from what was typed next to the
 * `+966` prefix (`5…`, `05…`, `9665…`; spaces, dashes and a leading `+` / `00` are ignored).
 * Null when it is not a Saudi mobile: the backend accepts nothing else.
 */
export function normalizeWarehousePhone(value: string): string | null {
  const digits = value.replace(/[\s-]/g, "").replace(/^(\+|00)/, "");
  const saudi = SAUDI_MOBILE.exec(digits);
  return saudi ? `9665${saudi[1]}` : null;
}

/** The local part shown next to the `+966` prefix (`9665…` -> `5…`). */
export const localPhone = (phone: string | null) =>
  phone && /^9665\d{8}$/.test(phone) ? phone.slice(3) : (phone ?? "");

export type CheckedWarehouse =
  | { ok: true; body: Record<string, string> }
  | { ok: false; fieldErrors: Partial<Record<WarehouseField, { code: WarehouseFieldCode }>> };

/**
 * The same checks as the backend DTO, and the body sent. Every field is required (adding needs
 * them all; editing sends them all, so none can be emptied).
 */
export function checkWarehouse(values: WarehouseValues): CheckedWarehouse {
  const get = (key: WarehouseField) => (values[key] ?? "").trim();
  const fieldErrors: Partial<Record<WarehouseField, { code: WarehouseFieldCode }>> = {};
  for (const field of WAREHOUSE_FIELDS) {
    const value = get(field);
    const max = MAX[field];
    if (!value) fieldErrors[field] = { code: "required" };
    else if (max && value.length > max) fieldErrors[field] = { code: "too_long" };
  }
  const phone = normalizeWarehousePhone(get("phone"));
  if (!fieldErrors.phone && !phone) fieldErrors.phone = { code: "phone" };
  if (!fieldErrors.email && !EMAIL.test(get("email"))) fieldErrors.email = { code: "email" };
  if (!fieldErrors.cityId && !isUuid(get("cityId"))) fieldErrors.cityId = { code: "city" };
  if (Object.keys(fieldErrors).length > 0 || !phone) return { ok: false, fieldErrors };
  return {
    ok: true,
    body: {
      name: get("name"),
      phone,
      country: get("country"),
      city_id: get("cityId"),
      street: get("street"),
      email: get("email"),
    },
  };
}

/** Values of the dialog from a saved warehouse (empty to add). */
export function warehouseValues(record: WarehouseRecord | null): WarehouseValues {
  if (!record) return {};
  return {
    name: record.name === "-" ? "" : record.name,
    phone: localPhone(record.phone),
    country: record.country ?? "",
    cityId: record.cityId ?? "",
    street: record.street ?? "",
    email: record.email ?? "",
  };
}

export type CityOption = { id: string; name: string };

/** `translatedConfig.cities` -> options (names already in the request language), by name. */
export function cityOptionsOf(data: unknown, locale: string): CityOption[] {
  const rows = Array.isArray(obj(data).cities) ? (obj(data).cities as unknown[]) : [];
  const seen = new Set<string>();
  const options = rows.flatMap((row) => {
    const id = str(obj(row).id);
    const name = cityName(row, locale);
    if (!id || !name || !isUuid(id) || seen.has(id)) return [];
    seen.add(id);
    return [{ id, name }];
  });
  return options.sort((a, b) => a.name.localeCompare(b.name, locale));
}
