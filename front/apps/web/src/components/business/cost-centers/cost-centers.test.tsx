import { describe, expect, it, vi } from "vitest";
import { noCostCenterFilters, costCentersPageOf } from "@/lib/business/cost-centers";
import { countOf, render } from "@/test/render";
import { CostCenterDialog } from "./cost-center-dialog";
import {
  CostCenterDeleteDialog,
  CostCentersCard,
  CostCentersNotice,
  CostCentersToolbar,
} from "./cost-centers-list";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/business/cost-centers-actions", () => ({
  saveCostCenterAction: async () => ({ error: "unavailable" }),
  deleteCostCentersAction: async () => {},
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const ID = "7d3c1f50-6f0e-4a59-9a3b-2d7c1a0e5b11";
const ID2 = "0b9f4c2e-1d2a-4f3b-8c5d-6e7f8a9b0c1d";

const list = costCentersPageOf({
  data: [{ id: ID, unique_id: "CC001", name: "فرع الرياض", code: "CC-01" }],
  total: 1,
  current_page: 1,
  last_page: 1,
})!;

describe("cost centers list (design A26 01)", () => {
  it("draws the toolbar, the table with checkboxes and row menus, and the pages", () => {
    const html = render(
      <>
        <CostCentersToolbar filters={noCostCenterFilters} rows={list.rows} />
        <CostCentersCard list={list} filters={noCostCenterFilters} />
      </>,
    );
    for (const text of [
      "المعرف",
      "الاسم",
      "الكود",
      "الاجراء",
      "اضافة مركز",
      "#CC001",
      "فرع الرياض",
      "CC-01",
      "مركز واحد",
      "عرض 1 من أصل 1 مركز",
      "تعديل",
      "حذف",
      "طباعة",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain('href="/business/accounting/cost-centers?add=1"');
    expect(html).toContain(`href="/business/accounting/cost-centers?edit=${ID}"`);
    expect(html).toContain(`href="/business/accounting/cost-centers?delete=${ID}"`);
    expect(countOf(html, 'data-bulk="true"')).toBe(1);
    expect(html).toContain('data-select-all="true"');
  });

  it("hides columns and shows the empty states", () => {
    const html = render(
      <CostCentersCard list={list} filters={{ ...noCostCenterFilters, hide: ["code"] }} />,
    );
    expect(countOf(html, "data-col=")).toBe(2);
    expect(html).not.toContain("CC-01");
    const empty = render(
      <CostCentersCard
        list={{ rows: [], total: 0, page: 1, lastPage: 1 }}
        filters={noCostCenterFilters}
      />,
    );
    expect(empty).toContain("لا توجد مراكز تكلفة بعد");
  });
});

describe("cost center dialogs (design A26 02-03)", () => {
  it("draws the add dialog with the two fields", () => {
    const html = render(
      <CostCenterDialog filters={noCostCenterFilters} editing={false} row={null} />,
    );
    expect(html).toContain('name="name"');
    expect(html).toContain('name="code"');
    expect(html).toContain('placeholder="مثال : CC-01"');
    for (const text of [
      "إضافة مركز تكلفة",
      "يرجى تعبئة المعلومات التالية",
      "اسم المركز",
      "الكود",
      "حفظ",
      "إلغاء",
    ]) {
      expect(html).toContain(text);
    }
  });

  it("draws the edit dialog with the center's values", () => {
    const html = render(
      <CostCenterDialog filters={noCostCenterFilters} editing row={list.rows[0]!} />,
    );
    expect(html).toContain("تعديل مركز تكلفة");
    expect(html).toContain('value="فرع الرياض"');
    expect(html).toContain('value="CC-01"');
    expect(html).toContain(`value="${ID}"`);
    expect(render(<CostCenterDialog filters={noCostCenterFilters} editing row={null} />)).toContain(
      "لم يتم العثور على مركز التكلفة",
    );
  });

  it("draws the delete dialog for one or many, and the notices", () => {
    const one = render(<CostCenterDeleteDialog ids={[ID]} filters={noCostCenterFilters} />);
    expect(one).toContain("هل أنت متأكد من حذف مركز التكلفة؟");
    expect(one).toContain("لا يمكنك استعادة مركز التكلفة بعد حذفه!");
    const many = render(<CostCenterDeleteDialog ids={[ID, ID2]} filters={noCostCenterFilters} />);
    expect(many).toContain("حذف 2 مراكز");
    expect(countOf(many, 'name="id"')).toBe(2);
    expect(
      render(<CostCentersNotice notice="delete_failed" filters={noCostCenterFilters} />),
    ).toContain('role="alert"');
  });
});
