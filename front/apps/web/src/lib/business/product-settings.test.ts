import { describe, expect, it } from "vitest";
import {
  LOOKUP_API,
  LOOKUP_COLUMNS,
  brandBody,
  brandImageProblem,
  checkLookup,
  filtersOfLookupHref,
  isLookupKind,
  lookupBody,
  lookupCellText,
  lookupHref,
  lookupPageOf,
  lookupPath,
  lookupQuery,
  lookupValuesOf,
  noLookupFilters,
  parseLookupDialog,
  parseLookupFilters,
  parseLookupNotice,
  pickedImage,
  toLookupRow,
  toggledLookupColumns,
} from "./product-settings";

const ID = "7d3c1f50-6f0e-4a59-9a3b-2d7c1a0e5b11";

/** A brand as the backend's apiRow shows it. */
const backendBrand = (over: Record<string, unknown> = {}) => ({
  id: ID,
  unique_id: "12",
  user_id: "u1",
  name: "الماركة العالمية",
  description: "وصف العلامة",
  image: "images/ERP/Warehouse/ProductBrand/b_20261206120000_ab12.png",
  deleted_at: null,
  ...over,
});

describe("product settings URLs", () => {
  it("has the three lists under the hub, with their backend routes", () => {
    expect(lookupPath("units")).toBe("/business/inventory/products/units");
    expect(lookupPath("categories")).toBe("/business/inventory/products/categories");
    expect(lookupPath("brands")).toBe("/business/inventory/products/brands");
    expect(LOOKUP_API).toEqual({
      units: "/api/v1/business/ERP/Inventory/productUnit",
      categories: "/api/v1/business/ERP/Inventory/productCategory",
      brands: "/api/v1/business/ERP/Inventory/productBrand",
    });
    expect(isLookupKind("brands")).toBe(true);
    expect(isLookupKind("products")).toBe(false);
  });

  it("reads and writes the filters, dialogs and notices", () => {
    const f = parseLookupFilters("units", { search: " كرتون ", hide: "symbol,image,x", page: "3" });
    // A column of another list is dropped.
    expect(f).toEqual({ search: "كرتون", hide: ["symbol"], page: 3 });
    expect(lookupHref("units", f)).toBe(
      "/business/inventory/products/units?search=%D9%83%D8%B1%D8%AA%D9%88%D9%86&hide=symbol&page=3",
    );
    expect(filtersOfLookupHref("units", lookupHref("units", f))).toEqual(f);
    // Another list's href or another site gives no filters.
    expect(filtersOfLookupHref("units", lookupHref("brands", f))).toEqual(noLookupFilters);
    expect(
      filtersOfLookupHref("units", "https://evil.example/business/inventory/products/units"),
    ).toEqual(noLookupFilters);
    expect(parseLookupFilters("brands", { page: "-1", search: "x".repeat(80) })).toEqual({
      search: "x".repeat(50),
      hide: [],
      page: 1,
    });
    expect(lookupHref("brands", noLookupFilters, { dialog: { type: "add" } })).toBe(
      "/business/inventory/products/brands?add=1",
    );
    expect(lookupHref("brands", noLookupFilters, { notice: "created" })).toBe(
      "/business/inventory/products/brands?notice=created",
    );
    expect(lookupHref("categories", noLookupFilters, { dialog: { type: "delete", id: ID } })).toBe(
      `/business/inventory/products/categories?delete=${ID}`,
    );
    expect(parseLookupDialog({ add: "1" })).toEqual({ type: "add" });
    expect(parseLookupDialog({ edit: ID })).toEqual({ type: "edit", id: ID });
    expect(parseLookupDialog({ delete: [ID, "x"] })).toEqual({ type: "delete", id: ID });
    expect(parseLookupDialog({ edit: "nope" })).toBeNull();
    expect(parseLookupNotice({ notice: "updated" })).toBe("updated");
    expect(parseLookupNotice({ notice: "hacked" })).toBeNull();
    expect(lookupQuery({ ...noLookupFilters, search: "#4" })).toBe(
      "page=1&per_page=10&search=%234",
    );
  });

  it("keeps at least one column shown", () => {
    expect(LOOKUP_COLUMNS.categories).toEqual(["number", "name"]);
    expect(toggledLookupColumns("categories", [], "number")).toEqual(["number"]);
    expect(toggledLookupColumns("categories", ["number"], "name")).toEqual(["number"]);
    expect(toggledLookupColumns("categories", ["number"], "number")).toEqual([]);
  });
});

describe("product settings rows", () => {
  it("maps a brand with its image through /media", () => {
    const row = toLookupRow(backendBrand())!;
    expect(row).toEqual({
      id: ID,
      number: "12",
      name: "الماركة العالمية",
      symbol: "",
      description: "وصف العلامة",
      image: "/media/images/ERP/Warehouse/ProductBrand/b_20261206120000_ab12.png",
    });
    expect(lookupCellText(row, "number")).toBe("#12");
    expect(lookupCellText(row, "symbol")).toBe("-");
    expect(toLookupRow(backendBrand({ image: "https://evil.example/x.png" }))?.image).toBeNull();
    expect(toLookupRow(backendBrand({ image: null }))?.image).toBeNull();
    expect(toLookupRow({ name: "no id" })).toBeNull();
  });

  it("maps the backend page", () => {
    const page = lookupPageOf({
      data: [backendBrand(), { id: "", name: "bad" }],
      total: 21,
      current_page: 2,
      last_page: 3,
    });
    expect(page).toMatchObject({ total: 21, page: 2, lastPage: 3 });
    expect(page?.rows).toHaveLength(1);
    expect(lookupPageOf([backendBrand()])).toBeNull();
  });
});

describe("product settings dialogs", () => {
  const empty = lookupValuesOf(null);

  it("checks the backend's required fields", () => {
    expect(checkLookup("units", empty)).toEqual({ name: "required", symbol: "required" });
    expect(checkLookup("categories", { ...empty, name: "  " })).toEqual({ name: "required" });
    // A brand's description is required when it is added, not on an edit.
    expect(checkLookup("brands", { ...empty, name: "Acme" })).toEqual({ description: "required" });
    expect(checkLookup("brands", { ...empty, name: "Acme" }, true)).toEqual({});
    expect(checkLookup("units", { ...empty, name: "x".repeat(256), symbol: "kg" })).toEqual({
      name: "tooLong",
    });
  });

  it("builds the JSON and multipart bodies", () => {
    const values = { name: " كرتون ", symbol: " ctn ", description: " d " };
    expect(lookupBody("units", values)).toEqual({ name: "كرتون", symbol: "ctn" });
    expect(lookupBody("categories", values)).toEqual({ name: "كرتون" });
    const file = new File([new Uint8Array([1, 2, 3])], "logo.png", { type: "image/png" });
    const added = brandBody(values, file, false, false);
    expect(added.get("name")).toBe("كرتون");
    expect(added.get("description")).toBe("d");
    expect((added.get("image") as File).name).toBe("logo.png");
    expect(added.has("remove_image")).toBe(false);
    // The saved image is removed only on an edit without a new image.
    expect(brandBody(values, null, true, true).get("remove_image")).toBe("1");
    expect(brandBody(values, file, true, true).has("remove_image")).toBe(false);
    expect(brandBody(values, null, true, false).has("remove_image")).toBe(false);
  });

  it("counts only a file with content as a picked image", () => {
    const empty = new File([], "", { type: "application/octet-stream" });
    const named = new File([], "undefined", { type: "application/octet-stream" });
    const real = new File([new Uint8Array([1])], "a.png", { type: "image/png" });
    expect(pickedImage(null)).toBeNull();
    expect(pickedImage("text")).toBeNull();
    expect(pickedImage(empty)).toBeNull();
    expect(pickedImage(named)).toBeNull();
    expect(pickedImage(real)).toBe(real);
  });

  it("checks the brand image type and size", () => {
    expect(brandImageProblem({ type: "image/png", size: 1000 })).toBeNull();
    expect(brandImageProblem({ type: "image/svg+xml", size: 1000 })).toBe("file_type");
    expect(brandImageProblem({ type: "image/jpeg", size: 6 * 1024 * 1024 })).toBe("file_size");
  });

  it("fills the edit dialog from the row", () => {
    expect(lookupValuesOf(toLookupRow(backendBrand()))).toEqual({
      name: "الماركة العالمية",
      symbol: "",
      description: "وصف العلامة",
    });
  });
});
