import { describe, expect, it, vi } from "vitest";
import { currentPage } from "@/components/business/shell/nav";
import { BusinessSidebar } from "@/components/business/shell/sidebar";
import {
  noProductFilters,
  productPageOf,
  type ProductChoices,
  type ProductPage,
  type ProductRow,
} from "@/lib/business/products";
import { navigationState } from "@/test/navigation-mock";
import { countOf, render } from "@/test/render";
import { ProductDetailsDialog } from "./product-details";
import { ProductDeleteDialog, ProductDialog } from "./product-dialog";
import { ProductsCard, ProductsError, ProductsNoticeBar, ProductsToolbar } from "./product-list";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/products-actions", () => ({
  saveProductAction: async () => ({}),
  deleteProductAction: async () => ({}),
}));
vi.mock("@/lib/business/products-excel-actions", () => ({
  importProductsAction: async () => ({}),
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const ID = "5f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const UNIT = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CATEGORY = "8f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

const page = productPageOf({
  data: [
    {
      id: ID,
      unique_id: "12",
      name: "مياه معدنية",
      details: "عبوة 330 مل",
      code: "WATER-330",
      count: 24,
      alert_quantity: 5,
      purchase_price: "1.50",
      for_sale: true,
      selling_price: "2.75",
      product_unit_id: UNIT,
      purchase_unit_id: UNIT,
      product_category_id: CATEGORY,
      tax_type: "excluded",
      product_type: "product",
      product_unit: { id: UNIT, name: "قطعة", symbol: "pc" },
      purchase_unit: { id: UNIT, name: "كرتون", symbol: "ctn" },
      product_category: { id: CATEGORY, name: "مشروبات" },
      product_brand: { id: "b", name: "نوفا" },
      ware_house: { id: "w", name: "المستودع الرئيسي" },
      account_tree: { id: "a", name: "المخزون" },
      tax: { id: "t", name: "القيمة المضافة", rate: 15 },
    },
  ],
  total: 1,
  current_page: 1,
  last_page: 1,
}) as ProductPage;
/** The card header shows the owner's warehouse count. */
const list: ProductPage = { ...page, warehousesCount: 4 };

const option = (value: string, label: string) => [{ value, label }];
const choices: ProductChoices = {
  units: option(UNIT, "قطعة (pc)"),
  categories: option(CATEGORY, "مشروبات"),
  brands: option("9f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", "نوفا"),
  warehouses: option("af1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", "المستودع الرئيسي"),
  taxes: option("bf1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", "ضريبة القيمة المضافة (15%)"),
  accounts: option("cf1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", "1101 - المخزون"),
  products: option("df1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", "مياه معدنية"),
};

describe("sidebar inventory group", () => {
  it("lists the products page between the warehouses and the product settings", () => {
    navigationState.pathname = "/business/inventory/items";
    const html = render(
      <BusinessSidebar
        workspace={{ title: "مساحة الاعمال", subtitle: "إدارة الاعمال", initial: "W" }}
      />,
    );
    expect(html).toMatch(/<details open=""[^>]*data-nav-group="inventory"/);
    const at = (href: string) => html.indexOf(`href="${href}"`);
    expect(at("/business/inventory/items")).toBeGreaterThan(at("/business/inventory/warehouses"));
    expect(at("/business/inventory/products")).toBeGreaterThan(at("/business/inventory/items"));
    expect(html).toContain("المنتجات");
    expect(currentPage("/business/inventory/items")?.key).toBe("items");
    // The product settings lists are not the products page.
    expect(currentPage("/business/inventory/products/units")?.key).toBe("products");
    navigationState.pathname = "/";
  });
});

describe("products list (A19)", () => {
  it("renders the toolbar: search, columns, Excel export/import, settings and add", () => {
    const html = render(<ProductsToolbar filters={{ ...noProductFilters, hide: ["type"] }} />);
    expect(html).toContain('name="search"');
    expect(html).toContain('<input type="hidden" name="hide" value="type"/>');
    expect(countOf(html, "data-column=")).toBe(8);
    // Excel buttons.
    expect(html).toContain('href="/ar/business/products/export"');
    expect(html).toContain('data-export="products"');
    expect(html).toContain("تصدير EXCEL");
    expect(html).toContain('data-import-open="products"');
    expect(html).toContain("استيراد EXCEL");
    expect(html).toContain('href="/business/inventory/products"');
    expect(html).toContain("إعدادات المنتجات");
    expect(html).toContain('href="/business/inventory/items?hide=type&amp;add=1"');
    expect(html).not.toContain("style=");
  });

  it("renders the table with the design columns, badges and the row menu", () => {
    const html = render(<ProductsCard list={list} filters={noProductFilters} />);
    for (const head of [
      "المعرف",
      "المنتج",
      "النوع",
      "المستودع",
      "سعر الشراء",
      "سعر البيع",
      "الكمية الحالية",
      "الحالة",
      "الاجراء",
    ]) {
      expect(html).toContain(head);
    }
    expect(countOf(html, "data-row=")).toBe(1);
    for (const cell of ["#12", "مياه معدنية", "منتج", "1.50 ر.س", "2.75 ر.س", "المستودع الرئيسي"]) {
      expect(html).toContain(cell);
    }
    // Status badge (for sale) and the warehouses count in the header.
    expect(html).toContain('data-status="for-sale"');
    expect(html).toContain("متاح للبيع");
    expect(html).toContain("4 مستودعات");
    // The three row actions.
    expect(html).toContain(`href="/business/inventory/items?view=${ID}"`);
    expect(html).toContain(`href="/business/inventory/items?edit=${ID}"`);
    expect(html).toContain(`href="/business/inventory/items?delete=${ID}"`);
    expect(html).not.toContain("style=");
  });

  it("shows a low-stock badge and the not-for-sale status", () => {
    const low: ProductRow = { ...(list.rows[0] as ProductRow), quantity: 3, forSale: false };
    const html = render(
      <ProductsCard list={{ ...list, rows: [low] }} filters={noProductFilters} />,
    );
    expect(html).toContain("كمية منخفضة");
    expect(html).toContain('data-status="not-for-sale"');
    expect(html).toContain("غير متاح للبيع");
  });

  it("hides the chosen columns and shows the empty, filtered and error states", () => {
    const hidden = render(
      <ProductsCard list={list} filters={{ ...noProductFilters, hide: ["warehouse", "type"] }} />,
    );
    expect(countOf(hidden, "data-col=")).toBe(6);
    expect(hidden).not.toContain("المستودع الرئيسي");
    const none = { rows: [], total: 0, page: 1, lastPage: 1, warehousesCount: 0 };
    const empty = render(<ProductsCard list={none} filters={noProductFilters} />);
    expect(empty).toContain("لا توجد منتجات بعد");
    expect(empty).toContain('href="/business/inventory/items?add=1"');
    const filtered = render(
      <ProductsCard list={none} filters={{ ...noProductFilters, search: "x" }} />,
    );
    expect(filtered).toContain("لا توجد نتائج مطابقة للبحث");
    expect(filtered).toContain("مسح البحث");
    const error = render(<ProductsError filters={noProductFilters} />);
    expect(error).toContain("تعذر تحميل المنتجات");
    expect(render(<ProductsNoticeBar notice="created" filters={noProductFilters} />)).toContain(
      "تمت إضافة المنتج.",
    );
    expect(render(<ProductsNoticeBar notice="imported" filters={noProductFilters} />)).toContain(
      "تم استيراد المنتجات من ملف Excel.",
    );
  });
});

describe("product dialogs", () => {
  it("draws the add dialog in the design's sections with every field", () => {
    const html = render(
      <ProductDialog filters={noProductFilters} editing={false} row={null} choices={choices} />,
    );
    expect(html).toContain("إضافة منتج");
    for (const section of ["معلومات المنتج", "المستودع والتصنيف", "الأسعار والضريبة"]) {
      expect(html).toContain(section);
    }
    for (const name of [
      "name",
      "code",
      "details",
      "categoryId",
      "brandId",
      "purchaseUnitId",
      "unitId",
      "warehouseId",
      "accountId",
      "purchasePrice",
      "alertQuantity",
      "forSale",
      "sellingPrice",
      "taxId",
      "taxType",
    ]) {
      expect(html).toContain(`name="${name}"`);
    }
    for (const label of ["مشروبات", "قطعة (pc)", "المستودع الرئيسي", "1101 - المخزون"]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("السعر غير شامل الضريبة");
    // The read-only current quantity (never posted).
    expect(html).toContain('id="product-currentQuantity"');
    expect(html).not.toContain("data-product-needs");
    expect(html).not.toContain('name="id"');
    expect(html).not.toContain("style=");
  });

  it("links what is missing (units, categories, brands, warehouses) from the add dialog", () => {
    const html = render(
      <ProductDialog
        filters={noProductFilters}
        editing={false}
        row={null}
        choices={{ ...choices, units: [], warehouses: [] }}
      />,
    );
    expect(html).toContain('data-product-needs="units,warehouses"');
    expect(html).toContain('href="/business/inventory/products/units?add=1"');
    expect(html).toContain('href="/business/inventory/warehouses?add=1"');
    expect(html).toContain("أضف وحدة");
    expect(html).toContain("أضف مستودعًا");
  });

  it("draws the edit dialog with the product, or says it is gone; and the delete dialog", () => {
    const row = list.rows[0] ?? null;
    const edit = render(
      <ProductDialog filters={noProductFilters} editing row={row} choices={choices} />,
    );
    expect(edit).toContain("تعديل منتج");
    expect(edit).toContain('value="مياه معدنية"');
    expect(edit).toContain(`name="id" value="${ID}"`);
    expect(edit).toContain('name="productType" value="product"');
    const gone = render(
      <ProductDialog filters={noProductFilters} editing row={null} choices={choices} />,
    );
    expect(gone).toContain("لم يتم العثور على المنتج");
    const noChoices = render(
      <ProductDialog filters={noProductFilters} editing={false} row={null} choices={null} />,
    );
    expect(noChoices).toContain('data-state="choices"');
    const remove = render(<ProductDeleteDialog id={ID} filters={noProductFilters} />);
    expect(remove).toContain("هل أنت متأكد من حذف المنتج؟");
    expect(remove).toContain("لا يمكنك استعادة المنتج بعد حذفه!");
    expect(remove).toContain(`value="${ID}"`);
  });

  it("draws the read-only details modal from the product", () => {
    const row = list.rows[0] ?? null;
    const html = render(
      <ProductDetailsDialog row={row} filters={noProductFilters} currency="ر.س" />,
    );
    expect(html).toContain('data-dialog="product-details"');
    expect(html).toContain("تفاصيل المنتج");
    expect(html).toContain("مياه معدنية");
    expect(html).toContain("WATER-330");
    // Built from the row: warehouse, purchase unit, account, tax and the stock.
    for (const value of ["المستودع الرئيسي", "كرتون (ctn)", "المخزون", "القيمة المضافة (15%)"]) {
      expect(html).toContain(value);
    }
    expect(html).toContain('data-status="for-sale"');
    // Gone product.
    const gone = render(
      <ProductDetailsDialog row={null} filters={noProductFilters} currency="ر.س" />,
    );
    expect(gone).toContain("لم يتم العثور على المنتج");
  });
});
