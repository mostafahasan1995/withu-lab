import { describe, expect, it, vi } from "vitest";
import {
  invoicesPageOf,
  noInvoiceFilters,
  toInvoiceDetails,
  type PurchaseLookups,
} from "@/lib/business/purchases";
import { countOf, render } from "@/test/render";
import { InvoiceDetailsView, InvoiceProblem } from "./invoice-details";
import { InvoiceForm } from "./invoice-form";
import { InvoiceDeleteDialog, InvoicesCard, InvoicesNotice, InvoicesToolbar } from "./invoice-list";
import { PageHeader } from "./list-parts";
import { ReturnedDialog } from "./returned-dialog";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/business/purchases-actions", () => ({
  saveInvoiceAction: async () => ({ error: "unavailable" }),
  deleteInvoiceAction: async () => {},
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const SUPPLIER = "0b9f4c2e-1d2a-4f3b-8c5d-6e7f8a9b0c1d";
const PRODUCT = "7d3c1f50-6f0e-4a59-9a3b-2d7c1a0e5b11";
const INVOICE = "5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d";

const backendInvoice = (over: Record<string, unknown> = {}) => ({
  id: INVOICE,
  unique_id: "BIL000010",
  invoice_number: "847",
  supplier_id: SUPPLIER,
  supplier_name: "شادي",
  release_date: "2026-05-10",
  due_date: "2026-05-10",
  total_balance: "10.00",
  remaining_balance: "10.00",
  status: "approved",
  type: "purchase",
  ...over,
});

const list = invoicesPageOf({
  data: [backendInvoice()],
  total: 1,
  current_page: 1,
  last_page: 1,
})!;

const lookups: PurchaseLookups = {
  suppliers: [{ id: SUPPLIER, label: "شادي - شركة الكمال" }],
  products: [
    { id: PRODUCT, label: "P1 - أرز", name: "أرز", price: "10.00", accountId: null, taxId: null },
  ],
  paymentTerms: [{ id: "t1", label: "30 يوم" }],
  taxes: [{ id: "x1", label: "ضريبة القيمة المضافة", rate: "15.00" }],
  accounts: [{ id: "a1", label: "1101 - الصندوق" }],
};

describe("purchase invoices list (design 00-01)", () => {
  it("draws the toolbar, the table and the page links like the design", () => {
    const html = render(
      <>
        <PageHeader title="فواتير المشتريات" />
        <InvoicesToolbar kind="purchases" filters={noInvoiceFilters} rows={list.rows} />
        <InvoicesCard kind="purchases" list={list} filters={noInvoiceFilters} />
      </>,
    );
    for (const text of [
      "الرقم المرجعي",
      "رقم الفاتورة",
      "المبلغ",
      "الرصيد",
      "التاريخ",
      "تاريخ الاستحقاق",
      "اضافة فاتورة",
      "الفواتير المرتجعة",
      "الأعمدة",
      "طباعة",
      "ملف اكسل",
      "نسخ",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("#BIL000010");
    expect(html).toContain("10.00 SAR");
    expect(html).toContain("10/05/2026");
    expect(html).toContain("عرض 1 من أصل 1 فواتير مشتريات");
    expect(html).toContain('href="/business/accounting/purchases/new"');
    expect(html).toContain('href="/business/accounting/purchases/returned"');
    expect(html).toContain(`href="/business/accounting/purchases/${INVOICE}"`);
  });

  it("draws the returned list with the add dialog link and the back crumb", () => {
    const html = render(
      <>
        <PageHeader
          title="الفواتير المرتجعة"
          parent={{ label: "المشتريات", href: "/business/accounting/purchases" }}
        />
        <InvoicesToolbar kind="returned" filters={noInvoiceFilters} rows={[]} />
        <InvoicesCard kind="returned" list={list} filters={noInvoiceFilters} />
      </>,
    );
    expect(html).toContain('href="/business/accounting/purchases/returned?add=1"');
    expect(html).toContain("عرض 1 من أصل 1 الفواتير المرتجعة");
    expect(html).toContain('data-back="true"');
    expect(countOf(html, 'aria-current="page"')).toBeGreaterThan(0);
  });

  it("hides columns, shows empty states and notices", () => {
    const hidden = render(
      <InvoicesCard
        kind="purchases"
        list={list}
        filters={{ ...noInvoiceFilters, hide: ["balance", "date"] }}
      />,
    );
    expect(countOf(hidden, "data-col=")).toBe(4);
    const empty = render(
      <InvoicesCard
        kind="returned"
        list={{ rows: [], total: 0, page: 1, lastPage: 1 }}
        filters={{ ...noInvoiceFilters, search: "x" }}
      />,
    );
    expect(empty).toContain("لا توجد فاتورة مطابقة للبحث");
    expect(
      render(<InvoicesNotice kind="returned" notice="created" filters={noInvoiceFilters} />),
    ).toContain("تمت إضافة الفاتورة المرتجعة.");
  });
});

describe("edit and delete of purchase invoices", () => {
  it("offers edit and delete until a payment was made", () => {
    const paid = invoicesPageOf([backendInvoice({ id: "paid-1", status: "partially_paid" })])!;
    const html = render(
      <InvoicesCard
        kind="purchases"
        list={{ ...list, rows: [...list.rows, ...paid.rows] }}
        filters={noInvoiceFilters}
      />,
    );
    expect(html).toContain("الاجراء");
    expect(html).toContain(`href="/business/accounting/purchases/${INVOICE}/edit"`);
    expect(html).toContain(`href="/business/accounting/purchases?delete=${INVOICE}"`);
    expect(countOf(html, 'data-locked="true"')).toBe(2);
    expect(html).toContain("لا يمكن تعديل أو حذف الفاتورة بعد سداد دفعة عليها.");
    expect(html).not.toContain("/purchases/paid-1/edit");
    // Returned invoices have no menu.
    expect(
      render(<InvoicesCard kind="returned" list={list} filters={noInvoiceFilters} />),
    ).not.toContain("الاجراء");
  });

  it("draws the delete dialog and the notices", () => {
    const html = render(<InvoiceDeleteDialog id={INVOICE} filters={noInvoiceFilters} />);
    expect(html).toContain("هل أنت متأكد من حذف الفاتورة؟");
    expect(html).toContain(`value="${INVOICE}"`);
    const paid = render(
      <InvoicesNotice kind="purchases" notice="delete_paid" filters={noInvoiceFilters} />,
    );
    expect(paid).toContain('role="alert"');
    expect(paid).toContain("لا يمكن حذف الفاتورة بعد سداد دفعة عليها.");
    expect(
      render(<InvoicesNotice kind="purchases" notice="updated" filters={noInvoiceFilters} />),
    ).toContain("تم حفظ تعديلات الفاتورة.");
  });

  it("fills the edit page with the invoice and posts its id", () => {
    const html = render(
      <InvoiceForm
        kind="purchases"
        id={INVOICE}
        initial={{
          invoiceNumber: "847",
          supplierId: SUPPLIER,
          paymentTermId: "t1",
          releaseDate: "2026-05-10",
          dueDate: "",
          supplyDate: "",
          parentInvoice: "",
          accountPaidId: "",
          lines: [
            {
              productId: PRODUCT,
              categoryName: "أرز",
              accountId: "",
              count: "2",
              priceUnit: "10",
              taxId: "x1",
              discountType: "fixed",
              discount: "",
            },
          ],
        }}
        lookups={lookups}
        back="/business/accounting/purchases"
        cancelHref="/business/accounting/purchases"
      />,
    );
    expect(html).toContain(`name="id" value="${INVOICE}"`);
    expect(html).toContain('value="847"');
    // 2 x 10 + 15% VAT.
    expect(html).toContain("23.00 SAR");
  });
});

describe("invoice forms (design 02-03)", () => {
  it("draws the add page: invoice data, one product and the summary", () => {
    const html = render(
      <InvoiceForm
        kind="purchases"
        lookups={lookups}
        back="/business/accounting/purchases"
        cancelHref="/business/accounting/purchases"
      />,
    );
    for (const text of [
      "بيانات الفاتورة",
      "رقم الفاتورة",
      "الجهة",
      "تاريخ الاستحقاق",
      "شروط الدفع",
      "تاريخ الاصدار",
      "تاريخ العرض",
      "المنتجات",
      "اضافة منتج",
      "منتج #1",
      "الصنف",
      "اسم الصنف",
      "الحساب",
      "الكمية",
      "سعر الوحدة",
      "الضريبة",
      "نوع الخصم",
      "الخصم",
      "الملخص",
      "اجمالي الخصم",
      "الاجمالي الخاضع للضريبة",
      "اجمالي ضريبة القيمة المضافة",
      "الاجمالي شامل ضريبة القيمة المضافة",
      "حفظ",
      "إلغاء",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("0.00 SAR");
    expect(html).toContain("شادي - شركة الكمال");
    expect(html).toContain('name="draft"');
    // The design has a delete button on every product, the first one too.
    expect(html).toContain('data-remove-line="0"');
    expect(html).toContain("اختر الجهة");
  });

  it("draws the returned dialog with the original invoice and the total", () => {
    const html = render(
      <ReturnedDialog
        filters={noInvoiceFilters}
        lookups={lookups}
        parents={[{ id: "BIL000010", label: "BIL000010 - 847", supplierId: SUPPLIER, balance: 10 }]}
      />,
    );
    for (const text of ["إضافة فاتورة", "الفاتورة الاصلية", "الاجمالي", "BIL000010 - 847"]) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain("نوع الخصم");
    // The dialog's placeholders are its labels (design 02).
    expect(html).not.toContain("اختر الجهة");
    expect(html).not.toContain("اختر شروط الدفع");
    expect(
      render(<ReturnedDialog filters={noInvoiceFilters} lookups={null} parents={[]} />),
    ).toContain("تعذر تحميل الموردين");
  });
});

describe("invoice details", () => {
  it("shows the data, the lines and the totals", () => {
    const invoice = toInvoiceDetails(
      backendInvoice({
        type: "returned",
        total_discount: "0.00",
        total_taxable: "8.70",
        total_VAT: "1.30",
        payment_term: { name: "30 يوم" },
        products: [
          { product_id: PRODUCT, count: 1, price_unit: "8.70", amount_tax: "1.30", total: "10.00" },
        ],
      }),
    )!;
    const html = render(
      <InvoiceDetailsView
        invoice={invoice}
        parentNumber="BIL000001"
        products={lookups.products}
        accounts={lookups.accounts}
      />,
    );
    for (const text of [
      "#BIL000010",
      "#BIL000001",
      "فاتورة مرتجعة",
      "30 يوم",
      "P1 - أرز",
      "8.70 SAR",
    ]) {
      expect(html).toContain(text);
    }
    expect(render(<InvoiceProblem state="not_found" retryHref="/x" />)).toContain(
      "لم يتم العثور على الفاتورة",
    );
  });
});
