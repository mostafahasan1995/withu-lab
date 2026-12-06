import { mediaSrc } from "@/lib/media";
import { isRow, str } from "./map";
import type { SearchParams } from "./query";
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from "./unit-photos";

/**
 * Product settings ("اعدادات المنتجات", design business-product-settings): a hub with three
 * lists, units ("الوحدات"), categories ("الفئات") and brands ("العلامات التجارية"). Real backend
 * data only (withunew-back src/warehouse/lookups, every row scoped to the signed-in owner):
 * - GET    business/ERP/Inventory/productUnit?search=&page=&per_page=       (name, symbol)
 * - GET    business/ERP/Inventory/productCategory?search=&page=&per_page=   (name)
 * - GET    business/ERP/Inventory/productBrand?search=&page=&per_page=      (name, description,
 *          image)
 *   Laravel page; search: a text field or the readable id (`#12`).
 * - POST   …/productUnit {name, symbol} | …/productCategory {name} | …/productBrand multipart
 *          {name, description, image?} (a brand's description is required when it is added)
 * - PUT    …/:id the same; a brand also takes `remove_image=1` (drops its saved image)
 * - DELETE …/:id soft delete (an unknown or foreign id is ignored). Products that use the row
 *          keep it: the backend does not block the delete.
 * Every choice of a list is a URL search param: `?search=&hide=&page=` and one dialog at a time:
 * `?add=1`, `?edit=<id>` or `?delete=<id>`.
 */

export const LOOKUP_KINDS = ["units", "categories", "brands"] as const;
export type LookupKind = (typeof LOOKUP_KINDS)[number];
export const isLookupKind = (value: unknown): value is LookupKind =>
  (LOOKUP_KINDS as readonly unknown[]).includes(value);

/** The hub (no shared route constant here: the sidebar's routes file only names the hub). */
export const PRODUCT_SETTINGS_PATH = "/business/inventory/products";
export const lookupPath = (kind: LookupKind) => `${PRODUCT_SETTINGS_PATH}/${kind}`;

const INVENTORY_API = "/api/v1/business/ERP/Inventory";
export const LOOKUP_API: Record<LookupKind, string> = {
  units: `${INVENTORY_API}/productUnit`,
  categories: `${INVENTORY_API}/productCategory`,
  brands: `${INVENTORY_API}/productBrand`,
};

export type LookupColumn = "number" | "name" | "symbol" | "image" | "description";
/** Columns of each list, in the design's order (the action column is always shown). */
export const LOOKUP_COLUMNS: Record<LookupKind, readonly LookupColumn[]> = {
  units: ["number", "name", "symbol"],
  categories: ["number", "name"],
  brands: ["number", "image", "name", "description"],
};
const ALL_COLUMNS: readonly LookupColumn[] = ["number", "name", "symbol", "image", "description"];

export type LookupRow = {
  id: string;
  /** `unique_id`, the readable number (`#12`). */
  number: string | null;
  name: string;
  /** Units: the short name ("الاسم المختصر"). */
  symbol: string;
  /** Brands. */
  description: string;
  /** Brands: `/media/…` of the saved image, or null. */
  image: string | null;
};

export type LookupFilters = { search: string | null; hide: LookupColumn[]; page: number };
export type LookupPage = { rows: LookupRow[]; total: number; page: number; lastPage: number };
export type LookupResult = ({ state: "ok" } & LookupPage) | { state: "error" };

export const LOOKUP_NOTICES = ["created", "updated", "deleted"] as const;
export type LookupNotice = (typeof LOOKUP_NOTICES)[number];

export type LookupDialog =
  { type: "add" } | { type: "edit"; id: string } | { type: "delete"; id: string };

export const LOOKUPS_PER_PAGE = 10;
export const LOOKUP_SEARCH_MAX = 50;
const MAX_PAGE = 100_000;
const ID = /^[0-9a-f-]{36}$/i;

export const noLookupFilters: LookupFilters = { search: null, hide: [], page: 1 };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export function parseLookupFilters(kind: LookupKind, params: SearchParams): LookupFilters {
  const search = first(params.search).trim().slice(0, LOOKUP_SEARCH_MAX);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    hide: LOOKUP_COLUMNS[kind].filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseLookupNotice = (params: SearchParams): LookupNotice | null => {
  const notice = first(params.notice);
  return (LOOKUP_NOTICES as readonly string[]).includes(notice) ? (notice as LookupNotice) : null;
};

export function parseLookupDialog(params: SearchParams): LookupDialog | null {
  if (first(params.add) === "1") return { type: "add" };
  const edit = first(params.edit).trim();
  if (ID.test(edit)) return { type: "edit", id: edit };
  const remove = first(params.delete).trim();
  return ID.test(remove) ? { type: "delete", id: remove } : null;
}

export function lookupHref(
  kind: LookupKind,
  f: LookupFilters,
  extra: { notice?: LookupNotice; dialog?: LookupDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "delete") query.set("delete", dialog.id);
  const text = query.toString();
  return text ? `${lookupPath(kind)}?${text}` : lookupPath(kind);
}

/** The list filters of a `back` href sent by a form (anything else: no filters). */
export function filtersOfLookupHref(kind: LookupKind, href: unknown): LookupFilters {
  const path = lookupPath(kind);
  if (typeof href !== "string" || (href !== path && !href.startsWith(`${path}?`))) {
    return noLookupFilters;
  }
  const query = new URLSearchParams(href.slice(path.length + 1));
  return parseLookupFilters(kind, Object.fromEntries(query.entries()));
}

export function toggledLookupColumns(
  kind: LookupKind,
  hide: LookupColumn[],
  column: LookupColumn,
): LookupColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  // At least one column stays.
  return next.length >= LOOKUP_COLUMNS[kind].length ? hide : next;
}

export function lookupQuery(f: LookupFilters): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(LOOKUPS_PER_PAGE));
  if (f.search) query.set("search", f.search);
  return query.toString();
}

export function toLookupRow(raw: unknown): LookupRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    number: str(raw.unique_id),
    name: str(raw.name) ?? "",
    symbol: str(raw.symbol) ?? "",
    description: str(raw.description) ?? "",
    image: mediaSrc(raw.image),
  };
}

export function lookupPageOf(body: unknown): LookupPage | null {
  // `per_page` is always sent, so the backend answers a Laravel page.
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const int = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const rows = body.data.map(toLookupRow).filter((row): row is LookupRow => row !== null);
  return {
    rows,
    total: int(body.total, rows.length),
    page: int(body.current_page, 1),
    lastPage: Math.max(1, int(body.last_page, 1)),
  };
}

/** Text of a cell (the brand image is drawn by the table). */
export function lookupCellText(row: LookupRow, column: LookupColumn): string {
  switch (column) {
    case "number":
      return row.number ? `#${row.number}` : "-";
    case "image":
      return "";
    default:
      return row[column] || "-";
  }
}

export const isLookupColumn = (value: unknown): value is LookupColumn =>
  (ALL_COLUMNS as readonly unknown[]).includes(value);

// ---- the dialogs ----------------------------------------------------------------------------

export type LookupField = "name" | "symbol" | "description";
/** Text fields of each dialog, in the design's order (brands also have the image). */
export const LOOKUP_FIELDS: Record<LookupKind, readonly LookupField[]> = {
  units: ["name", "symbol"],
  categories: ["name"],
  brands: ["name", "description"],
};

export type LookupValues = Record<LookupField, string>;
export type LookupErrorCode = "required" | "tooLong";
export type LookupErrors = Partial<Record<LookupField, LookupErrorCode>>;

/** The backend's longest brand name (`MaxLength(255)`); the inputs use it for every field. */
export const LOOKUP_TEXT_MAX = 255;

export const lookupValuesOf = (row: LookupRow | null): LookupValues => ({
  name: row?.name ?? "",
  symbol: row?.symbol ?? "",
  description: row?.description ?? "",
});

/**
 * The backend's rules: a name always; a unit's short name always; a brand's description when it
 * is added (an edit may leave it empty).
 */
export function checkLookup(kind: LookupKind, v: LookupValues, editing = false): LookupErrors {
  const errors: LookupErrors = {};
  for (const field of LOOKUP_FIELDS[kind]) {
    const value = v[field].trim();
    const required = field !== "description" || !editing;
    if (!value) {
      if (required) errors[field] = "required";
    } else if (field !== "description" && value.length > LOOKUP_TEXT_MAX) {
      errors[field] = "tooLong";
    }
  }
  return errors;
}

/** The JSON body of a unit or category (POST / PUT). */
export function lookupBody(kind: LookupKind, v: LookupValues): Record<string, unknown> {
  return Object.fromEntries(LOOKUP_FIELDS[kind].map((field) => [field, v[field].trim()]));
}

/** The brand's image: the backend takes any image; the page shows JPEG / PNG / WebP up to 5 MB. */
export const BRAND_IMAGE_TYPES = PHOTO_TYPES;
export const BRAND_IMAGE_ACCEPT = PHOTO_TYPES.join(",");
export const BRAND_IMAGE_MAX_BYTES = PHOTO_MAX_BYTES;
export type BrandImageProblem = "file_type" | "file_size";

export function brandImageProblem(file: { type: string; size: number }): BrandImageProblem | null {
  if (!(BRAND_IMAGE_TYPES as readonly string[]).includes(file.type)) return "file_type";
  if (file.size > BRAND_IMAGE_MAX_BYTES) return "file_size";
  return null;
}

/**
 * The brand image of a posted form, or null when none was picked: an empty file input still
 * posts a part (its name and type vary), so only a file with content counts.
 */
export function pickedImage(value: FormDataEntryValue | null): File | null {
  return value instanceof File && value.size > 0 ? value : null;
}

/**
 * The multipart body of a brand: `name`, `description`, the picked `image`, and on an edit
 * `remove_image=1` when the saved image was removed and no new one was picked.
 */
export function brandBody(
  v: LookupValues,
  image: File | null,
  removeImage: boolean,
  editing: boolean,
): FormData {
  const body = new FormData();
  body.append("name", v.name.trim());
  body.append("description", v.description.trim());
  if (image) body.append("image", image, image.name);
  else if (editing && removeImage) body.append("remove_image", "1");
  return body;
}
