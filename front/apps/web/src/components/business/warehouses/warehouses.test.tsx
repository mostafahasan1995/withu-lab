import { describe, expect, it, vi } from "vitest";
import {
  listPageOf,
  noWarehouseFilters,
  toWarehouseDetail,
  toWarehouseRecord,
} from "@/lib/business/warehouses";
import { countOf, render } from "@/test/render";
import {
  WarehouseInfo,
  WarehouseInvoices,
  WarehouseProducts,
  WarehouseTabs,
} from "./warehouse-details";
import { WarehouseDialog } from "./warehouse-dialog";
import {
  WarehouseDeleteDialog,
  WarehousesCard,
  WarehousesNotice,
  WarehousesToolbar,
} from "./warehouses-list";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/warehouses-actions", () => ({
  saveWarehouseAction: async () => ({}),
  deleteWarehouseAction: async () => {},
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const ID = "5f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ID2 = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CITY = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const row = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  unique_id: "PYT000001",
  name: "مستودع حي الملك",
  phone: "966550610408",
  country: "سعودية",
  city_id: CITY,
  city: { id: CITY, name: "الرياض", name_en: "Riyadh" },
  street: "طريق الملك فهد",
  email: "fyjafiwisa@mailinator.com",
  products_count: 1,
  ...over,
});
const list = listPageOf({ data: [row(ID), row(ID2, { unique_id: "BN000010" })], total: 2 }, (r) =>
  toWarehouseRecord(r, "ar"),
)!;

describe("warehouses list (design 00)", () => {
  it("renders search, columns and add", () => {
    const html = render(<WarehousesToolbar filters={{ ...noWarehouseFilters, hide: ["email"] }} />);
    expect(html).toContain('name="q"');
    expect(html).toContain('placeholder="البحث"');
    expect(html).toContain('<input type="hidden" name="hide" value="email"/>');
    expect(countOf(html, "data-column=")).toBe(8);
    expect(html).toContain('data-column="email" data-shown="false"');
    expect(html).toContain("اضافة مستودع");
    expect(html).toContain('href="/business/inventory/warehouses?hide=email&amp;add=1"');
    expect(html).not.toContain("style=");
  });

  it("renders the design's columns, the row buttons and the row menu", () => {
    const html = render(<WarehousesCard list={list} filters={noWarehouseFilters} />);
    for (const head of [
      "المعرف",
      "الاسم",
      "رقم الجوال",
      "الدولة",
      "المدينة",
      "البريد الإلكتروني",
      "عدد المنتجات",
      "المنتجات",
      "الفواتير",
      "الاجراء",
    ]) {
      expect(html).toContain(head);
    }
    expect(countOf(html, "data-warehouse-row=")).toBe(2);
    expect(html).toContain("#PYT000001");
    expect(html).toContain("966550610408");
    expect(html).toContain("الرياض");
    expect(html).toContain(`href="/business/inventory/warehouses/${ID}"`);
    expect(html).toContain(`href="/business/inventory/warehouses/${ID}?tab=invoices"`);
    expect(html).toContain(`href="/business/inventory/warehouses?edit=${ID}"`);
    expect(html).toContain(`href="/business/inventory/warehouses?delete=${ID2}"`);
    expect(html).toContain("تفاصيل");
    expect(html).toContain("مستودعان");
    expect(html).toContain("عرض 2 من أصل 2 المستودعات");
    expect(html).not.toContain("style=");
  });

  it("hides columns and shows the empty states", () => {
    const html = render(
      <WarehousesCard
        list={list}
        filters={{ ...noWarehouseFilters, hide: ["phone", "invoices"] }}
      />,
    );
    expect(html).not.toContain('data-col="phone"');
    expect(html).not.toContain('data-row-link="invoices"');
    const empty = { rows: [], total: 0, page: 1, lastPage: 1 };
    expect(render(<WarehousesCard list={empty} filters={noWarehouseFilters} />)).toContain(
      "لا توجد مستودعات بعد",
    );
    const filtered = render(
      <WarehousesCard list={empty} filters={{ ...noWarehouseFilters, q: "x" }} />,
    );
    expect(filtered).toContain("لا توجد نتائج");
    expect(filtered).toContain("مسح البحث");
  });

  it("renders the add dialog with every design field and the city list", () => {
    const html = render(
      <WarehouseDialog
        filters={noWarehouseFilters}
        record={null}
        cities={[{ id: CITY, name: "الرياض" }]}
      />,
    );
    expect(html).toContain("اضافة مستودع");
    expect(html).toContain("يرجى تعبئة المعلومات التالية لإضافة مستودع إلى النظام.");
    for (const name of ["name", "phone", "country", "cityId", "street", "email"]) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain("+966");
    expect(html).toContain("اختر المدينة");
    expect(html).toContain(`<option value="${CITY}">الرياض</option>`);
    expect(html).toContain("حفظ");
    expect(html).toContain("إلغاء");
    expect(html).not.toContain('name="id"');
    expect(html).not.toContain("style=");
  });

  it("fills the edit dialog from the record", () => {
    const html = render(
      <WarehouseDialog filters={noWarehouseFilters} record={list.rows[0]!} cities={[]} />,
    );
    expect(html).toContain("تعديل مستودع");
    expect(html).toContain("تعديل بيانات المستودع");
    expect(html).toContain(`name="id" value="${ID}"`);
    expect(html).toContain('value="550610408"');
    expect(html).toContain('value="مستودع حي الملك"');
    // The saved city stays selectable when the list misses it.
    expect(html).toContain(`<option value="${CITY}" selected="">المدينة الحالية</option>`);
  });

  it("asks before deleting (design 03) and shows notices", () => {
    const html = render(
      <WarehouseDeleteDialog id={ID} filters={{ ...noWarehouseFilters, q: "x" }} />,
    );
    expect(html).toContain("هل أنت متأكد من حذف المستودع؟");
    expect(html).toContain("لا يمكنك استعادة المستودع بعد حذفه!");
    expect(html).toContain(`name="id" value="${ID}"`);
    expect(html).toContain('name="back" value="/business/inventory/warehouses?q=x"');
    expect(render(<WarehousesNotice notice="created" />)).toContain("تمت إضافة المستودع.");
    expect(render(<WarehousesNotice notice="delete_failed" />)).toContain('role="alert"');
  });
});

describe("warehouse details", () => {
  const detail = toWarehouseDetail(
    row(ID, {
      products: [
        {
          id: "p1",
          unique_id: "000003",
          name: "شاي",
          code: "T1",
          count: 7,
          purchase_price: "2.50",
          selling_price: "4.00",
          for_sale: true,
          product_category: { name: "مشروبات" },
          product_unit: { name: "حبة" },
        },
      ],
    }),
    "ar",
  )!;

  it("shows the details with edit / delete links and the products", () => {
    const info = render(<WarehouseInfo warehouse={detail} />);
    expect(info).toContain("مستودع حي الملك");
    expect(info).toContain("fyjafiwisa@mailinator.com");
    expect(info).toContain("سعودية - الرياض - طريق الملك فهد");
    expect(info).toContain(`href="/business/inventory/warehouses?edit=${ID}"`);
    expect(info).toContain(`href="/business/inventory/warehouses?delete=${ID}"`);
    const tabs = render(<WarehouseTabs id={ID} tab="products" />);
    expect(tabs).toMatch(/aria-current="page"[^>]*data-tab="products"/);
    const products = render(<WarehouseProducts warehouse={detail} page={1} />);
    for (const text of ["شاي", "T1", "مشروبات", "حبة", "2.5", "4"]) {
      expect(products).toContain(text);
    }
    expect(products).toContain("منتج واحد");
    expect(products).not.toContain("data-add-product");
    // No products yet: the empty tab links to the products page (QA B18).
    const empty = render(<WarehouseProducts warehouse={{ ...detail, products: [] }} page={1} />);
    expect(empty).toContain("لا توجد منتجات في هذا المستودع");
    expect(empty).toContain('href="/business/inventory/items?add=1"');
    expect(empty).toContain("أضف منتجًا");
  });

  it("lists the sales and purchase invoices with this warehouse's lines, each labelled", () => {
    const okPage = <Row,>(rows: Row[]) => ({
      state: "ok" as const,
      rows,
      total: rows.length,
      page: 1,
      lastPage: 1,
    });
    const html = render(
      <WarehouseInvoices
        id={ID}
        page={1}
        ppage={1}
        sales={okPage([
          {
            id: "i1",
            number: "INV77",
            date: "2026-12-01",
            type: "simplified" as const,
            status: "paid" as const,
            client: "سالم",
            total: 20,
            items: [{ name: "شاي", quantity: 2 }],
          },
        ])}
        purchases={okPage([
          {
            id: "p1",
            number: "BIL000001",
            invoiceNumber: "SUP-9",
            date: "2026-11-20",
            supplier: "مورد الشاي",
            status: "approved" as const,
            total: 57.5,
            items: [{ name: "شاي", quantity: 20 }],
          },
        ])}
      />,
    );
    expect(html).toContain("فواتير المبيعات");
    expect(html).toContain("فواتير المشتريات");
    for (const text of ["#INV77", "01/12/2026", "مبسطة", "مدفوعة", "سالم", "شاي × 2"]) {
      expect(html).toContain(text);
    }
    for (const text of [
      "#BIL000001",
      "SUP-9",
      "20/11/2026",
      "مورد الشاي",
      "معتمدة",
      "شاي × 20",
      "57.5",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain('data-invoice-kind="purchases"');
    const empty = render(
      <WarehouseInvoices
        id={ID}
        page={2}
        ppage={1}
        sales={okPage([])}
        purchases={{ state: "error" }}
      />,
    );
    expect(empty).toContain("لا توجد فواتير مبيعات");
    expect(empty).toContain("تعذّر تحميل فواتير المشتريات.");
    // Retrying keeps both pages.
    expect(empty).toContain(`href="/business/inventory/warehouses/${ID}?tab=invoices&amp;page=2"`);
  });

  it("renders in English", () => {
    const html = render(<WarehousesCard list={list} filters={noWarehouseFilters} />, "en");
    expect(html).toContain("Products count");
    expect(html).toContain("Showing 2 of 2 warehouses");
  });
});
