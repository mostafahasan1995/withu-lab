import { describe, expect, it, vi } from "vitest";
import { noSupplierFilters, suppliersPageOf } from "@/lib/business/suppliers";
import { countOf, render } from "@/test/render";
import { SupplierDialog } from "./supplier-dialog";
import {
  SupplierDeleteDialog,
  SuppliersCard,
  SuppliersNotice,
  SuppliersToolbar,
} from "./suppliers-list";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/business/suppliers-actions", () => ({
  saveSupplierAction: async () => ({ error: "unavailable" }),
  deleteSuppliersAction: async () => {},
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const ID = "7d3c1f50-6f0e-4a59-9a3b-2d7c1a0e5b11";
const ID2 = "0b9f4c2e-1d2a-4f3b-8c5d-6e7f8a9b0c1d";

const list = suppliersPageOf({
  data: [
    {
      id: ID,
      unique_id: "1",
      name: "شادي",
      company_name: "شركة الكمال",
      phone: "966550610409",
      email: "gytega@mailinator.com",
      address: "شارع غياضة",
      payment_method: "cache",
    },
  ],
  total: 1,
  current_page: 1,
  last_page: 1,
})!;

describe("suppliers list (design 00)", () => {
  it("draws the toolbar, the table with checkboxes and row menus, and the pages", () => {
    const html = render(
      <>
        <SuppliersToolbar filters={noSupplierFilters} rows={list.rows} />
        <SuppliersCard list={list} filters={noSupplierFilters} />
      </>,
    );
    for (const text of [
      "المعرف",
      "الاسم",
      "اسم المنشأة",
      "رقم الجوال",
      "البريد الإلكتروني",
      "العنوان",
      "طريقة الدفع",
      "الاجراء",
      "اضافة مورد",
      "#1",
      "شادي",
      "شركة الكمال",
      "966550610409",
      "دفع نقدي",
      "مورد واحد",
      "عرض 1 من أصل 1 الموردين",
      "تعديل",
      "حذف",
      "طباعة",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain('href="/business/accounting/suppliers?add=1"');
    expect(html).toContain(`href="/business/accounting/suppliers?edit=${ID}"`);
    expect(html).toContain(`href="/business/accounting/suppliers?delete=${ID}"`);
    expect(countOf(html, 'data-bulk="true"')).toBe(1);
    expect(html).toContain('data-select-all="true"');
  });

  it("hides columns and shows the empty states", () => {
    const html = render(
      <SuppliersCard list={list} filters={{ ...noSupplierFilters, hide: ["email", "address"] }} />,
    );
    expect(countOf(html, "data-col=")).toBe(5);
    expect(html).not.toContain("gytega@mailinator.com");
    const empty = render(
      <SuppliersCard
        list={{ rows: [], total: 0, page: 1, lastPage: 1 }}
        filters={noSupplierFilters}
      />,
    );
    expect(empty).toContain("لا يوجد موردون بعد");
  });
});

describe("supplier dialogs (design 01-03)", () => {
  it("draws the add dialog with +966 and the payment methods", () => {
    const html = render(<SupplierDialog filters={noSupplierFilters} editing={false} row={null} />);
    expect(html).toContain('name="paymentMethod"');
    expect(html).toContain('placeholder="000 000 0000"');
    // The design's country code menu with +966 as the one choice.
    expect(html).toMatch(
      /<select name="dialCode"[^>]*>\s*<option value="966"[^>]*>\+966<\/option><\/select>/,
    );
    for (const text of [
      "إضافة مورد",
      "يرجى تعبئة المعلومات التالية",
      "+966",
      "اختر طريقة الدفع",
      "دفع نقدي",
      "الدفع عند الاستلام",
      "حفظ",
      "إلغاء",
    ]) {
      expect(html).toContain(text);
    }
  });

  it("draws the edit dialog with the supplier's values", () => {
    const html = render(<SupplierDialog filters={noSupplierFilters} editing row={list.rows[0]!} />);
    expect(html).toContain("تعديل مورد");
    expect(html).toContain('value="550610409"');
    expect(html).toContain('value="شركة الكمال"');
    expect(html).toContain(`value="${ID}"`);
    expect(html).toContain('name="dialCode"');
    // No payment method in the edit dialog (design 02).
    expect(html).not.toContain('name="paymentMethod"');
    expect(html).not.toContain("طريقة الدفع");
    expect(render(<SupplierDialog filters={noSupplierFilters} editing row={null} />)).toContain(
      "لم يتم العثور على المورد",
    );
  });

  it("draws the delete dialog for one or many, and the notices", () => {
    const one = render(<SupplierDeleteDialog ids={[ID]} filters={noSupplierFilters} />);
    expect(one).toContain("هل أنت متأكد من حذف المورد؟");
    expect(one).toContain("لا يمكنك استعادة المورد بعد حذفه!");
    const many = render(<SupplierDeleteDialog ids={[ID, ID2]} filters={noSupplierFilters} />);
    expect(many).toContain("حذف 2 موردين");
    expect(countOf(many, 'name="id"')).toBe(2);
    expect(
      render(<SuppliersNotice notice="delete_failed" filters={noSupplierFilters} />),
    ).toContain('role="alert"');
  });
});
