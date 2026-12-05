import { describe, expect, it } from "vitest";
import {
  checkSupplier,
  cleanPhone,
  filtersOfSuppliersHref,
  localMobile,
  noSupplierFilters,
  parseSupplierDialog,
  parseSupplierFilters,
  parseSupplierNotice,
  supplierBody,
  supplierValuesOf,
  suppliersHref,
  suppliersPageOf,
  suppliersQuery,
  toggledSupplierColumns,
  type SupplierValues,
} from "./suppliers";

const ID = "7d3c1f50-6f0e-4a59-9a3b-2d7c1a0e5b11";
const ID2 = "0b9f4c2e-1d2a-4f3b-8c5d-6e7f8a9b0c1d";

/** A supplier as the backend's apiRow shows it. */
const backendSupplier = (over: Record<string, unknown> = {}) => ({
  id: ID,
  unique_id: "4",
  user_id: "u1",
  name: "شادي",
  company_name: "شركة الكمال",
  phone: "966550610409",
  email: "gytega@mailinator.com",
  address: "شارع غياضة",
  payment_method: "cache",
  ...over,
});

describe("supplier list URLs", () => {
  it("reads and writes the filters and dialogs", () => {
    const f = parseSupplierFilters({ search: " شادي ", hide: "email,x", page: "2" });
    expect(f).toEqual({ search: "شادي", hide: ["email"], page: 2 });
    expect(filtersOfSuppliersHref(suppliersHref(f))).toEqual(f);
    expect(filtersOfSuppliersHref("/business/other")).toEqual(noSupplierFilters);
    expect(suppliersHref(noSupplierFilters, { dialog: { type: "delete", ids: [ID, ID2] } })).toBe(
      `/business/accounting/suppliers?delete=${ID}&delete=${ID2}`,
    );
    expect(parseSupplierDialog({ delete: [ID, "nope", ID] })).toEqual({
      type: "delete",
      ids: [ID],
    });
    expect(parseSupplierDialog({ edit: ID })).toEqual({ type: "edit", id: ID });
    expect(parseSupplierDialog({ edit: "x" })).toBeNull();
    expect(parseSupplierDialog({ add: "1" })).toEqual({ type: "add" });
    expect(parseSupplierNotice({ notice: "deleted" })).toBe("deleted");
    expect(suppliersQuery({ ...noSupplierFilters, search: "#4" })).toBe(
      "page=1&per_page=10&search=%234",
    );
    expect(toggledSupplierColumns([], "email")).toEqual(["email"]);
  });

  it("maps the backend page", () => {
    const page = suppliersPageOf({
      data: [backendSupplier(), { nope: 1 }],
      total: 1,
      current_page: 1,
      last_page: 1,
    });
    expect(page?.rows).toEqual([
      {
        id: ID,
        number: "4",
        name: "شادي",
        companyName: "شركة الكمال",
        phone: "966550610409",
        email: "gytega@mailinator.com",
        address: "شارع غياضة",
        paymentMethod: "cache",
      },
    ]);
    expect(suppliersPageOf([])).toBeNull();
  });
});

describe("the supplier dialog", () => {
  const values = (over: Partial<SupplierValues> = {}): SupplierValues => ({
    name: "سليم",
    companyName: "شركة الكمال",
    phone: "55 061 0408",
    email: "gytega@mailinator.com",
    address: "شارع غياضة",
    paymentMethod: "delivery",
    ...over,
  });

  it("starts from the row, with the mobile after +966", () => {
    const row = suppliersPageOf({ data: [backendSupplier()] })!.rows[0]!;
    expect(supplierValuesOf(row)).toMatchObject({ phone: "550610409", paymentMethod: "cache" });
    expect(supplierValuesOf(null).name).toBe("");
    expect(localMobile("966550610409")).toBe("550610409");
    expect(localMobile("0550610409")).toBe("0550610409");
  });

  it("checks every field like the backend", () => {
    expect(checkSupplier(values())).toEqual({});
    expect(
      checkSupplier(values({ name: " ", phone: "12345", email: "nope", paymentMethod: "card" })),
    ).toEqual({
      name: "required",
      phone: "phone",
      email: "email",
      paymentMethod: "required",
    });
    expect(checkSupplier(values({ address: "x".repeat(256) }))).toEqual({ address: "tooLong" });
    expect(checkSupplier(values({ phone: "0550610408" }))).toEqual({});
    expect(checkSupplier(values({ phone: "+966550610408" }))).toEqual({});
    // The edit dialog has no payment method (design 02).
    expect(checkSupplier(values({ paymentMethod: "" }), true)).toEqual({});
    expect(checkSupplier(values({ paymentMethod: "" }))).toEqual({ paymentMethod: "required" });
  });

  it("builds the backend body", () => {
    expect(supplierBody(values({ name: " سليم " }))).toEqual({
      name: "سليم",
      company_name: "شركة الكمال",
      phone: "550610408",
      email: "gytega@mailinator.com",
      address: "شارع غياضة",
      payment_method: "delivery",
    });
    expect(supplierBody(values(), true)).not.toHaveProperty("payment_method");
    expect(cleanPhone("+966 55-061-0408")).toBe("966550610408");
  });
});
