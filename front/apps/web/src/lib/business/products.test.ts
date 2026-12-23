import { describe, expect, it } from "vitest";
import {
  PRODUCT_COLUMNS,
  checkProduct,
  filtersOfProductsHref,
  isLowStock,
  missingChoices,
  noProductFilters,
  parseProductDialog,
  parseProductFilters,
  parseProductNotice,
  productBody,
  productCellText,
  productPageOf,
  productValuesFrom,
  productValuesOf,
  productsHref,
  productsQuery,
  toProductRow,
  toggledProductColumns,
  type ProductValues,
} from "./products";

const ID = "5f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const UNIT = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BOX = "7f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CATEGORY = "8f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BRAND = "9f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const WAREHOUSE = "af1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const TAX = "bf1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ACCOUNT = "cf1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

/** A product row as the backend lists it (with the names of its lookups). */
const backendProduct = (over: Record<string, unknown> = {}) => ({
  id: ID,
  unique_id: "12",
  account_tree_id: ACCOUNT,
  name: "مياه معدنية",
  details: "عبوة 330 مل",
  code: "WATER-330",
  count: 24,
  purchase_price: "1.50",
  for_sale: true,
  selling_price: "2.75",
  purchase_unit_id: BOX,
  product_unit_id: UNIT,
  alert_quantity: 5,
  tax_id: TAX,
  tax_type: "included",
  product_type: "product",
  product_brand_id: BRAND,
  product_category_id: CATEGORY,
  ware_house_id: WAREHOUSE,
  product_unit: { id: UNIT, name: "قطعة", symbol: "pc" },
  purchase_unit: { id: BOX, name: "كرتون", symbol: "ctn" },
  product_category: { id: CATEGORY, name: "مشروبات" },
  product_brand: { id: BRAND, name: "نوفا" },
  ware_house: { id: WAREHOUSE, name: "المستودع الرئيسي" },
  ...over,
});

const valid = (over: Partial<ProductValues> = {}): ProductValues => ({
  ...productValuesOf(toProductRow(backendProduct())),
  ...over,
});

describe("products list URL", () => {
  it("parses the search, hidden columns, page, notice and dialog", () => {
    const f = parseProductFilters({ search: "  ماء ", hide: "type,nope,quantity", page: "3" });
    expect(f).toEqual({ search: "ماء", hide: ["type", "quantity"], page: 3 });
    expect(parseProductFilters({ page: "-2", search: "x".repeat(80) })).toMatchObject({
      page: 1,
      search: "x".repeat(50),
    });
    expect(parseProductNotice({ notice: "created" })).toBe("created");
    expect(parseProductNotice({ notice: "hacked" })).toBeNull();
    expect(parseProductDialog({ add: "1" })).toEqual({ type: "add" });
    expect(parseProductDialog({ edit: ID })).toEqual({ type: "edit", id: ID });
    expect(parseProductDialog({ view: ID })).toEqual({ type: "view", id: ID });
    expect(parseProductDialog({ delete: ID })).toEqual({ type: "delete", id: ID });
    expect(parseProductDialog({ edit: "../x" })).toBeNull();
  });

  it("builds the list href and reads it back; anything else is the plain list", () => {
    const f = { search: "ماء", hide: ["type" as const], page: 2 };
    const href = productsHref(f, { notice: "updated", dialog: { type: "edit", id: ID } });
    expect(href).toBe(
      `/business/inventory/items?search=${encodeURIComponent("ماء")}&hide=type&page=2&notice=updated&edit=${ID}`,
    );
    expect(filtersOfProductsHref(productsHref(f))).toEqual(f);
    expect(filtersOfProductsHref("https://evil.example/business/inventory/items")).toEqual(
      noProductFilters,
    );
    expect(productsHref(noProductFilters)).toBe("/business/inventory/items");
    expect(productsQuery({ ...f, page: 4 })).toBe(
      `page=4&per_page=10&search=${encodeURIComponent("ماء")}`,
    );
  });

  it("toggles columns and keeps at least one", () => {
    expect(toggledProductColumns([], "type")).toEqual(["type"]);
    expect(toggledProductColumns(["type", "status"], "type")).toEqual(["status"]);
    const allButName = PRODUCT_COLUMNS.filter((c) => c !== "name");
    expect(toggledProductColumns(allButName, "name")).toEqual(allButName);
  });
});

describe("product rows", () => {
  it("reads a backend row with its lookup names", () => {
    const row = toProductRow(backendProduct());
    expect(row).toMatchObject({
      id: ID,
      number: "12",
      name: "مياه معدنية",
      code: "WATER-330",
      category: "مشروبات",
      brand: "نوفا",
      unit: "قطعة (pc)",
      purchaseUnit: "كرتون (ctn)",
      warehouse: "المستودع الرئيسي",
      purchasePrice: 1.5,
      sellingPrice: 2.75,
      forSale: true,
      quantity: 24,
      alertQuantity: 5,
      taxType: "included",
      productType: "product",
    });
    expect(toProductRow({})).toBeNull();
    // An older backend without the names: "-" in the table, the ids still fill the dialog.
    const bare = toProductRow(backendProduct({ product_category: undefined, product_unit: null }));
    expect(bare).toMatchObject({ category: null, unit: null, categoryId: CATEGORY });
  });

  it("reads a Laravel page", () => {
    const page = productPageOf({
      data: [backendProduct(), { nope: 1 }],
      total: 11,
      current_page: 2,
      last_page: 2,
    });
    expect(page).toMatchObject({ total: 11, page: 2, lastPage: 2 });
    expect(page?.rows).toHaveLength(1);
    expect(productPageOf([])).toBeNull();
  });

  it("writes the plain cells: Latin amounts with the currency, '-' when empty or not for sale", () => {
    const row = toProductRow(backendProduct({ count: 1250 }));
    if (!row) throw new Error("row");
    expect(productCellText(row, "number", "ر.س")).toBe("#12");
    expect(productCellText(row, "purchasePrice", "ر.س")).toBe("1.50 ر.س");
    expect(productCellText(row, "sellingPrice", "SAR")).toBe("2.75 SAR");
    expect(productCellText(row, "quantity", "SAR")).toBe("1,250");
    expect(productCellText(row, "warehouse", "SAR")).toBe("المستودع الرئيسي");
    expect(productCellText({ ...row, forSale: false }, "sellingPrice", "SAR")).toBe("-");
    expect(productCellText({ ...row, warehouse: null }, "warehouse", "SAR")).toBe("-");
    // The stock sits at or below the alert quantity.
    expect(isLowStock({ ...row, quantity: 5, alertQuantity: 5 })).toBe(true);
    expect(isLowStock({ ...row, quantity: 6, alertQuantity: 5 })).toBe(false);
  });
});

describe("product dialog", () => {
  it("fills the dialog from a row, empty for a new product", () => {
    expect(valid()).toMatchObject({
      name: "مياه معدنية",
      categoryId: CATEGORY,
      purchaseUnitId: BOX,
      unitId: UNIT,
      purchasePrice: "1.5",
      sellingPrice: "2.75",
      alertQuantity: "5",
      taxType: "included",
      forSale: true,
    });
    expect(productValuesOf(null)).toMatchObject({ name: "", taxType: "excluded", forSale: false });
  });

  it("checks the backend's rules", () => {
    expect(checkProduct(valid())).toEqual({});
    expect(checkProduct(productValuesOf(null))).toEqual({
      name: "required",
      code: "required",
      details: "required",
      categoryId: "required",
      brandId: "required",
      purchaseUnitId: "required",
      unitId: "required",
      warehouseId: "required",
      accountId: "required",
      taxId: "required",
      purchasePrice: "required",
      alertQuantity: "required",
    });
    expect(
      checkProduct(
        valid({
          name: "x".repeat(256),
          brandId: "not-an-id",
          purchasePrice: "-1",
          sellingPrice: "1.234",
          alertQuantity: "2.5",
        }),
      ),
    ).toEqual({
      name: "tooLong",
      brandId: "choice",
      purchasePrice: "number",
      sellingPrice: "number",
      alertQuantity: "integer",
    });
    // A selling price only when the product is for sale.
    expect(checkProduct(valid({ sellingPrice: "" }))).toEqual({ sellingPrice: "required" });
    expect(checkProduct(valid({ sellingPrice: "", forSale: false }))).toEqual({});
    // Amounts must fit the database (8 digits before the point).
    expect(checkProduct(valid({ purchasePrice: "123456789" }))).toEqual({
      purchasePrice: "number",
    });
  });

  it("reads a posted dialog and builds the backend body", () => {
    const form = new FormData();
    const v = valid({ name: "  مياه  ", sellingPrice: "3" });
    for (const [key, value] of Object.entries(v)) {
      if (typeof value === "string") form.set(key, value);
    }
    form.set("forSale", "1");
    form.set("taxType", "included");
    const read = productValuesFrom(form);
    // currentQuantity is display-only (never posted), so it comes back empty.
    expect(read).toEqual({ ...v, forSale: true, currentQuantity: "" });
    expect(productBody(read)).toEqual({
      name: "مياه",
      code: "WATER-330",
      details: "عبوة 330 مل",
      product_category_id: CATEGORY,
      product_brand_id: BRAND,
      purchase_unit_id: BOX,
      product_unit_id: UNIT,
      ware_house_id: WAREHOUSE,
      account_tree_id: ACCOUNT,
      tax_id: TAX,
      tax_type: "included",
      purchase_price: 1.5,
      for_sale: true,
      selling_price: 3,
      alert_quantity: 5,
      product_type: "product",
    });
    form.delete("forSale");
    form.set("sellingPrice", "");
    form.set("taxType", "anything");
    const off = productValuesFrom(form);
    expect(off).toMatchObject({ forSale: false, taxType: "excluded" });
    const body = productBody(off, "combined");
    expect(body).not.toHaveProperty("selling_price");
    expect(body).toMatchObject({ for_sale: false, product_type: "combined" });
  });

  it("names what is missing before a product can be added", () => {
    const one = [{ value: ID, label: "x" }];
    const choices = {
      units: one,
      categories: [],
      brands: one,
      warehouses: [],
      taxes: one,
      accounts: one,
      products: one,
    };
    expect(missingChoices(choices)).toEqual(["categories", "warehouses"]);
    expect(missingChoices({ ...choices, categories: one, warehouses: one })).toEqual([]);
  });
});
