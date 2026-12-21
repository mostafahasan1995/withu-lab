import { isRow, num, str } from "./map";
import { inventoryRoutes } from "./routes";
import { isUuid, type SearchParams } from "./query";

/**
 * Stock counts ("الجرد", design A28): the list, the create form and the detail / approve page,
 * all under the inventory ("المخزون") sidebar group. Pure helpers used by the pages, the
 * components and the server actions. Backend (withunew-back, every route scoped to the signed-in
 * owner, `business/ERP/Inventory/stocking`):
 * - GET    stocking                 all of the owner's counts (no `per_page`: a plain array), each
 *          with its warehouse name (search and the status filter are applied here, in memory)
 * - GET    stocking/:id             one count with its product lines (names included); null if not
 *          the owner's
 * - POST   stocking                 multipart: ware_house_id, date, revenue_excess_quantities,
 *          cost_missing_quantities, description, is_draft, file (required) and
 *          products[i][product_id|current_quantity|actual_quantity]; the service prices the lines
 *          at the product's purchase price and books the surplus/shortage journal unless a draft
 * - PATCH  stocking/:id/approve     approves a draft: stock becomes the counted quantity and the
 *          journal is posted (400 if it is already approved)
 * - DELETE stocking/:id             delete the count (and archive its journal)
 * Lookups: GET wareHouse (names), GET product (system quantity + purchase price per warehouse),
 * GET COA/account-tree/index (the two accounts).
 */

export const STOCKING_PATH = inventoryRoutes.stocking;
export const NEW_STOCKING_PATH = `${STOCKING_PATH}/new`;
export const stockingPath = (id: string) => `${STOCKING_PATH}/${encodeURIComponent(id)}`;

export const STOCKING_API = "/api/v1/business/ERP/Inventory/stocking";

export const STOCKING_COLUMNS = ["number", "warehouse", "date", "description", "status"] as const;
export type StockingColumn = (typeof STOCKING_COLUMNS)[number];

export const STOCKING_STATUSES = ["approved", "draft"] as const;
export type StockingStatus = (typeof STOCKING_STATUSES)[number];

export type StockingRow = {
  id: string;
  /** `unique_id`, the readable number (PYT000001). */
  number: string | null;
  warehouseName: string;
  /** `YYYY-MM-DD`. */
  date: string | null;
  description: string;
  isDraft: boolean;
};

export type StockingFilters = {
  search: string | null;
  status: StockingStatus | null;
  hide: StockingColumn[];
  page: number;
};

export const noStockingFilters: StockingFilters = {
  search: null,
  status: null,
  hide: [],
  page: 1,
};

export type StockingPage = {
  rows: StockingRow[];
  total: number;
  page: number;
  lastPage: number;
};
export type StockingResult = ({ state: "ok" } & StockingPage) | { state: "error" };

export const STOCKING_NOTICES = [
  "created",
  "draft",
  "approved",
  "deleted",
  "delete_failed",
  "approve_failed",
] as const;
export type StockingNotice = (typeof STOCKING_NOTICES)[number];

export const STOCKINGS_PER_PAGE = 10;
const MAX_SEARCH = 50;
const MAX_PAGE = 100_000;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

const oneOf = <T extends string>(list: readonly T[], value: string): T | null =>
  (list as readonly string[]).includes(value) ? (value as T) : null;

export function parseStockingFilters(params: SearchParams): StockingFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    status: oneOf(STOCKING_STATUSES, first(params.status)),
    hide: STOCKING_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseStockingNotice = (params: SearchParams): StockingNotice | null =>
  oneOf(STOCKING_NOTICES, first(params.notice));

/** The delete dialog's target (`?delete=<id>`), or null. */
export const parseStockingDelete = (params: SearchParams): string | null => {
  const id = first(params.delete).trim();
  return isUuid(id) ? id : null;
};

export function stockingsHref(
  f: StockingFilters,
  extra: { notice?: StockingNotice; delete?: string } = {},
): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.status) query.set("status", f.status);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  if (extra.delete) query.set("delete", extra.delete);
  const text = query.toString();
  return text ? `${STOCKING_PATH}?${text}` : STOCKING_PATH;
}

/** The list filters of a `back` href sent by a form (anything else: no filters). */
export function filtersOfStockingsHref(href: unknown): StockingFilters {
  if (
    typeof href !== "string" ||
    (href !== STOCKING_PATH && !href.startsWith(`${STOCKING_PATH}?`))
  ) {
    return noStockingFilters;
  }
  const query = new URLSearchParams(href.slice(STOCKING_PATH.length + 1));
  return parseStockingFilters(Object.fromEntries(query.entries()));
}

export function toggledStockingColumns(
  hide: StockingColumn[],
  column: StockingColumn,
): StockingColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return next.length >= STOCKING_COLUMNS.length ? hide : next;
}

const day = (value: unknown) => {
  const text = str(value);
  return text && /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
};

const flag = (value: unknown) => value === true || value === 1 || value === "1";

const readableNumber = (value: unknown): string | null =>
  typeof value === "number" && Number.isFinite(value) ? String(value) : str(value);

export function toStockingRow(raw: unknown): StockingRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    number: readableNumber(raw.unique_id),
    warehouseName: str(raw.ware_house_name) ?? "-",
    date: day(raw.date),
    description: str(raw.description) ?? "",
    isDraft: flag(raw.is_draft),
  };
}

/** The owner's counts (a plain array), filtered and paged in memory (the backend lists them all). */
export function stockingsPageOf(body: unknown, f: StockingFilters): StockingPage {
  const list = Array.isArray(body)
    ? body
    : isRow(body) && Array.isArray(body.data)
      ? body.data
      : [];
  const all = list
    .map(toStockingRow)
    .filter((row): row is StockingRow => row !== null);
  const search = f.search?.toLowerCase().replace(/^#/, "") ?? "";
  const matched = all.filter((row) => {
    if (f.status && (f.status === "draft") !== row.isDraft) return false;
    if (!search) return true;
    return [row.number, row.warehouseName, row.description]
      .some((text) => (text ?? "").toLowerCase().includes(search));
  });
  const lastPage = Math.max(1, Math.ceil(matched.length / STOCKINGS_PER_PAGE));
  const page = Math.min(Math.max(1, f.page), lastPage);
  const start = (page - 1) * STOCKINGS_PER_PAGE;
  return {
    rows: matched.slice(start, start + STOCKINGS_PER_PAGE),
    total: matched.length,
    page,
    lastPage,
  };
}

// ---- one count -------------------------------------------------------------------------------

export type StockingLine = {
  productId: string;
  name: string;
  systemQty: number;
  actualQty: number;
  difference: number;
  price: number;
};

export type StockingDetails = StockingRow & {
  revenueAccountId: string | null;
  costAccountId: string | null;
  excessAmount: number;
  shortageAmount: number;
  file: string | null;
  lines: StockingLine[];
};

export function toStockingDetails(raw: unknown): StockingDetails | null {
  const row = toStockingRow(raw);
  if (!row || !isRow(raw)) return null;
  const lines = Array.isArray(raw.products) ? raw.products.filter(isRow) : [];
  return {
    ...row,
    revenueAccountId: str(raw.revenue_excess_quantities),
    costAccountId: str(raw.cost_missing_quantities),
    excessAmount: num(raw.excess_quantity_amount) ?? 0,
    shortageAmount: num(raw.missing_quantity_amount) ?? 0,
    file: str(raw.file),
    lines: lines.map((line) => {
      const systemQty = num(line.current_quantity) ?? 0;
      const actualQty = num(line.actual_quantity) ?? 0;
      return {
        productId: str(line.product_id) ?? "",
        name: str(line.name) ?? "-",
        systemQty,
        actualQty,
        difference: num(line.difference) ?? actualQty - systemQty,
        price: num(line.price) ?? 0,
      };
    }),
  };
}

// ---- lookups ---------------------------------------------------------------------------------

export type Option = { id: string; label: string };

/** A product of a warehouse, with the quantity the system holds and its purchase price. */
export type StockingProduct = {
  id: string;
  name: string;
  warehouseId: string | null;
  systemQty: number;
  price: number;
};

const listOf = (body: unknown): unknown[] =>
  Array.isArray(body) ? body : isRow(body) && Array.isArray(body.data) ? body.data : [];

export const warehouseOptionsOf = (body: unknown): Option[] =>
  listOf(body).flatMap((raw) => {
    if (!isRow(raw)) return [];
    const id = str(raw.id);
    return id ? [{ id, label: str(raw.name) ?? id }] : [];
  });

export const stockingProductsOf = (body: unknown): StockingProduct[] =>
  listOf(body).flatMap((raw) => {
    if (!isRow(raw)) return [];
    const id = str(raw.id);
    if (!id) return [];
    return [
      {
        id,
        name: str(raw.name) ?? "-",
        warehouseId: str(raw.ware_house_id),
        systemQty: Math.trunc(num(raw.count) ?? 0),
        price: num(raw.purchase_price) ?? 0,
      },
    ];
  });

/** `12` / `12.00` -> "12.00" for the price column and the summary. */
export const money2 = (value: number) =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
