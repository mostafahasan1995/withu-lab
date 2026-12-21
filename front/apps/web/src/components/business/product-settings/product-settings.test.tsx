import { describe, expect, it, vi } from "vitest";
import { lookupPageOf, noLookupFilters, toLookupRow } from "@/lib/business/product-settings";
import { countOf, render } from "@/test/render";
import { LookupDeleteDialog, LookupDialog } from "./lookup-dialog";
import { LookupCard, LookupNoticeBar, LookupToolbar } from "./lookup-list";
import { ProductSettingsHub } from "./product-settings-hub";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/product-settings-actions", () => ({
  saveLookupAction: async () => ({}),
  deleteLookupAction: async () => ({}),
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const ID = "5f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ID2 = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const IMAGE = "images/ERP/Warehouse/ProductBrand/b_20261206120000_ab12.png";

const page = (rows: Record<string, unknown>[]) =>
  lookupPageOf({ data: rows, total: rows.length, current_page: 1, last_page: 1 })!;
const units = page([
  { id: ID, unique_id: "1", name: "أريكة", symbol: "sofa" },
  { id: ID2, unique_id: "10", name: "كرتون", symbol: "ctn" },
]);
const brands = page([
  { id: ID, unique_id: "3", name: "الماركة العالمية", description: "وصف", image: IMAGE },
  { id: ID2, unique_id: "4", name: "بلا صورة", description: "", image: null },
]);

describe("product settings hub (design 12)", () => {
  it("links the three lists in the design's order", () => {
    const html = render(<ProductSettingsHub />);
    expect(countOf(html, "data-hub-card=")).toBe(3);
    const at = (href: string) => html.indexOf(`href="${href}"`);
    expect(at("/business/inventory/products/units")).toBeGreaterThan(0);
    expect(at("/business/inventory/products/categories")).toBeGreaterThan(
      at("/business/inventory/products/units"),
    );
    expect(at("/business/inventory/products/brands")).toBeGreaterThan(
      at("/business/inventory/products/categories"),
    );
    for (const title of ["الوحدات", "الفئات", "العلامات التجارية"]) expect(html).toContain(title);
    expect(html).not.toContain("style=");
  });
});

describe("product settings lists (designs 00-02)", () => {
  it("renders the toolbar: search, columns and add", () => {
    const html = render(
      <LookupToolbar kind="units" filters={{ ...noLookupFilters, hide: ["symbol"] }} />,
    );
    expect(html).toContain('name="search"');
    expect(html).toContain('placeholder="البحث"');
    expect(html).toContain('<input type="hidden" name="hide" value="symbol"/>');
    expect(countOf(html, "data-column=")).toBe(3);
    expect(html).toContain('data-column="symbol" data-shown="false"');
    expect(html).toContain("الأعمدة");
    expect(html).toContain("إضافة");
    expect(html).toContain('href="/business/inventory/products/units?hide=symbol&amp;add=1"');
    expect(html).not.toContain("style=");
  });

  it("renders the units table with the design's columns and the row menu", () => {
    const html = render(<LookupCard kind="units" list={units} filters={noLookupFilters} />);
    for (const head of ["المعرف", "الاسم", "الاسم المختصر", "الاجراء"]) {
      expect(html).toContain(head);
    }
    expect(countOf(html, "data-row=")).toBe(2);
    expect(html).toContain("#10");
    expect(html).toContain("sofa");
    expect(html).toContain("وحدتان");
    expect(html).toContain("عرض 2 من أصل 2 وحدة");
    expect(html).toContain(`href="/business/inventory/products/units?edit=${ID}"`);
    expect(html).toContain(`href="/business/inventory/products/units?delete=${ID2}"`);
    expect(html).toContain("تعديل");
    expect(html).toContain("حذف");
    expect(html).not.toContain("style=");
  });

  it("renders the categories and brands columns, brand images through /media", () => {
    const categories = render(
      <LookupCard kind="categories" list={units} filters={noLookupFilters} />,
    );
    expect(categories).not.toContain("الاسم المختصر");
    expect(categories).toContain("فئتان");
    const html = render(<LookupCard kind="brands" list={brands} filters={noLookupFilters} />);
    for (const head of ["المعرف", "صورة", "الاسم", "الوصف", "الاجراء"]) {
      expect(html).toContain(head);
    }
    expect(html).toContain(`src="/media/${IMAGE}"`);
    expect(html).toContain('alt="صورة الماركة العالمية"');
    expect(html).toContain('data-brand-image="none"');
    expect(html).toContain("علامتان تجاريتان");
  });

  it("hides columns and shows the empty states", () => {
    const html = render(
      <LookupCard kind="brands" list={brands} filters={{ ...noLookupFilters, hide: ["image"] }} />,
    );
    expect(html).not.toContain('data-col="image"');
    expect(html).not.toContain("data-brand-image");
    const empty = { rows: [], total: 0, page: 1, lastPage: 1 };
    expect(render(<LookupCard kind="units" list={empty} filters={noLookupFilters} />)).toContain(
      "لا توجد وحدات بعد",
    );
    const filtered = render(
      <LookupCard kind="categories" list={empty} filters={{ ...noLookupFilters, search: "x" }} />,
    );
    expect(filtered).toContain("لا توجد نتائج مطابقة للبحث");
    expect(filtered).toContain("مسح البحث");
  });

  it("shows the notice after a write", () => {
    const html = render(
      <LookupNoticeBar kind="brands" notice="deleted" filters={noLookupFilters} />,
    );
    expect(html).toContain("تم حذف العلامة التجارية.");
    expect(html).toContain('role="status"');
  });

  it("renders in English", () => {
    const html = render(<LookupCard kind="units" list={units} filters={noLookupFilters} />, "en");
    expect(html).toContain("Short name");
    expect(html).toContain("Showing 2 of 2 units");
  });
});

describe("product settings dialogs (designs 03-11)", () => {
  it("renders the add dialogs with the design's texts and fields", () => {
    const unit = render(
      <LookupDialog kind="units" filters={noLookupFilters} editing={false} row={null} />,
    );
    expect(unit).toContain("اضافة وحدة");
    expect(unit).toContain("يرجى تعبئة المعلومات التالية لإضافة وحدة إلى النظام.");
    expect(unit).toContain('name="name"');
    expect(unit).toContain('name="symbol"');
    expect(unit).toContain('placeholder="الاسم المختصر"');
    expect(unit).toContain('<input type="hidden" name="kind" value="units"/>');
    expect(unit).not.toContain('name="id"');
    expect(unit).toContain("حفظ");
    expect(unit).toContain("إلغاء");

    const category = render(
      <LookupDialog kind="categories" filters={noLookupFilters} editing={false} row={null} />,
    );
    expect(category).toContain("اضافة فئة");
    expect(category).toContain("يرجى تعبئة المعلومات التالية لإضافة فئة إلى النظام.");
    expect(category).not.toContain('name="symbol"');

    const brand = render(
      <LookupDialog kind="brands" filters={noLookupFilters} editing={false} row={null} />,
    );
    expect(brand).toContain("اضافة علامة تجارية");
    expect(brand).toContain("يرجى تعبئة المعلومات التالية لإضافة علامة تجارية إلى النظام.");
    expect(brand).toContain('placeholder="ادخل الوصف"');
    expect(brand).toContain("<textarea");
    expect(brand).toContain('type="file"');
    expect(brand).toContain('name="image"');
    expect(brand).toContain("اختر الملف من جهازك");
    expect(brand).toContain("استعراض الملفات");
    for (const html of [unit, category, brand]) expect(html).not.toContain("style=");
  });

  it("fills the edit dialogs; a brand shows its image with change and remove", () => {
    const unit = render(
      <LookupDialog
        kind="units"
        filters={noLookupFilters}
        editing
        row={toLookupRow({ id: ID, name: "أريكة", symbol: "sofa" })}
      />,
    );
    expect(unit).toContain("تعديل وحدة");
    expect(unit).toContain("تعديل بيانات الوحدة");
    expect(unit).toContain('value="أريكة"');
    expect(unit).toContain('value="sofa"');
    expect(unit).toContain(`<input type="hidden" name="id" value="${ID}"/>`);
    const category = render(
      <LookupDialog
        kind="categories"
        filters={noLookupFilters}
        editing
        row={toLookupRow({ id: ID, name: "مشروبات" })}
      />,
    );
    expect(category).toContain("تعديل فئة");
    expect(category).toContain("تعديل بيانات الفئة");
    const brand = render(
      <LookupDialog kind="brands" filters={noLookupFilters} editing row={brands.rows[0]!} />,
    );
    expect(brand).toContain("تعديل علامة تجارية");
    expect(brand).toContain("تعديل بيانات العلامة التجارية");
    expect(brand).toContain(`src="/media/${IMAGE}"`);
    expect(brand).toContain('data-image-change="true"');
    expect(brand).toContain('data-image-remove="true"');
    expect(brand).not.toContain('name="removeImage"');
    expect(brand).toContain("وصف</textarea>");
  });

  it("says when the edited row is not found", () => {
    const html = render(<LookupDialog kind="units" filters={noLookupFilters} editing row={null} />);
    expect(html).toContain("لم يتم العثور على السجل. ربما حُذف.");
    expect(html).not.toContain("<form");
  });

  it("renders the delete confirms with the design's texts", () => {
    const texts = {
      units: ["هل أنت متأكد من حذف الوحدة؟", "لا يمكنك استعادة الوحدة بعد حذفها!"],
      categories: ["هل أنت متأكد من حذف فئة؟", "لا يمكنك استعادة فئة بعد حذفها!"],
      brands: [
        "هل أنت متأكد من حذف العلامة التجارية؟",
        "لا يمكنك استعادة العلامة التجارية بعد حذفها!",
      ],
    } as const;
    for (const [kind, [title, body]] of Object.entries(texts)) {
      const html = render(
        <LookupDeleteDialog
          kind={kind as keyof typeof texts}
          id={ID}
          filters={{ ...noLookupFilters, page: 2 }}
        />,
      );
      expect(html).toContain(title);
      expect(html).toContain(body);
      expect(html).toContain("تأكيد");
      expect(html).toContain("إلغاء");
      expect(html).toContain(`<input type="hidden" name="id" value="${ID}"/>`);
      expect(html).toContain(
        `<input type="hidden" name="back" value="/business/inventory/products/${kind}?page=2"/>`,
      );
      expect(html).toContain('role="alertdialog"');
    }
  });
});
