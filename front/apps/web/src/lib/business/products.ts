import { isRow, num, str } from "./map";
import type { SearchParams } from "./query";
import { inventoryRoutes } from "./routes";

/**
 * The owner's products ("المنتجات", QA B18; no design: the look of the product settings lists).
 * Real backend data only (withunew-back src/warehouse/products, every row scoped to the signed-in
 * owner):
 * - GET    business/ERP/Inventory/product?search=&page=&per_page=   Laravel page, newest first;
 *          search: part of the name or code, or the readable id (`#12`); each row with the names
 *          of its units, category, brand and warehouse
 * - GET    …/product/:id      one product (`null`: not the owner's, or deleted)
 * - POST   …/product          JSON, the fields of the dialog below; `product_type: "product"`
 *          (combined products are not made here)
 * - PUT    …/product/:id      the same fields (its `product_type` is kept)
 * - DELETE …/product/:id      soft delete: invoices that used the product keep it
 * The dialog picks from the owner's units, categories and brands (product settings), warehouses,
 * the shared taxes and the chart of accounts. The stock quantity is not typed: purchase and sales
 * invoices move it. Every choice of the list is a URL search param: `?search=&hide=&page=` and one
 * dialog at a time: `?add=1`, `?edit=<id>` or `?delete=<id>`.
 */

export const PRODUCTS_PATH = inventoryRoutes.items;
export const PRODUCTS_API = "/api/v1/business/ERP/Inventory/product";
/** Excel: a GET download and a multipart upload (the owner's own products). */
export const PRODUCTS_EXPORT_API = "/api/v1/business/exportProduct";
export const PRODUCTS_IMPORT_API = "/api/v1/business/importProduct";
/** Same-origin route that streams the export with the owner's bearer (locale added by the caller). */
export const PRODUCTS_EXPORT_PATH = "/business/products/export";

export const PRODUCT_COLUMNS = [
  "number",
  "name",
  "type",
  "warehouse",
  "purchasePrice",
  "sellingPrice",
  "quantity",
  "status",
] as const;
export type ProductColumn = (typeof PRODUCT_COLUMNS)[number];
export const isProductColumn = (value: unknown): value is ProductColumn =>
  (PRODUCT_COLUMNS as readonly unknown[]).includes(value);

export const TAX_TYPES = ["excluded", "included"] as const;
export type TaxType = (typeof TAX_TYPES)[number];

export const PRODUCT_TYPES = ["product", "combined"] as const;
export type ProductTypeValue = (typeof PRODUCT_TYPES)[number];
export const isCombined = (type: string): boolean => type === "combined";

/** One component of a combined product, as read back for the details modal / edit dialog. */
export type ProductComponent = {
  /** The sub product's id (`sub_product_id`). */
  subProductId: string;
  /** The sub product's name (empty when the backend sent no name). */
  subProductName: string;
  /** How many of the sub product go into one combined product. */
  count: number;
};

/** A component row as typed in the form (strings, before validation). */
export type ProductComponentInput = { productId: string; count: string };

export type ProductRow = {
  id: string;
  /** `unique_id`, the readable number (`#12`). */
  number: string | null;
  name: string;
  code: string;
  details: string;
  /** Names of the lookups (null when the row has none, or an older backend sent no names). */
  category: string | null;
  brand: string | null;
  /** The sale unit (`product_unit`), with its short name. */
  unit: string | null;
  /** The purchase unit (`purchase_unit`) name — for the read-only details modal. */
  purchaseUnit: string | null;
  /** The account name (`account_tree`) — for the details modal; null when the backend sent no name. */
  account: string | null;
  /** The tax label (name + rate) — for the details modal; null when the backend sent no name. */
  taxLabel: string | null;
  warehouse: string | null;
  categoryId: string | null;
  brandId: string | null;
  unitId: string | null;
  purchaseUnitId: string | null;
  warehouseId: string | null;
  taxId: string | null;
  accountId: string | null;
  taxType: TaxType;
  purchasePrice: number | null;
  sellingPrice: number | null;
  forSale: boolean;
  /** Stock (`count`), moved by the invoices. */
  quantity: number | null;
  alertQuantity: number | null;
  /** `product` or `combined` (kept as it is on an edit). */
  productType: string;
  /** Components of a combined product (`product_combined`); empty for a simple product. */
  components: ProductComponent[];
};

export type ProductFilters = { search: string | null; hide: ProductColumn[]; page: number };
export type ProductPage = {
  rows: ProductRow[];
  total: number;
  page: number;
  lastPage: number;
  /** Distinct warehouses the owner has (for the card header "N مستودعات"); 0 when unknown. */
  warehousesCount: number;
};
export type ProductResult = ({ state: "ok" } & ProductPage) | { state: "error" };

export const PRODUCT_NOTICES = ["created", "updated", "deleted", "imported"] as const;
export type ProductNotice = (typeof PRODUCT_NOTICES)[number];

export type ProductDialog =
  | { type: "add" }
  | { type: "edit"; id: string }
  | { type: "view"; id: string }
  | { type: "delete"; id: string };

export const PRODUCTS_PER_PAGE = 10;
export const PRODUCT_SEARCH_MAX = 50;
const MAX_PAGE = 100_000;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isProductId = (value: string) => ID.test(value);

export const noProductFilters: ProductFilters = { search: null, hide: [], page: 1 };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export function parseProductFilters(params: SearchParams): ProductFilters {
  const search = first(params.search).trim().slice(0, PRODUCT_SEARCH_MAX);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    hide: PRODUCT_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseProductNotice = (params: SearchParams): ProductNotice | null => {
  const notice = first(params.notice);
  return (PRODUCT_NOTICES as readonly string[]).includes(notice) ? (notice as ProductNotice) : null;
};

export function parseProductDialog(params: SearchParams): ProductDialog | null {
  if (first(params.add) === "1") return { type: "add" };
  const edit = first(params.edit).trim();
  if (ID.test(edit)) return { type: "edit", id: edit };
  const view = first(params.view).trim();
  if (ID.test(view)) return { type: "view", id: view };
  const remove = first(params.delete).trim();
  return ID.test(remove) ? { type: "delete", id: remove } : null;
}

export function productsHref(
  f: ProductFilters,
  extra: { notice?: ProductNotice; dialog?: ProductDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "view") query.set("view", dialog.id);
  if (dialog?.type === "delete") query.set("delete", dialog.id);
  const text = query.toString();
  return text ? `${PRODUCTS_PATH}?${text}` : PRODUCTS_PATH;
}

/** The list filters of a `back` href sent by a form (anything else: no filters). */
export function filtersOfProductsHref(href: unknown): ProductFilters {
  if (
    typeof href !== "string" ||
    (href !== PRODUCTS_PATH && !href.startsWith(`${PRODUCTS_PATH}?`))
  ) {
    return noProductFilters;
  }
  const query = new URLSearchParams(href.slice(PRODUCTS_PATH.length + 1));
  return parseProductFilters(Object.fromEntries(query.entries()));
}

export function toggledProductColumns(
  hide: ProductColumn[],
  column: ProductColumn,
): ProductColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  // At least one column stays.
  return next.length >= PRODUCT_COLUMNS.length
    ? hide
    : PRODUCT_COLUMNS.filter((c) => next.includes(c));
}

export function productsQuery(f: ProductFilters): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(PRODUCTS_PER_PAGE));
  if (f.search) query.set("search", f.search);
  return query.toString();
}

const nameOf = (value: unknown): string | null => (isRow(value) ? str(value.name) : null);

/** `قطعة (pc)`: a unit with its short name. */
const unitNameOf = (value: unknown): string | null => {
  if (!isRow(value)) return null;
  const name = str(value.name);
  const symbol = str(value.symbol);
  return name && symbol && symbol !== name ? `${name} (${symbol})` : (name ?? symbol);
};

/** `ضريبة القيمة المضافة (15%)`: a tax's name with its rate, for the details modal. */
const taxLabelOf = (value: unknown): string | null => {
  if (!isRow(value)) return null;
  const name = str(value.name);
  const rate = num(value.rate ?? value.percentage ?? value.value);
  if (!name) return rate === null ? null : `${rate}%`;
  return rate === null ? name : `${name} (${rate}%)`;
};

const intOf = (value: unknown): number | null => {
  const n = num(value);
  return n === null ? null : Math.trunc(n);
};

/** `product_combined` of the detail DTO -> the components of a combined product. */
const componentsOf = (value: unknown): ProductComponent[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): ProductComponent[] => {
    if (!isRow(raw)) return [];
    const subProductId = str(raw.sub_product_id);
    if (!subProductId) return [];
    const count = intOf(raw.count);
    return [
      {
        subProductId,
        subProductName: nameOf(raw.sub_product) ?? "",
        count: count === null ? 0 : count,
      },
    ];
  });
};

export function toProductRow(raw: unknown): ProductRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const taxType = str(raw.tax_type);
  return {
    id,
    number:
      str(raw.unique_id) ?? (typeof raw.unique_id === "number" ? String(raw.unique_id) : null),
    name: str(raw.name) ?? "",
    code: str(raw.code) ?? "",
    details: typeof raw.details === "string" ? raw.details : "",
    category: nameOf(raw.product_category),
    brand: nameOf(raw.product_brand),
    unit: unitNameOf(raw.product_unit),
    purchaseUnit: unitNameOf(raw.purchase_unit),
    account: nameOf(raw.account_tree),
    taxLabel: taxLabelOf(raw.tax),
    warehouse: nameOf(raw.ware_house),
    categoryId: str(raw.product_category_id),
    brandId: str(raw.product_brand_id),
    unitId: str(raw.product_unit_id),
    purchaseUnitId: str(raw.purchase_unit_id),
    warehouseId: str(raw.ware_house_id),
    taxId: str(raw.tax_id),
    accountId: str(raw.account_tree_id),
    taxType: taxType === "included" ? "included" : "excluded",
    purchasePrice: num(raw.purchase_price),
    sellingPrice: num(raw.selling_price),
    forSale: raw.for_sale === true || raw.for_sale === 1 || raw.for_sale === "1",
    quantity: intOf(raw.count),
    alertQuantity: intOf(raw.alert_quantity),
    productType: str(raw.product_type) ?? "product",
    components: componentsOf(raw.product_combined),
  };
}

export function productPageOf(body: unknown): ProductPage | null {
  // `per_page` is always sent, so the backend answers a Laravel page.
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const int = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const rows = body.data.map(toProductRow).filter((row): row is ProductRow => row !== null);
  return {
    rows,
    total: int(body.total, rows.length),
    page: int(body.current_page, 1),
    lastPage: Math.max(1, int(body.last_page, 1)),
    warehousesCount: 0,
  };
}

// ---- the dialog -----------------------------------------------------------------------------

/** One option of a select (`value` is the backend id). */
export type ProductOption = { value: string; label: string };

/** What the dialog picks from; each list may be empty (the dialog then links to its page). */
export type ProductChoices = {
  units: ProductOption[];
  categories: ProductOption[];
  brands: ProductOption[];
  warehouses: ProductOption[];
  taxes: ProductOption[];
  accounts: ProductOption[];
  /** The owner's other products, to pick the components of a combined product. */
  products: ProductOption[];
};

export const PRODUCT_TEXT_FIELDS = ["name", "code", "details"] as const;
export const PRODUCT_SELECT_FIELDS = [
  "categoryId",
  "brandId",
  "purchaseUnitId",
  "unitId",
  "warehouseId",
  "accountId",
  "taxId",
] as const;
export const PRODUCT_NUMBER_FIELDS = ["purchasePrice", "sellingPrice", "alertQuantity"] as const;

export type ProductTextField = (typeof PRODUCT_TEXT_FIELDS)[number];
export type ProductSelectField = (typeof PRODUCT_SELECT_FIELDS)[number];
export type ProductNumberField = (typeof PRODUCT_NUMBER_FIELDS)[number];
export type ProductField =
  | ProductTextField
  | ProductSelectField
  | ProductNumberField
  | "taxType"
  | "productType"
  | "components";

/** The dialog's values as typed (strings), and the for-sale switch. */
export type ProductValues = Record<
  ProductTextField | ProductSelectField | ProductNumberField,
  string
> & {
  taxType: TaxType;
  forSale: boolean;
  /** Read-only display of the stock (invoices move it); never posted. */
  currentQuantity: string;
  /** `product` or `combined`. */
  productType: ProductTypeValue;
  /** The combined product's components (empty for a simple product). */
  components: ProductComponentInput[];
};

export type ProductErrorCode = "required" | "tooLong" | "number" | "integer" | "choice";
export type ProductErrors = Partial<Record<ProductField, ProductErrorCode>>;

/** The backend's longest name and code (`MaxLength(255)`). */
export const PRODUCT_TEXT_MAX = 255;
/** Prices fit the database (`Decimal(10, 2)`): 8 digits, 2 decimals. */
const PRICE = /^\d{1,8}(\.\d{1,2})?$/;
/** Whole numbers that fit an `Int` column. */
const WHOLE = /^\d{1,9}$/;

const fixed = (value: number | null) => (value === null ? "" : String(value));

export function productValuesOf(row: ProductRow | null): ProductValues {
  return {
    name: row?.name ?? "",
    code: row?.code ?? "",
    details: row?.details ?? "",
    categoryId: row?.categoryId ?? "",
    brandId: row?.brandId ?? "",
    purchaseUnitId: row?.purchaseUnitId ?? "",
    unitId: row?.unitId ?? "",
    warehouseId: row?.warehouseId ?? "",
    accountId: row?.accountId ?? "",
    taxId: row?.taxId ?? "",
    purchasePrice: fixed(row?.purchasePrice ?? null),
    sellingPrice: row && (row.forSale || row.sellingPrice) ? fixed(row.sellingPrice) : "",
    alertQuantity: fixed(row?.alertQuantity ?? null),
    taxType: row?.taxType ?? "excluded",
    forSale: row?.forSale ?? false,
    currentQuantity: fixed(row?.quantity ?? null),
    productType: row?.productType === "combined" ? "combined" : "product",
    components: (row?.components ?? []).map((c) => ({
      productId: c.subProductId,
      count: String(c.count),
    })),
  };
}

/** Parse the JSON of the hidden `components` field (the dynamic combined-product rows). */
export function parseComponents(raw: string): ProductComponentInput[] {
  if (!raw.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item): ProductComponentInput[] => {
      if (typeof item !== "object" || item === null) return [];
      const row = item as Record<string, unknown>;
      return [
        {
          productId: typeof row.productId === "string" ? row.productId : "",
          count:
            typeof row.count === "string"
              ? row.count
              : typeof row.count === "number"
                ? String(row.count)
                : "",
        },
      ];
    });
  } catch {
    return [];
  }
}

/** The values of a posted dialog. */
export function productValuesFrom(form: FormData): ProductValues {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const values = productValuesOf(null);
  for (const field of [
    ...PRODUCT_TEXT_FIELDS,
    ...PRODUCT_SELECT_FIELDS,
    ...PRODUCT_NUMBER_FIELDS,
  ]) {
    values[field] = text(field);
  }
  values.taxType = text("taxType") === "included" ? "included" : "excluded";
  values.forSale = text("forSale") === "1";
  values.productType = text("productType") === "combined" ? "combined" : "product";
  values.components = parseComponents(text("components"));
  return values;
}

/**
 * The backend's rules (`ProductRequest`): a name and a code (255 at most) and details; a unit,
 * a purchase unit, a category, a brand, a warehouse, a tax and an account; a purchase price
 * (>= 0) and an alert quantity (a whole number >= 0); a selling price when the product is for
 * sale. Amounts must fit the database columns.
 */
export function checkProduct(v: ProductValues): ProductErrors {
  const errors: ProductErrors = {};
  for (const field of PRODUCT_TEXT_FIELDS) {
    const value = v[field].trim();
    if (!value) errors[field] = "required";
    else if (field !== "details" && value.length > PRODUCT_TEXT_MAX) errors[field] = "tooLong";
  }
  for (const field of PRODUCT_SELECT_FIELDS) {
    const value = v[field].trim();
    if (!value) errors[field] = "required";
    else if (!ID.test(value)) errors[field] = "choice";
  }
  const price = (field: "purchasePrice" | "sellingPrice", required: boolean) => {
    const value = v[field].trim();
    if (!value) {
      if (required) errors[field] = "required";
    } else if (!PRICE.test(value)) errors[field] = "number";
  };
  price("purchasePrice", true);
  price("sellingPrice", v.forSale);
  const alert = v.alertQuantity.trim();
  if (!alert) errors.alertQuantity = "required";
  else if (!WHOLE.test(alert)) errors.alertQuantity = "integer";
  if (!(TAX_TYPES as readonly string[]).includes(v.taxType)) errors.taxType = "choice";
  // A combined product needs at least one component: a chosen product and a whole count >= 1.
  if (v.productType === "combined") {
    const valid = v.components.filter(
      (c) => ID.test(c.productId.trim()) && WHOLE.test(c.count.trim()) && Number(c.count) >= 1,
    );
    if (!valid.length) errors.components = "required";
  }
  return errors;
}

/**
 * The JSON body of POST / PUT. A product that is not for sale keeps its selling price (it is
 * only sent when typed).
 */
export function productBody(v: ProductValues, productType = "product"): Record<string, unknown> {
  const selling = v.sellingPrice.trim();
  const combined = productType === "combined";
  return {
    name: v.name.trim(),
    code: v.code.trim(),
    details: v.details.trim(),
    product_category_id: v.categoryId,
    product_brand_id: v.brandId,
    purchase_unit_id: v.purchaseUnitId,
    product_unit_id: v.unitId,
    ware_house_id: v.warehouseId,
    account_tree_id: v.accountId,
    tax_id: v.taxId,
    tax_type: v.taxType,
    purchase_price: Number(v.purchasePrice.trim()),
    for_sale: v.forSale,
    ...(selling ? { selling_price: Number(selling) } : {}),
    alert_quantity: Number(v.alertQuantity.trim()),
    product_type: productType,
    // Components are sent for every save of a combined product: on an edit they replace the
    // stored ones. An empty array (when switching back to a simple product) clears them.
    ...(combined || v.components.length
      ? {
          product_combined: combined
            ? v.components
                .filter((c) => c.productId.trim() && c.count.trim())
                .map((c) => ({ sub_product_id: c.productId.trim(), count: Number(c.count) }))
            : [],
        }
      : {}),
  };
}

/** Backend field -> dialog field, for a backend error next to its field. */
export const PRODUCT_BACKEND_FIELDS: Record<string, ProductField> = {
  name: "name",
  code: "code",
  details: "details",
  product_category_id: "categoryId",
  product_brand_id: "brandId",
  purchase_unit_id: "purchaseUnitId",
  product_unit_id: "unitId",
  ware_house_id: "warehouseId",
  account_tree_id: "accountId",
  tax_id: "taxId",
  tax_type: "taxType",
  purchase_price: "purchasePrice",
  selling_price: "sellingPrice",
  alert_quantity: "alertQuantity",
  product_type: "productType",
  product_combined: "components",
};

/** What is missing before a product can be added (the dialog links each to its page). */
export const PRODUCT_NEEDS = ["units", "categories", "brands", "warehouses"] as const;
export type ProductNeed = (typeof PRODUCT_NEEDS)[number];

export const missingChoices = (choices: ProductChoices): ProductNeed[] =>
  PRODUCT_NEEDS.filter((need) => choices[need].length === 0);

/** Whether the stock is at or below the alert level (the "كمية منخفضة" badge). */
export const isLowStock = (row: ProductRow): boolean =>
  row.quantity !== null && row.alertQuantity !== null && row.quantity <= row.alertQuantity;

/**
 * Text of a plain cell (prices with the currency; "-" when there is nothing). The `name`, `type`,
 * `quantity` and `status` columns carry an icon or a badge and are drawn by the table itself.
 */
export function productCellText(row: ProductRow, column: ProductColumn, currency: string): string {
  const money = (value: number | null) =>
    value === null ? "-" : `${amountFormat.format(value)} ${currency}`;
  switch (column) {
    case "number":
      return row.number ? `#${row.number}` : "-";
    case "purchasePrice":
      return money(row.purchasePrice);
    case "sellingPrice":
      return row.forSale ? money(row.sellingPrice) : "-";
    case "quantity":
      return row.quantity === null ? "-" : integerFormat.format(row.quantity);
    case "name":
      return row.name || "-";
    case "warehouse":
      return row.warehouse || "-";
    default:
      return "-";
  }
}

const amountFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const integerFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
