import { describe, expect, it } from "vitest";
import {
  canPay,
  checkInvoice,
  checkPay,
  couponOf,
  customerChoicesOf,
  filtersOfInvoiceHref,
  fixedPriceOf,
  invoiceBackendFields,
  invoiceListHref,
  invoiceQuery,
  invoicesPageOf,
  invoiceTotals,
  invoiceValuesOf,
  noInvoiceFilters,
  parseInvoiceFilters,
  parseInvoiceNotice,
  parsePayDialog,
  payDetailsOf,
  productChoicesOf,
  taxChoicesOf,
  toInvoiceRecord,
  type InvoiceValues,
} from "./e-invoices";

const ID = "8c0f8f2e-6b1d-4f53-9a43-2f0a4c8e9b11";
const TENANT = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const PRODUCT = "5b7e1c3a-2d4f-4e6a-8b9c-0d1e2f3a4b5c";
const TAX = "6c8f2d4b-3e5a-4f7b-9cad-1e2f3a4b5c6d";
/** The form's "today" in these tests; the values' invoice date is that day. */
const TODAY = "2026-11-24";

const backendInvoice = (extra: Record<string, unknown> = {}) => ({
  id: ID,
  unique_id: "PYT000001",
  invoice_type: "tax",
  date: "2026-11-24",
  supply_date: "2026-11-23",
  status: "unpaid",
  client_name: "شادي",
  client_phone: "966562625181",
  client_email: null,
  client_tax_number: "355555555555553",
  partial_payment: "0.00",
  remaining_balance: "10.00",
  discount: "0.00",
  discount_type: "fixed",
  total_discount: "0.00",
  total_taxable: "8.70",
  total_VAT: "1.30",
  total_including_VAT: "10.00",
  insurance_amount: "0.00",
  coupon_code: null,
  products: [
    {
      id: "l1",
      item_name: "ليلة",
      category_name: "غرف",
      quantity: "1.00",
      unit: "ليلة",
      price: "8.70",
      total_price: "8.70",
      final_with_VAT: "10.00",
      tax_percent: "15.00",
      tax_amount: "1.30",
    },
  ],
  ...extra,
});

describe("invoice filters and hrefs", () => {
  it("parses the URL", () => {
    expect(parseInvoiceFilters({})).toEqual(noInvoiceFilters);
    expect(parseInvoiceFilters({ q: " شادي ", hide: "type,x", page: "2" })).toEqual({
      q: "شادي",
      hide: ["type"],
      page: 2,
    });
    expect(parseInvoiceNotice({ notice: "paid" })).toBe("paid");
    expect(parseInvoiceNotice({ notice: "x" })).toBeNull();
    expect(parsePayDialog({ pay: ID })).toBe(ID);
    expect(parsePayDialog({ pay: "1" })).toBeNull();
  });

  it("builds hrefs and the backend query", () => {
    const f = { q: "PYT", hide: ["date" as const], page: 3 };
    expect(invoiceListHref(f, { pay: ID })).toBe(
      `/business/e-invoices?q=PYT&hide=date&page=3&pay=${ID}`,
    );
    expect(filtersOfInvoiceHref(invoiceListHref(f))).toEqual(f);
    expect(filtersOfInvoiceHref("https://evil.example")).toEqual(noInvoiceFilters);
    expect(invoiceQuery({ ...noInvoiceFilters, q: "#PYT1" })).toBe(
      "page=1&per_page=10&search=%23PYT1",
    );
  });
});

describe("invoice records", () => {
  it("maps a backend invoice with its lines", () => {
    const record = toInvoiceRecord(backendInvoice());
    expect(record).toMatchObject({
      id: ID,
      number: "PYT000001",
      type: "tax",
      date: "2026-11-24",
      supplyDate: "2026-11-23",
      status: "unpaid",
      customer: "شادي",
      balance: 10,
      partial: 0,
      total: 10,
      vat: 1.3,
      insurance: 0,
      coupon: null,
    });
    expect(record?.lines[0]).toMatchObject({ name: "ليلة", taxPercent: 15, totalWithVat: 10 });
    expect(canPay(record!)).toBe(true);
    expect(
      canPay(toInvoiceRecord(backendInvoice({ status: "paid", remaining_balance: "0.00" }))!),
    ).toBe(false);
    expect(toInvoiceRecord({})).toBeNull();
    const page = invoicesPageOf({
      data: [backendInvoice()],
      total: 4,
      current_page: 1,
      last_page: 1,
    });
    expect(page).toMatchObject({ total: 4, page: 1, lastPage: 1 });
  });

  it("maps the form's choices", () => {
    expect(
      customerChoicesOf({
        data: [
          { id: TENANT, user_ordinary_id: null, username: "شادي", phone: "9665", tax_number: null },
        ],
      }),
    ).toEqual([{ id: TENANT, accountId: null, name: "شادي", phone: "9665", taxNumber: null }]);
    const products = productChoicesOf([
      { id: PRODUCT, name: "غرفة", selling_price: "100.00", for_sale: true, tax_id: TAX, count: 3 },
      { id: "p2", name: "خدمة", selling_price: "0.00", for_sale: false, tax_id: null, count: 0 },
    ]);
    expect(products[0]).toEqual({
      id: PRODUCT,
      name: "غرفة",
      sellingPrice: 100,
      forSale: true,
      taxId: TAX,
      stock: 3,
    });
    expect(fixedPriceOf(products[0])).toBe(100);
    expect(fixedPriceOf(products[1])).toBeNull();
    expect(taxChoicesOf([{ id: TAX, name: "VAT", value: "15.00" }])).toEqual([
      { id: TAX, name: "VAT", percent: 15 },
    ]);
  });
});

describe("invoice totals (the backend's rule)", () => {
  const lines = [
    { price: 100, quantity: 2, taxPercent: 15 },
    { price: 50, quantity: 1, taxPercent: 15 },
  ];
  it("without a discount", () => {
    expect(invoiceTotals(lines, 0, null)).toEqual({
      discount: 0,
      taxable: 250,
      vat: 37.5,
      total: 287.5,
    });
  });
  it("a percent discount comes off before VAT", () => {
    expect(invoiceTotals(lines, 10, "percent")).toEqual({
      discount: 25,
      taxable: 225,
      vat: 33.75,
      total: 258.75,
    });
  });
  it("a fixed discount comes off the total after VAT", () => {
    expect(invoiceTotals(lines, 20, "fixed")).toEqual({
      discount: 20,
      taxable: 250,
      vat: 37.5,
      total: 267.5,
    });
  });
});

const customers = [{ id: TENANT, accountId: null, name: "شادي", phone: null, taxNumber: null }];
const line = {
  name: "ليلة",
  product: PRODUCT,
  quantity: "2",
  unit: "ليلة",
  price: "100",
  tax: TAX,
  category: "غرف",
};
const values = (extra: Partial<InvoiceValues> = {}): InvoiceValues => ({
  type: "simplified",
  date: "2026-11-24",
  supplyDate: "2026-11-23",
  customer: TENANT,
  hasVat: "1",
  lines: [line],
  ...extra,
});

describe("invoice totals with the owner coupon (the backend's rule)", () => {
  const lines = [
    { price: 100, quantity: 2, taxPercent: 15 },
    { price: 50, quantity: 1, taxPercent: 15 },
  ];
  it("a percent coupon comes off each line before VAT and counts in the discount", () => {
    expect(invoiceTotals(lines, 0, null, { code: "C", type: "percent", value: 10 })).toEqual({
      discount: 25,
      taxable: 225,
      vat: 33.75,
      total: 258.75,
    });
  });
  it("a fixed coupon is split over the lines (never below 0), then the percent discount", () => {
    expect(invoiceTotals(lines, 10, "percent", { code: "C", type: "fixed", value: 120 })).toEqual({
      discount: 124,
      taxable: 126,
      vat: 18.9,
      total: 144.9,
    });
  });
  it("reads the checked coupon", () => {
    expect(couponOf({ code: "SUM10", type_coupon: "percent", value_coupon: "10.00" })).toEqual({
      code: "SUM10",
      type: "percent",
      value: 10,
    });
    expect(couponOf({ code: "X", type_coupon: "other", value_coupon: "1" })).toBeNull();
  });
});

describe("invoice form", () => {
  it("refuses an invoice date before today (the supply date may be earlier)", () => {
    const checked = checkInvoice(
      values({ date: "2026-11-23", supplyDate: "2026-11-01" }),
      customers,
      TODAY,
    );
    expect(checked).toEqual({ ok: false, fieldErrors: { date: { code: "past_date" } } });
    expect(checkInvoice(values({ date: "2026-12-01" }), customers, TODAY).ok).toBe(true);
  });

  it("builds the body without payment lines", () => {
    expect(checkInvoice(values(), customers, TODAY)).toEqual({
      ok: true,
      body: {
        invoice_type: "simplified",
        date: "2026-11-24",
        supply_date: "2026-11-23",
        to: TENANT,
        client_name: "شادي",
        has_vat: true,
        items: [
          {
            product_id: PRODUCT,
            item_name: "ليلة",
            category_name: "غرف",
            quantity: "2",
            unit: "ليلة",
            price: "100",
            tax_id: TAX,
          },
        ],
      },
    });
  });

  it("saves a line without a product (QA B13): no product_id is sent", () => {
    const checked = checkInvoice(values({ lines: [{ ...line, product: "" }] }), customers, TODAY);
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.body.items).toEqual([
      {
        item_name: "ليلة",
        category_name: "غرف",
        quantity: "2",
        unit: "ليلة",
        price: "100",
        tax_id: TAX,
      },
    ]);
    // A product that is not an id is still refused.
    const bad = checkInvoice(values({ lines: [{ ...line, product: "x" }] }), customers, TODAY);
    expect(bad.ok ? null : bad.fieldErrors["line.0.product"]).toEqual({ code: "required" });
  });

  it("sends the options that are on, and no tax without VAT", () => {
    const checked = checkInvoice(
      values({
        type: "tax",
        phone: "0562625181",
        taxNumber: "355555555555553",
        email: "a@b.co",
        hasVat: "0",
        hasDiscount: "1",
        discountType: "percent",
        discount: "10",
        hasInsurance: "1",
        insurance: "75.5",
        hasCoupon: "1",
        coupon: "SUMMER",
        lines: [{ ...line, tax: "" }],
      }),
      customers,
      TODAY,
    );
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.body).toMatchObject({
      client_phone: "966562625181",
      client_tax_number: "355555555555553",
      client_email: "a@b.co",
      has_vat: false,
      discount: "10",
      discount_type: "percent",
      insurance: "75.5",
      coupon_code: "SUMMER",
    });
    expect((checked.body.items as Record<string, unknown>[])[0]).not.toHaveProperty("tax_id");
    // Off options are not sent even with values left in them.
    const off = checkInvoice(
      values({ hasDiscount: "0", discount: "x", hasCoupon: "0", coupon: "y" }),
      customers,
      TODAY,
    );
    expect(off.ok && off.body).not.toHaveProperty("discount");
  });

  it("reports every missing or bad field", () => {
    const checked = checkInvoice(
      {
        type: "tax",
        date: "",
        supplyDate: "2026-13-40",
        customer: "nobody",
        taxNumber: "123",
        hasDiscount: "1",
        discountType: "percent",
        discount: "150",
        hasInsurance: "1",
        insurance: "abc",
        hasCoupon: "1",
        coupon: "",
        lines: [{ quantity: "0", price: "1.234" }],
      },
      customers,
      TODAY,
    );
    expect(checked).toEqual({
      ok: false,
      fieldErrors: {
        date: { code: "required" },
        supplyDate: { code: "date" },
        customer: { code: "required" },
        taxNumber: { code: "tax_number" },
        phone: { code: "required" },
        "line.0.name": { code: "required" },
        "line.0.quantity": { code: "positive" },
        "line.0.unit": { code: "required" },
        "line.0.price": { code: "number" },
        "line.0.category": { code: "required" },
        "line.0.tax": { code: "required" },
        discount: { code: "percent" },
        insurance: { code: "number" },
        coupon: { code: "required" },
      },
    });
  });

  it("reads the posted lines and maps backend errors to them", () => {
    const parsed = invoiceValuesOf([
      ["type", "tax"],
      ["line.1.name", "b"],
      ["line.0.name", "a"],
      ["line.0.evil", "x"],
      ["line.99.name", "too far"],
      ["junk", "x"],
    ]);
    expect(parsed).toEqual({ type: "tax", lines: [{ name: "a" }, { name: "b" }] });
    const map = invoiceBackendFields(2);
    expect(map["items.1.tax_id"]).toBe("line.1.tax");
    expect(map.client_tax_number).toBe("taxNumber");
    expect(map.to).toBe("customer");
  });
});

describe("payment dialog", () => {
  it("reads the payment details", () => {
    expect(
      payDetailsOf({
        0: { entity: "شادي", date: "2026-11-24", remaining_balance: "10.00" },
        accounts: [
          { id: TAX, name: "الصندوق" },
          { id: "", name: "x" },
        ],
      }),
    ).toEqual({ entity: "شادي", balance: 10, accounts: [{ id: TAX, name: "الصندوق" }] });
    expect(payDetailsOf(null)).toBeNull();
  });

  it("checks the amount against the balance", () => {
    expect(checkPay({ account: TAX, date: "2026-11-24", amount: "4.5" }, 10)).toEqual({
      ok: true,
      body: { account_tree_id: TAX, date: "2026-11-24", amount: 4.5 },
    });
    expect(checkPay({ account: "", date: "", amount: "11" }, 10)).toEqual({
      ok: false,
      fieldErrors: {
        account: { code: "required" },
        date: { code: "required" },
        amount: { code: "over" },
      },
    });
    expect(checkPay({ account: TAX, date: "2026-11-24", amount: "0" }, 10)).toMatchObject({
      ok: false,
      fieldErrors: { amount: { code: "positive" } },
    });
  });
});
