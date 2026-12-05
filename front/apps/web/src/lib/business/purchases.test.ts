import { describe, expect, it } from "vitest";
import {
  checkInvoiceDraft,
  draftOfInvoice,
  isEditable,
  parseDeleteDialog,
  emptyDraft,
  emptyLine,
  filtersOfInvoicesHref,
  formatAmount,
  hundredths,
  invoiceBody,
  invoicesHref,
  invoicesPageOf,
  invoicesQuery,
  lineAmounts,
  noInvoiceFilters,
  parentOptionsOf,
  parseAddDialog,
  parseInvoiceDraft,
  parseInvoiceFilters,
  parseInvoiceNotice,
  productOptionsOf,
  taxOptionsOf,
  toInvoiceDetails,
  toggledInvoiceColumns,
  totalsOf,
  type InvoiceDraft,
} from "./purchases";

const SUPPLIER = "0b9f4c2e-1d2a-4f3b-8c5d-6e7f8a9b0c1d";
const PRODUCT = "7d3c1f50-6f0e-4a59-9a3b-2d7c1a0e5b11";
const TERM = "5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d";
const TAX = "11111111-1111-4111-8111-111111111111";
const ACCOUNT = "22222222-2222-4222-8222-222222222222";

/** An invoice as the backend's presentInvoice shows it. */
const backendInvoice = (over: Record<string, unknown> = {}) => ({
  id: "inv-1",
  unique_id: "BIL000012",
  invoice_number: "INV-1",
  supplier_id: SUPPLIER,
  supplier_name: "Gulf Foods",
  release_date: "2026-05-10",
  due_date: "2026-06-10",
  supply_date: null,
  total_discount: "10.00",
  total_taxable: "110.00",
  total_VAT: "16.50",
  total_balance: "126.50",
  remaining_balance: "100.00",
  status: "approved",
  type: "purchase",
  ...over,
});

describe("purchase list URLs", () => {
  it("reads and writes the filters", () => {
    const f = parseInvoiceFilters({ search: "  BIL1 ", hide: "balance,nope", page: "3" });
    expect(f).toEqual({ search: "BIL1", hide: ["balance"], page: 3 });
    expect(invoicesHref("purchases", f)).toBe(
      "/business/accounting/purchases?search=BIL1&hide=balance&page=3",
    );
    expect(invoicesHref("returned", noInvoiceFilters, { add: true })).toBe(
      "/business/accounting/purchases/returned?add=1",
    );
    expect(filtersOfInvoicesHref("purchases", invoicesHref("purchases", f))).toEqual(f);
    expect(filtersOfInvoicesHref("returned", "https://evil.example")).toEqual(noInvoiceFilters);
    expect(parseInvoiceFilters({ page: "-1" }).page).toBe(1);
    expect(parseInvoiceNotice({ notice: "created" })).toBe("created");
    expect(parseInvoiceNotice({ notice: "x" })).toBeNull();
    expect(parseAddDialog({ add: "1" })).toBe(true);
  });

  it("keeps one column shown and sends the search without #", () => {
    const all = ["number", "invoiceNumber", "amount", "balance", "date"] as const;
    expect(toggledInvoiceColumns([...all], "dueDate")).toEqual([...all]);
    expect(toggledInvoiceColumns(["date"], "date")).toEqual([]);
    expect(invoicesQuery({ ...noInvoiceFilters, search: "#BIL000012" })).toBe(
      "page=1&per_page=10&search=BIL000012",
    );
  });

  it("maps a backend page and a plain list", () => {
    const page = invoicesPageOf({
      data: [backendInvoice()],
      total: 11,
      current_page: 2,
      last_page: 2,
    });
    expect(page).toMatchObject({ total: 11, page: 2, lastPage: 2 });
    expect(page?.rows[0]).toMatchObject({
      number: "BIL000012",
      invoiceNumber: "INV-1",
      amount: 126.5,
      balance: 100,
      date: "2026-05-10",
      dueDate: "2026-06-10",
      type: "purchase",
    });
    expect(
      invoicesPageOf([backendInvoice({ type: "returned", parent_invoice_id: "BIL000001" })])
        ?.rows[0],
    ).toMatchObject({ type: "returned", parent: "BIL000001" });
    expect(invoicesPageOf({ nope: 1 })).toBeNull();
  });

  it("reads one invoice with its lines", () => {
    const details = toInvoiceDetails(
      backendInvoice({
        payment_term: { id: TERM, name: "30 days" },
        products: [
          {
            product_id: PRODUCT,
            category_name: "Rice",
            count: 2,
            price_unit: "50.00",
            discount_type: "percent",
            discount_value: "10.00",
            amount_discount_value: "10.00",
            amount_tax: "13.50",
            total: "103.50",
          },
        ],
      }),
    );
    expect(details).toMatchObject({ paymentTerm: "30 days", totalVat: 16.5, totalTaxable: 110 });
    expect(details?.lines[0]).toMatchObject({
      count: 2,
      priceUnit: 50,
      discount: 10,
      vat: 13.5,
      total: 103.5,
    });
  });

  it("lists only purchase invoices with a balance left as originals", () => {
    const page = invoicesPageOf([
      backendInvoice(),
      backendInvoice({ id: "inv-2", unique_id: "BIL000013", remaining_balance: "0.00" }),
    ]);
    expect(parentOptionsOf(page!.rows)).toEqual([
      { id: "BIL000012", label: "BIL000012 - INV-1", supplierId: SUPPLIER, balance: 100 },
    ]);
  });

  it("reads the lookups", () => {
    expect(
      productOptionsOf([
        {
          id: PRODUCT,
          name: "Rice",
          code: "P1",
          purchase_price: "12.50",
          account_tree_id: ACCOUNT,
          tax_id: TAX,
        },
      ]),
    ).toEqual([
      {
        id: PRODUCT,
        label: "P1 - Rice",
        name: "Rice",
        price: "12.50",
        accountId: ACCOUNT,
        taxId: TAX,
      },
    ]);
    expect(taxOptionsOf([{ id: TAX, name: "VAT", value: "15.00" }])).toEqual([
      { id: TAX, label: "VAT", rate: "15.00" },
    ]);
  });
});

describe("edit and delete of a purchase invoice", () => {
  it("is allowed until a payment was made, for purchase invoices only", () => {
    expect(isEditable({ type: "purchase", status: "approved" })).toBe(true);
    expect(isEditable({ type: "purchase", status: "partially_paid" })).toBe(false);
    expect(isEditable({ type: "purchase", status: "paid" })).toBe(false);
    expect(isEditable({ type: "returned", status: null })).toBe(false);
  });

  it("opens the delete dialog from the URL", () => {
    expect(parseDeleteDialog({ delete: PRODUCT })).toBe(PRODUCT);
    expect(parseDeleteDialog({ delete: "x" })).toBeNull();
    expect(invoicesHref("purchases", noInvoiceFilters, { delete: PRODUCT })).toBe(
      `/business/accounting/purchases?delete=${PRODUCT}`,
    );
  });

  it("fills the add page with the saved invoice", () => {
    const details = toInvoiceDetails(
      backendInvoice({
        payment_term_id: TERM,
        supply_date: "2026-05-11",
        products: [
          {
            product_id: PRODUCT,
            category_name: "Rice",
            account_tree_id: ACCOUNT,
            count: 2,
            price_unit: "50.00",
            discount_type: "percent",
            discount_value: "10.00",
            tax_id: TAX,
          },
          { product_id: PRODUCT, count: 1, price_unit: "20.50", discount_value: "0.00" },
        ],
      }),
    )!;
    const draft = draftOfInvoice(details);
    expect(draft).toMatchObject({
      invoiceNumber: "INV-1",
      supplierId: SUPPLIER,
      paymentTermId: TERM,
      releaseDate: "2026-05-10",
      dueDate: "2026-06-10",
      supplyDate: "2026-05-11",
    });
    expect(draft.lines).toEqual([
      {
        productId: PRODUCT,
        categoryName: "Rice",
        accountId: ACCOUNT,
        count: "2",
        priceUnit: "50",
        taxId: TAX,
        discountType: "percent",
        discount: "10",
      },
      {
        productId: PRODUCT,
        categoryName: "",
        accountId: "",
        count: "1",
        priceUnit: "20.50",
        taxId: "",
        discountType: "fixed",
        discount: "",
      },
    ]);
    expect(checkInvoiceDraft(draft, "purchases")).toEqual({});
  });
});

describe("invoice maths (the backend's invoice-totals)", () => {
  it("prices a line like the backend: 2 x 50, 10% off, 15% VAT", () => {
    expect(
      lineAmounts({
        count: "2",
        priceUnit: "50",
        discountType: "percent",
        discount: "10",
        vatRate: "15",
      }),
    ).toEqual({ units: 10000, discount: 1000, taxable: 9000, vat: 1350, total: 10350 });
  });

  it("caps a fixed discount at the line and rounds half up", () => {
    expect(
      lineAmounts({
        count: "1",
        priceUnit: "20",
        discountType: "fixed",
        discount: "25",
        vatRate: "0",
      }),
    ).toMatchObject({ discount: 2000, taxable: 0, total: 0 });
    // 3 x 0.35 = 1.05; 15% = 0.1575 -> 0.16
    expect(
      lineAmounts({
        count: "3",
        priceUnit: "0.35",
        discountType: "fixed",
        discount: "",
        vatRate: "15",
      }).vat,
    ).toBe(16);
  });

  it("sums the lines and formats amounts with halalas", () => {
    const totals = totalsOf([
      lineAmounts({
        count: "2",
        priceUnit: "50",
        discountType: "percent",
        discount: "10",
        vatRate: "15",
      }),
      lineAmounts({
        count: "1",
        priceUnit: "20",
        discountType: "fixed",
        discount: "",
        vatRate: "15",
      }),
    ]);
    expect(totals).toEqual({ discount: 1000, taxable: 11000, vat: 1650, total: 12650 });
    expect(formatAmount(1450, "SAR")).toBe("1,450.00 SAR");
    expect(formatAmount(null, "SAR")).toBe("-");
    expect(hundredths("12.5")).toBe(1250);
    expect(hundredths("1.234")).toBeNull();
    expect(hundredths("-1")).toBeNull();
  });
});

describe("the add page and the returned dialog", () => {
  const draft = (over: Partial<InvoiceDraft> = {}): InvoiceDraft => ({
    ...emptyDraft(),
    invoiceNumber: " INV-9 ",
    supplierId: SUPPLIER,
    paymentTermId: TERM,
    releaseDate: "2026-05-10",
    lines: [
      {
        ...emptyLine(),
        productId: PRODUCT,
        categoryName: "Rice",
        accountId: ACCOUNT,
        count: "2",
        priceUnit: "50",
        taxId: TAX,
        discountType: "percent",
        discount: "10",
      },
    ],
    ...over,
  });

  it("asks for what the backend requires", () => {
    expect(checkInvoiceDraft(draft(), "purchases")).toEqual({});
    expect(checkInvoiceDraft(emptyDraft(), "purchases")).toEqual({
      invoiceNumber: "required",
      supplierId: "required",
      paymentTermId: "required",
      "lines.0.productId": "required",
      "lines.0.count": "required",
      "lines.0.priceUnit": "required",
    });
    expect(checkInvoiceDraft(draft(), "returned")).toEqual({
      parentInvoice: "required",
      accountPaidId: "required",
    });
    const bad = draft({
      dueDate: "10/05/2026",
      lines: [{ ...draft().lines[0]!, count: "1.5", priceUnit: "abc", discount: "120" }],
    });
    expect(checkInvoiceDraft(bad, "purchases")).toEqual({
      dueDate: "date",
      "lines.0.count": "integer",
      "lines.0.priceUnit": "number",
      "lines.0.discount": "percent",
    });
    expect(checkInvoiceDraft(draft({ lines: [] }), "purchases")).toEqual({ lines: "lines" });
  });

  it("builds the backend body with the tax rate of each line", () => {
    const body = invoiceBody(draft(), "purchases", new Map([[TAX, "15.00"]]));
    expect(body).toEqual({
      invoice_number: "INV-9",
      payment_term_id: TERM,
      supplier_id: SUPPLIER,
      release_date: "2026-05-10",
      due_date: null,
      supply_date: null,
      products: [
        {
          product_id: PRODUCT,
          category_name: "Rice",
          account_tree_id: ACCOUNT,
          count: 2,
          price_unit: "50",
          discount_value: "10",
          discount_type: "percent",
          tax_id: TAX,
          VAT_percent: "15.00",
        },
      ],
    });
    const returned = invoiceBody(
      draft({ parentInvoice: "BIL000012", accountPaidId: ACCOUNT }),
      "returned",
      new Map(),
    );
    expect(returned).toMatchObject({ parent_invoice_id: "BIL000012", account_paid_id: ACCOUNT });
    expect((returned.products as Record<string, unknown>[])[0]).toMatchObject({
      VAT_percent: null,
    });
  });

  it("reads a posted draft and nothing else", () => {
    expect(parseInvoiceDraft(JSON.stringify(draft()))).toEqual(draft());
    expect(parseInvoiceDraft("{")).toBeNull();
    expect(parseInvoiceDraft(JSON.stringify({ lines: "x" }))).toBeNull();
    const many = parseInvoiceDraft(
      JSON.stringify({ ...draft(), lines: Array(80).fill(emptyLine()) }),
    );
    expect(many?.lines).toHaveLength(50);
  });
});
