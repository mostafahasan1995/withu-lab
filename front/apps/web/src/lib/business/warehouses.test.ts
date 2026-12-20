import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkWarehouse,
  cityOptionsOf,
  filtersOfWarehousesHref,
  listPageOf,
  localPhone,
  noWarehouseFilters,
  normalizeWarehousePhone,
  parseWarehouseDialog,
  parseWarehouseFilters,
  parseWarehouseTab,
  productsPage,
  toggledWarehouseColumns,
  toWarehouseDetail,
  toWarehouseInvoice,
  toWarehousePurchase,
  toWarehouseRecord,
  warehouseHref,
  warehousesListHref,
  warehousesQuery,
  warehouseValues,
} from "./warehouses";
import { deleteWarehouseAction, saveWarehouseAction } from "./warehouses-actions";
import {
  getCityOptions,
  getWarehouse,
  getWarehouseInvoices,
  getWarehousePurchases,
  getWarehouses,
} from "./warehouses-data";

/** Fake backend: `METHOD path?query` -> `data`, or an HTTP status (with an error body). */
const backend = vi.hoisted(() => {
  const state = {
    routes: {} as Record<string, unknown>,
    errors: {} as Record<string, unknown>,
    calls: [] as { key: string; body?: unknown }[],
  };
  const answer = (key: string, body?: unknown) => {
    state.calls.push({ key, body });
    const hit = state.routes[key];
    if (hit === undefined || typeof hit === "number") {
      const status = typeof hit === "number" ? hit : 500;
      return {
        data: undefined,
        error: state.errors[key] ?? { success: false },
        response: { ok: false, status },
      };
    }
    return {
      data: { success: true, message: "ok", data: hit },
      error: undefined,
      response: { ok: true, status: 200 },
    };
  };
  const client = {
    GET: async (path: string, init: { querySerializer: () => string }) => {
      const query = init.querySerializer();
      return answer(`GET ${query ? `${path}?${query}` : path}`);
    },
    POST: async (path: string, init: { body: unknown }) => answer(`POST ${path}`, init.body),
    PUT: async (path: string, init: { body: unknown }) => answer(`PUT ${path}`, init.body),
    DELETE: async (path: string, init: { params: { path: { id: string } } }) =>
      answer(`DELETE ${path.replace("{id}", init.params.path.id)}`),
  };
  return { state, client, session: { current: null as null | { actor: string } } };
});

vi.mock("@withu/auth", () => ({
  readSession: async () =>
    backend.session.current && { ...backend.session.current, accessToken: "t" },
}));
vi.mock("@/lib/auth", () => ({ api: () => backend.client, sessionConfig: () => ({}) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

const W = "/api/v1/business/ERP/Inventory/wareHouse";
const ID = "5f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CITY = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const backendWarehouse = (over: Record<string, unknown> = {}) => ({
  id: ID,
  unique_id: "000001",
  name: "مستودع حي الملك",
  phone: "966550610408",
  country: "سعودية",
  city_id: CITY,
  city: { id: CITY, name: "الرياض", name_en: "Riyadh" },
  street: "طريق الملك فهد",
  email: "store@example.com",
  products: [{ id: "p1" }],
  products_count: 1,
  ...over,
});
const page = (data: unknown[]) => ({ current_page: 1, data, last_page: 1, total: data.length });

beforeEach(() => {
  backend.state.routes = {};
  backend.state.errors = {};
  backend.state.calls = [];
  backend.session.current = { actor: "business" };
});

describe("warehouse list filters and URLs", () => {
  it("reads the URL and drops anything invalid", () => {
    expect(parseWarehouseFilters({ q: "  حي ", hide: "email,nope,city", page: "2" })).toEqual({
      q: "حي",
      hide: ["city", "email"],
      page: 2,
    });
    expect(parseWarehouseFilters({ page: "-1", q: "x".repeat(150) }).q).toHaveLength(100);
    expect(parseWarehouseFilters({ page: "x" }).page).toBe(1);
  });

  it("opens one dialog by id, and reads the details tab", () => {
    expect(parseWarehouseDialog({ delete: ID, edit: ID })).toEqual({ type: "delete", id: ID });
    expect(parseWarehouseDialog({ edit: ID })).toEqual({ type: "edit", id: ID });
    expect(parseWarehouseDialog({ edit: "1 or 1" })).toBeNull();
    expect(parseWarehouseDialog({ add: "1" })).toEqual({ type: "add" });
    expect(parseWarehouseTab({ tab: "invoices", page: "3", ppage: "2" })).toEqual({
      tab: "invoices",
      page: 3,
      ppage: 2,
    });
    expect(parseWarehouseTab({ tab: "nope" })).toEqual({ tab: "products", page: 1, ppage: 1 });
  });

  it("builds hrefs and reads them back", () => {
    const f = { q: "حي", hide: ["email" as const], page: 2 };
    expect(warehousesListHref(f, { notice: "updated", dialog: { type: "edit", id: ID } })).toBe(
      `/business/inventory/warehouses?q=%D8%AD%D9%8A&hide=email&page=2&notice=updated&edit=${ID}`,
    );
    expect(filtersOfWarehousesHref(warehousesListHref(f))).toEqual(f);
    expect(filtersOfWarehousesHref("https://evil.example/business/inventory/warehouses")).toEqual(
      noWarehouseFilters,
    );
    expect(warehouseHref(ID)).toBe(`/business/inventory/warehouses/${ID}`);
    expect(warehouseHref(ID, "invoices", 2)).toBe(
      `/business/inventory/warehouses/${ID}?tab=invoices&page=2`,
    );
    expect(toggledWarehouseColumns(["email"], "name")).toEqual(["name", "email"]);
    expect(warehousesQuery({ q: "حي", hide: [], page: 3 })).toBe(
      "page=3&per_page=10&search=%D8%AD%D9%8A",
    );
  });
});

describe("warehouse rows", () => {
  it("maps a backend page, the city in the page's language", () => {
    const list = listPageOf(page([backendWarehouse(), { name: "no id" }]), (raw) =>
      toWarehouseRecord(raw, "en"),
    );
    expect(list?.rows).toEqual([
      {
        id: ID,
        number: "000001",
        name: "مستودع حي الملك",
        phone: "966550610408",
        country: "سعودية",
        cityId: CITY,
        city: "Riyadh",
        street: "طريق الملك فهد",
        email: "store@example.com",
        productsCount: 1,
      },
    ]);
    expect(toWarehouseRecord(backendWarehouse(), "ar")?.city).toBe("الرياض");
    expect(listPageOf({ data: "x" }, () => null)).toBeNull();
  });

  it("maps the details with products, and pages them", () => {
    const detail = toWarehouseDetail(
      backendWarehouse({
        products: Array.from({ length: 12 }, (_, i) => ({
          id: `p${i}`,
          name: `منتج ${i}`,
          code: `C${i}`,
          count: 5,
          purchase_price: "2.50",
          selling_price: "4.00",
          for_sale: i % 2 === 0,
          product_category: { name: "مشروبات" },
          product_brand: null,
          product_unit: { name: "حبة" },
        })),
      }),
      "ar",
    );
    expect(detail?.record.productsCount).toBe(12);
    expect(detail?.products[0]).toMatchObject({
      name: "منتج 0",
      category: "مشروبات",
      brand: null,
      unit: "حبة",
      purchasePrice: 2.5,
      forSale: true,
    });
    const second = productsPage(detail!.products, 2);
    expect(second).toMatchObject({ page: 2, lastPage: 2, total: 12 });
    expect(second.rows).toHaveLength(2);
    expect(toWarehouseDetail(null, "ar")).toBeNull();
  });

  it("maps an invoice with its warehouse lines", () => {
    expect(
      toWarehouseInvoice({
        id: "i1",
        unique_id: "000007",
        date: "2026-12-01",
        invoice_type: "simplified",
        status: "paid",
        client_name: "سالم",
        total_including_VAT: "20.00",
        products: [{ item_name: "شاي", quantity: "2.00" }],
      }),
    ).toEqual({
      id: "i1",
      number: "000007",
      date: "2026-12-01",
      type: "simplified",
      status: "paid",
      client: "سالم",
      total: 20,
      items: [{ name: "شاي", quantity: 2 }],
    });
  });

  it("maps a purchase invoice with its warehouse lines", () => {
    expect(
      toWarehousePurchase({
        id: "p1",
        unique_id: "BIL000001",
        invoice_number: "SUP-9",
        release_date: "2026-11-20",
        supplier_name: "مورد الشاي",
        status: "partially_paid",
        total_balance: "57.50",
        products: [{ product_name: "شاي", count: 20 }],
      }),
    ).toEqual({
      id: "p1",
      number: "BIL000001",
      invoiceNumber: "SUP-9",
      date: "2026-11-20",
      supplier: "مورد الشاي",
      status: "partially_paid",
      total: 57.5,
      items: [{ name: "شاي", quantity: 20 }],
    });
    expect(warehouseHref(ID, "invoices", 2, 3)).toBe(
      `/business/inventory/warehouses/${ID}?tab=invoices&page=2&ppage=3`,
    );
  });

  it("lists cities by name, without duplicates or broken rows", () => {
    expect(
      cityOptionsOf(
        {
          cities: [
            { id: CITY, name: "الرياض", name_en: "Riyadh" },
            { id: CITY, name: "الرياض" },
            { id: "x", name: "bad" },
            { id: "1b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", name: "جدة", name_en: "Jeddah" },
          ],
        },
        "en",
      ),
    ).toEqual([
      { id: "1b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", name: "Jeddah" },
      { id: CITY, name: "Riyadh" },
    ]);
  });
});

describe("warehouse form", () => {
  const valid = {
    name: " مستودع الورود ",
    phone: "055 061 0408",
    country: "السعودية",
    cityId: CITY,
    street: "الشارع",
    email: "a@b.co",
  };

  it("normalizes Saudi mobiles like the backend and shows the local part", () => {
    expect(normalizeWarehousePhone("0550610408")).toBe("966550610408");
    expect(normalizeWarehousePhone("+966 55 061 0408")).toBe("966550610408");
    expect(normalizeWarehousePhone("550610408")).toBe("966550610408");
    expect(normalizeWarehousePhone("12345")).toBeNull();
    expect(localPhone("966550610408")).toBe("550610408");
  });

  it("requires every field and checks phone, email and city", () => {
    expect(checkWarehouse({})).toEqual({
      ok: false,
      fieldErrors: {
        name: { code: "required" },
        phone: { code: "required" },
        country: { code: "required" },
        cityId: { code: "required" },
        street: { code: "required" },
        email: { code: "required" },
      },
    });
    expect(
      checkWarehouse({
        ...valid,
        phone: "123",
        email: "x",
        cityId: "riyadh",
        country: "x".repeat(101),
      }),
    ).toEqual({
      ok: false,
      fieldErrors: {
        phone: { code: "phone" },
        email: { code: "email" },
        cityId: { code: "city" },
        country: { code: "too_long" },
      },
    });
    expect(checkWarehouse(valid)).toEqual({
      ok: true,
      body: {
        name: "مستودع الورود",
        phone: "966550610408",
        country: "السعودية",
        city_id: CITY,
        street: "الشارع",
        email: "a@b.co",
      },
    });
  });

  it("fills the edit dialog from a record", () => {
    expect(warehouseValues(toWarehouseRecord(backendWarehouse(), "ar"))).toEqual({
      name: "مستودع حي الملك",
      phone: "550610408",
      country: "سعودية",
      cityId: CITY,
      street: "طريق الملك فهد",
      email: "store@example.com",
    });
    expect(warehouseValues(null)).toEqual({});
  });
});

describe("warehouse reads", () => {
  it("reads one page, the details, the invoices and the cities", async () => {
    backend.state.routes[`GET ${W}?page=1&per_page=10`] = page([backendWarehouse()]);
    backend.state.routes[`GET ${W}/${ID}`] = backendWarehouse();
    backend.state.routes[`GET ${W}/${ID}/invoices?type=sales&page=2&per_page=10`] = page([
      { id: "i1", total_including_VAT: "5.00" },
    ]);
    backend.state.routes[`GET ${W}/${ID}/invoices?type=purchases&page=1&per_page=10`] = page([
      { id: "p1", unique_id: "BIL000001", total_balance: "57.50", products: [] },
    ]);
    backend.state.routes["GET /api/v1/business/translatedConfig"] = {
      cities: [{ id: CITY, name: "الرياض" }],
    };
    const list = await getWarehouses("ar", noWarehouseFilters);
    expect(list.state === "ok" && list.rows[0]?.name).toBe("مستودع حي الملك");
    const one = await getWarehouse("ar", ID);
    expect(one.state === "ok" && one.warehouse.record.id).toBe(ID);
    const invoices = await getWarehouseInvoices("ar", ID, 2);
    expect(invoices.state === "ok" && invoices.rows[0]?.total).toBe(5);
    const purchases = await getWarehousePurchases("ar", ID, 1);
    expect(purchases.state === "ok" && purchases.rows[0]).toMatchObject({
      number: "BIL000001",
      total: 57.5,
    });
    expect(await getCityOptions("ar")).toEqual([{ id: CITY, name: "الرياض" }]);
  });

  it("answers not_found for another owner's warehouse and error when the backend fails", async () => {
    backend.state.routes[`GET ${W}/${ID}`] = null;
    expect(await getWarehouse("ar", ID)).toEqual({ state: "not_found" });
    expect(await getWarehouse("ar", "nope")).toEqual({ state: "not_found" });
    expect(await getWarehouses("ar", noWarehouseFilters)).toEqual({ state: "error" });
    backend.session.current = { actor: "ordinary" };
    expect(await getWarehouseInvoices("ar", ID, 1)).toEqual({ state: "error" });
  });
});

function formOf(values: Record<string, string>): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries({ locale: "ar", ...values })) form.set(k, v);
  return form;
}

describe("warehouse actions", () => {
  const fields = {
    name: "مستودع",
    phone: "550610408",
    country: "السعودية",
    cityId: CITY,
    street: "الشارع",
    email: "a@b.co",
  };

  it("adds with the backend body and comes back to the same list with a notice", async () => {
    backend.state.routes[`POST ${W}`] = { id: ID };
    await expect(
      saveWarehouseAction({}, formOf({ ...fields, back: "/business/inventory/warehouses?q=x" })),
    ).rejects.toThrow("redirect /ar/business/inventory/warehouses?q=x&notice=created");
    expect(backend.state.calls[0]).toEqual({
      key: `POST ${W}`,
      body: {
        name: "مستودع",
        phone: "966550610408",
        country: "السعودية",
        city_id: CITY,
        street: "الشارع",
        email: "a@b.co",
      },
    });
  });

  it("edits with PUT, and keeps the values with the backend's message on a 400", async () => {
    backend.state.routes[`PUT ${W}/${ID}`] = { id: ID };
    await expect(saveWarehouseAction({}, formOf({ ...fields, id: ID }))).rejects.toThrow(
      "redirect /ar/business/inventory/warehouses?notice=updated",
    );
    backend.state.routes[`PUT ${W}/${ID}`] = 400;
    backend.state.errors[`PUT ${W}/${ID}`] = {
      success: false,
      message: "The phone must be unique for this user.",
    };
    const state = await saveWarehouseAction({ seq: 1 }, formOf({ ...fields, id: ID }));
    expect(state).toMatchObject({
      error: "backend",
      message: "The phone must be unique for this user.",
      values: { name: "مستودع" },
      seq: 2,
    });
  });

  it("refuses invalid fields before calling the backend", async () => {
    const state = await saveWarehouseAction({}, formOf({ ...fields, email: "bad" }));
    expect(state.error).toBe("invalid");
    expect(state.fieldErrors).toEqual({ email: { code: "email" } });
    expect(backend.state.calls).toEqual([]);
    expect((await saveWarehouseAction({}, formOf({ ...fields, id: "x" }))).error).toBe("not_found");
    backend.session.current = null;
    expect((await saveWarehouseAction({}, formOf(fields))).error).toBe("session");
  });

  it("deletes the warehouse and says when it failed", async () => {
    backend.state.routes[`DELETE ${W}/${ID}`] = null;
    await expect(deleteWarehouseAction(formOf({ id: ID }))).rejects.toThrow(
      "redirect /ar/business/inventory/warehouses?notice=deleted",
    );
    backend.state.routes[`DELETE ${W}/${ID}`] = 500;
    await expect(deleteWarehouseAction(formOf({ id: ID }))).rejects.toThrow("notice=delete_failed");
    await expect(deleteWarehouseAction(formOf({ id: "x" }))).rejects.toThrow(
      "notice=delete_failed",
    );
  });
});
