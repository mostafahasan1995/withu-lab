import { describe, expect, it, vi } from "vitest";
import { BankDialog } from "@/components/business/bank-accounts/bank-dialog";
import {
  BankCard,
  BankDeleteDialog,
  BankNoticeBanner,
  BankToolbar,
} from "@/components/business/bank-accounts/bank-list";
import { banksPageOf, noBankFilters, toBankRecord } from "@/lib/business/bank-accounts";
import {
  invoicesPageOf,
  noInvoiceFilters,
  toInvoiceRecord,
  type InvoicesPage,
} from "@/lib/business/e-invoices";
import { countOf, render } from "@/test/render";
import { InvoiceDetails } from "./invoice-details";
import { InvoiceForm } from "./invoice-form";
import { InvoiceCard, InvoiceNoticeBanner, InvoiceToolbar } from "./invoice-list";
import { PayDialog } from "./pay-dialog";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/business/bank-accounts-actions", () => ({
  saveBankAccountAction: async () => ({}),
  deleteBankAccountAction: async () => {},
}));
vi.mock("@/lib/business/e-invoices-actions", () => ({
  createInvoiceAction: async () => ({}),
  payInvoiceAction: async () => ({}),
  customerEmailAction: async () => null,
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const ID = "8c0f8f2e-6b1d-4f53-9a43-2f0a4c8e9b11";
const ID2 = "9d1f8f2e-6b1d-4f53-9a43-2f0a4c8e9b12";
const CHART = "5b7e1c3a-2d4f-4e6a-8b9c-0d1e2f3a4b5c";
const TENANT = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const PRODUCT = "1b7e1c3a-2d4f-4e6a-8b9c-0d1e2f3a4b5c";
const TAX = "6c8f2d4b-3e5a-4f7b-9cad-1e2f3a4b5c6d";

const bank = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  unique_id: "BN000010",
  bank_name: "بنك الرياض",
  account_name: "شركة معكم لبيوت العطلات",
  account_number: "900375842030004",
  iban_number: "SA9003758420300040000000",
  account_tree_bank: CHART,
  account_tree_network: null,
  ...extra,
});

const invoice = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  unique_id: "PYT000001",
  invoice_type: "tax",
  date: "2026-11-24",
  supply_date: "2026-11-24",
  status: "unpaid",
  client_name: "شادي",
  client_phone: "966562625181",
  client_tax_number: "355555555555553",
  partial_payment: "0.00",
  remaining_balance: "10.00",
  total_discount: "0.00",
  total_taxable: "8.70",
  total_VAT: "1.30",
  total_including_VAT: "10.00",
  products: [
    {
      id: "l1",
      item_name: "ليلة",
      category_name: "غرف",
      quantity: "1.00",
      unit: "ليلة",
      price: "8.70",
      final_with_VAT: "10.00",
      tax_percent: "15.00",
    },
  ],
  ...extra,
});

describe("bank accounts page", () => {
  const list = banksPageOf({
    data: [bank(ID), bank(ID2, { unique_id: "PYT000001" })],
    total: 2,
    current_page: 1,
    last_page: 1,
  })!;

  it("renders the toolbar and the table with the design's columns", () => {
    const toolbar = render(<BankToolbar filters={noBankFilters} />);
    expect(toolbar).toContain('placeholder="البحث"');
    expect(toolbar).toContain("إضافة حساب بنكي");
    expect(toolbar).toContain('href="/business/bank-accounts?add=1"');
    expect(countOf(toolbar, "data-column=")).toBe(4);
    expect(toolbar).toContain('data-column="iban" data-shown="false"');
    const html = render(<BankCard list={list} filters={noBankFilters} />);
    for (const head of ["المعرف", "اسم البنك", "اسم الحساب", "رقم الحساب", "الاجراء"]) {
      expect(html).toContain(head);
    }
    expect(html).not.toContain("رقم الأيبان");
    expect(html).toContain("#BN000010");
    expect(html).toContain("حسابان بنكيان");
    expect(html).toContain(`href="/business/bank-accounts?edit=${ID}"`);
    expect(html).toContain(`href="/business/bank-accounts?delete=${ID}"`);
    expect(html).toContain("عرض 2 من أصل 2 حسابات بنكية");
    expect(html).not.toContain("style=");
  });

  it("shows the empty state and notices", () => {
    const empty = render(
      <BankCard list={{ rows: [], total: 0, page: 1, lastPage: 1 }} filters={noBankFilters} />,
    );
    expect(empty).toContain("لا توجد حسابات بنكية بعد");
    expect(render(<BankNoticeBanner notice="deleted" />)).toContain("تم حذف الحساب البنكي.");
  });

  it("renders the add and edit dialogs with the chart accounts", () => {
    const NETWORK = "7d8f2d4b-3e5a-4f7b-9cad-1e2f3a4b5c6e";
    const options = {
      transfer: [{ id: CHART, label: "01.02.02.01 – النقدية في البنك" }],
      network: [{ id: NETWORK, label: "01.02.01.03 – حساب الشبكة" }],
    };
    const add = render(
      <BankDialog record={null} options={options} closeHref="/business/bank-accounts" />,
    );
    expect(add).toContain("إنشاء حساب بنكي");
    for (const name of [
      "bankName",
      "accountName",
      "accountNumber",
      "iban",
      "transferAccount",
      "networkAccount",
    ]) {
      expect(add).toContain(`name="${name}"`);
    }
    expect(add).toContain("(تحويل)");
    expect(add).toContain("(شبكة)");
    expect(add).toContain("01.02.02.01 – النقدية في البنك");
    // "(شبكة)" lists the card / mada settlement accounts, not the bank accounts.
    expect(add).toMatch(
      /id="bank-networkAccount"[^>]*>(?:(?!<\/select>).)*01\.02\.01\.03 – حساب الشبكة/s,
    );
    expect(add).not.toMatch(/id="bank-transferAccount"[^>]*>(?:(?!<\/select>).)*01\.02\.01\.03/s);
    // As in the design: no "*" after the labels.
    expect(add).not.toContain(">*<");
    const edit = render(
      <BankDialog
        record={toBankRecord(bank(ID))}
        options={options}
        closeHref="/business/bank-accounts"
      />,
    );
    expect(edit).toContain("تعديل حساب بنكي");
    expect(edit).toContain('value="SA9003758420300040000000"');
    expect(edit).toContain(`<input type="hidden" name="id" value="${ID}"/>`);
    expect(edit).toMatch(new RegExp(`<option value="${CHART}" selected="">`));
    expect(edit).not.toContain("style=");
  });

  it("asks before deleting", () => {
    const html = render(<BankDeleteDialog id={ID} filters={noBankFilters} />);
    expect(html).toContain("هل أنت متأكد من حذف الحساب البنكي؟");
    expect(html).toContain(`name="id" value="${ID}"`);
    expect(html).toContain("تأكيد");
  });
});

describe("e-invoices page", () => {
  const list = invoicesPageOf({
    data: [
      invoice(ID),
      invoice(ID2, { status: "paid", remaining_balance: "0.00", partial_payment: "10.00" }),
    ],
    total: 2,
    current_page: 1,
    last_page: 1,
  }) as InvoicesPage;

  it("renders the toolbar, the design's columns and the row menus", () => {
    const toolbar = render(<InvoiceToolbar filters={noInvoiceFilters} />);
    expect(toolbar).toContain("إضافة فاتورة");
    expect(toolbar).toContain('href="/business/e-invoices/new"');
    const html = render(<InvoiceCard list={list} filters={noInvoiceFilters} />);
    for (const head of [
      "الرقم المرجعي",
      "اسم العميل",
      "نوع الفاتورة",
      "التاريخ",
      "الاجمالي شامل ضريبة القيمة المضافة",
      "الرصيد",
      "الدفع الجزئي",
      "الحالة",
      "الاجراء",
    ]) {
      expect(html).toContain(head);
    }
    expect(html).toContain("10.00 SAR");
    expect(html).toContain("غير مدفوعة");
    expect(html).toContain("مدفوعة");
    expect(html).toContain(`href="/business/e-invoices/${ID}"`);
    // Only an invoice with something left to pay offers "record a payment".
    expect(html).toContain(`href="/business/e-invoices?pay=${ID}"`);
    expect(html).not.toContain(`href="/business/e-invoices?pay=${ID2}"`);
    expect(html).toContain("عرض 2 من أصل 2 فواتير");
    expect(html).not.toContain("style=");
    expect(render(<InvoiceNoticeBanner notice="paid" />)).toContain("تم تسجيل الدفعة.");
  });

  it("renders the payment dialog with the balance and accounts", () => {
    const html = render(
      <PayDialog
        id={ID}
        number="PYT000001"
        details={{ entity: "شادي", balance: 10, accounts: [{ id: CHART, name: "الصندوق" }] }}
        today="2026-12-05"
        closeHref="/business/e-invoices"
      />,
    );
    expect(html).toContain("تسجيل دفعة");
    expect(html).toContain("#PYT000001");
    expect(html).toContain("10.00 SAR");
    expect(html).toContain('value="2026-12-05"');
    expect(html).toContain('value="10.00"');
    expect(html).toMatch(new RegExp(`<option value="${CHART}" selected="">`));
    expect(html).not.toContain("style=");
  });

  it("renders the details page", () => {
    const html = render(<InvoiceDetails invoice={toInvoiceRecord(invoice(ID))!} />);
    expect(html).toContain("#PYT000001");
    expect(html).toContain("ضريبية");
    expect(html).toContain("ليلة");
    expect(html).toContain("15%");
    expect(html).toContain("الملخص");
    expect(html).toContain(`href="/business/e-invoices?pay=${ID}"`);
  });

  it("renders the add form: sections, one line, options and the summary", () => {
    const html = render(
      <InvoiceForm
        customers={[
          { id: TENANT, accountId: null, name: "تعميد", phone: "966562625181", taxNumber: null },
        ]}
        products={[
          { id: PRODUCT, name: "غرفة", sellingPrice: 100, forSale: true, taxId: TAX, stock: 5 },
        ]}
        taxes={[{ id: TAX, name: "VAT", percent: 15 }]}
        today="2026-12-05"
      />,
    );
    for (const text of [
      "المعلومات",
      "نوع الفاتورة",
      "تاريخ الفاتورة",
      "اسم العميل",
      "رقم الجوال",
      "الرقم الضريبي",
      "بنود الفاتورة",
      "اضافة منتج",
      "بند #1",
      "خيارات اضافية",
      "هل يوجد خصم ؟",
      "هل يوجد تأمين ؟",
      "هل يوجد ضريبة القيمة المضافة ؟",
      "هل يوجد كوبون ؟",
      "تفاصيل بيانات العميل",
      "الملخص",
      "اجمالي الخصم",
      "الاجمالي الخاضع للضريبة",
      "اجمالي ضريبة القيمة المضافة",
      "انشاء فاتورة",
    ]) {
      expect(html).toContain(text);
    }
    for (const name of [
      "line.0.name",
      "line.0.product",
      "line.0.quantity",
      "line.0.unit",
      "line.0.price",
      "line.0.tax",
      "line.0.category",
    ]) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('<input type="hidden" name="hasVat" value="1"/>');
    // The line's category (the backend's category name) no longer reads as a second "اسم البند",
    // the supply date is named, and the product is optional (QA B13).
    expect(html).toMatch(/<label for="line\.0\.category"[^>]*>تصنيف البند/);
    expect(html).toMatch(/<label for="supplyDate"[^>]*>تاريخ التوريد/);
    expect(html).toMatch(/<label for="line\.0\.product"[^>]*>المنتج \(اختياري\)<\/label>/);
    expect(html).toContain('min="2026-12-05"');
    expect(html).not.toContain(">*<");
    expect(html).toContain('<input type="hidden" name="hasDiscount" value="0"/>');
    expect(html).toContain('value="2026-12-05"');
    expect(html).toContain("0.00 SAR");
    expect(html).not.toContain("style=");
  });
});
