import { describe, expect, it, vi } from "vitest";
import {
  contractRowsOf,
  listContracts,
  noContractFilters,
  parseContractFilters,
  type ContractsList,
} from "@/lib/business/contracts";
import { backendContract, CONTRACT_2_ID, CONTRACT_ID } from "@/test/business-contracts";
import { countOf, render } from "@/test/render";
import { ContractForm } from "./contract-form";
import {
  ContractNoticeBanner,
  ContractsError,
  ContractsTable,
  ContractsToolbar,
  DeleteDialog,
} from "./contracts-list";
import { ContractPageHeader, ContractProblem } from "./page-header";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/contracts-actions", () => ({
  saveContractAction: async () => ({}),
  toggleContractAction: async () => {},
  deleteContractAction: async () => {},
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const rows = contractRowsOf([
  backendContract({ unique_id: "9", created_at: "2026-11-01T00:00:00Z" }),
  backendContract({
    id: CONTRACT_2_ID,
    unique_id: "10",
    name: "عقد شاليه",
    description: "شاليه",
    active: false,
    created_at: "2026-11-02T00:00:00Z",
  }),
]);
const list = (filters = noContractFilters, over: Partial<ContractsList> = {}): ContractsList => ({
  ...listContracts(rows, filters),
  ...over,
});

describe("contracts list", () => {
  it("shows the design's columns, a status switch and the row menu", () => {
    const html = render(<ContractsTable list={list()} filters={noContractFilters} />);
    for (const text of [
      "المعرف",
      "الاسم",
      "الوصف",
      "الحالة",
      "الإجراء",
      "سالم السالم",
      "شقة سكنية",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("#10");
    expect(html).toContain("#9");
    // Newest first.
    expect(html.indexOf("#10")).toBeLessThan(html.indexOf("#9"));
    expect(countOf(html, "data-contract=")).toBe(2);
    expect(html).toContain('data-contract-switch="on"');
    expect(html).toContain('data-contract-switch="off"');
    expect(html).toContain('role="switch"');
    expect(html).toContain('<input type="hidden" name="active" value="0"/>');
    expect(html).toContain('<input type="hidden" name="active" value="1"/>');
    expect(html).toContain(`href="/business/contracts/${CONTRACT_ID}/edit"`);
    expect(html).toContain(`href="/business/contracts?delete=${CONTRACT_ID}"`);
    expect(html).toContain("تعديل");
    expect(html).toContain("حذف");
    expect(html).toContain("عقدان");
    expect(html).toContain("عرض 2 من أصل عقدين");
    expect(html).not.toContain("style=");
  });

  it("has the status tabs and keeps the other choices in their links", () => {
    const filters = parseContractFilters({
      status: "inactive",
      sort: "oldest",
      hide: "description",
    });
    const html = render(<ContractsTable list={list(filters)} filters={filters} />);
    expect(countOf(html, "data-status-tab=")).toBe(3);
    expect(html).toMatch(/aria-current="page"[^>]*data-status-tab="inactive"/);
    expect(html).toContain(
      'href="/business/contracts?status=active&amp;sort=oldest&amp;hide=description"',
    );
    expect(html).toContain(">الكل<");
    expect(html).toContain(">فعال<");
    expect(html).toContain(">غير فعال<");
    // The hidden column is not drawn.
    expect(html).not.toContain(">الوصف<");
    expect(countOf(html, "data-contract=")).toBe(1);
  });

  it("pages with the filters kept", () => {
    const filters = parseContractFilters({ status: "active", page: "2" });
    const html = render(
      <ContractsTable
        list={list(filters, { page: 2, lastPage: 3, total: 21 })}
        filters={filters}
      />,
    );
    expect(html).toContain('aria-label="صفحات العقود"');
    expect(html).toContain('href="/business/contracts?status=active&amp;page=3"');
    expect(html).toContain('href="/business/contracts?status=active"');
    expect(html).toMatch(/aria-current="page"[^>]*>2</);
  });

  it("has a GET number search, the sort and columns menus, and the add link", () => {
    const filters = parseContractFilters({ status: "active", search: "10", hide: "status" });
    const html = render(<ContractsToolbar filters={filters} />);
    expect(html).toContain('action="/ar/business/contracts"');
    expect(html).toContain('placeholder="البحث برقم العقود"');
    expect(html).toContain('value="10"');
    expect(html).toContain('<input type="hidden" name="status" value="active"/>');
    expect(html).toContain('<input type="hidden" name="hide" value="status"/>');
    expect(html).toContain("الأحدث أولاً");
    expect(html).toContain(
      'href="/business/contracts?status=active&amp;search=10&amp;sort=oldest&amp;hide=status"',
    );
    expect(html).toContain("الأعمدة");
    expect(html).toMatch(/data-column="status" data-shown="false"/);
    expect(html).toMatch(/data-column="name" data-shown="true"/);
    // Showing the hidden column again drops `hide`.
    expect(html).toContain('href="/business/contracts?status=active&amp;search=10"');
    expect(html).toContain('href="/business/contracts/new"');
    expect(html).toContain("إضافة عقد");
  });

  it("has empty, filtered, error and notice states", () => {
    const none = render(
      <ContractsTable list={listContracts([], noContractFilters)} filters={noContractFilters} />,
    );
    expect(none).toContain("لا توجد عقود بعد.");
    expect(none).toContain('href="/business/contracts/new"');
    const filters = parseContractFilters({ search: "77" });
    const filtered = render(
      <ContractsTable list={listContracts(rows, filters)} filters={filters} />,
    );
    expect(filtered).toContain("لا توجد عقود مطابقة.");
    expect(filtered).toContain('href="/business/contracts"');
    const error = render(<ContractsError filters={{ ...noContractFilters, page: 2 }} />);
    expect(error).toContain('role="alert"');
    expect(error).toContain('href="/business/contracts?page=2"');
    expect(render(<ContractNoticeBanner notice="deleted" />)).toContain("تم حذف العقد.");
    expect(render(<ContractNoticeBanner notice="delete_failed" />, "en")).toContain('role="alert"');
  });

  it("asks before deleting, with the list kept behind", () => {
    const filters = parseContractFilters({ status: "active" });
    const html = render(<DeleteDialog id={CONTRACT_ID} filters={filters} />);
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain("هل أنت متأكد من حذف العقد؟");
    expect(html).toContain("لا يمكنك استعادة هذا العقد بعد حذفه!");
    expect(html).toContain(`<input type="hidden" name="contractId" value="${CONTRACT_ID}"/>`);
    expect(html).toContain(
      '<input type="hidden" name="back" value="/business/contracts?status=active"/>',
    );
    expect(html).toContain("تأكيد");
    expect(html).toContain("إلغاء");
    expect(countOf(html, 'href="/business/contracts?status=active"')).toBe(3);
  });
});

describe("contract form", () => {
  it("has the name, description, the text editor, save and reset (new)", () => {
    const html = render(<ContractForm initial={{ name: "", description: "", content: "" }} />);
    expect(html).toContain('name="name"');
    expect(html).toContain('placeholder="اسم العقد"');
    expect(html).toContain('placeholder="وصف العقد"');
    expect(html).toContain("محتوى العقد");
    expect(html).toContain("اكتب محتوى العقد هنا...");
    expect(html).toContain('role="toolbar"');
    expect(html).toContain('contentEditable="true"');
    for (const tool of ["undo", "redo", "bold", "italic", "underline", "strike", "code", "quote"]) {
      expect(html).toContain(`data-tool="${tool}"`);
    }
    for (const tool of ["bullets", "numbers", "indent", "outdent", "align-center", "subscript"]) {
      expect(html).toContain(`data-tool="${tool}"`);
    }
    expect(html).toContain('data-tool="color"');
    expect(html).toContain('data-tool="highlight"');
    expect(html).toContain('data-tool="clear"');
    expect(html).toContain("0 كلمة");
    expect(html).toContain("0 حرف");
    expect(html).toContain('type="reset"');
    expect(html).toContain("إعادة تهيئة");
    expect(html).toContain("حفظ");
    expect(html).not.toContain('name="contractId"');
    expect(html).not.toContain("style=");
  });

  it("starts from the saved contract when editing", () => {
    const html = render(
      <ContractForm
        contractId={CONTRACT_ID}
        initial={{
          name: "عقد جديد",
          description: "عقد جديد مخصص للاختبار",
          content: "<p>عقد جديد مخصص للاختبار</p><script>x</script>",
        }}
      />,
    );
    expect(html).toContain(`<input type="hidden" name="contractId" value="${CONTRACT_ID}"/>`);
    expect(html).toContain('value="عقد جديد"');
    expect(html).toContain("<p>عقد جديد مخصص للاختبار</p></div>");
    // React adds its own form script; the contract's is gone from the editor and the input.
    expect(html).not.toContain("<script>x");
    expect(html).toContain(
      '<input type="hidden" name="content" value="&lt;p&gt;عقد جديد مخصص للاختبار&lt;/p&gt;"/>',
    );
    expect(html).toContain("4 كلمات");
    expect(html).toContain("التراجع عن التغييرات");
  });
});

describe("contract page header", () => {
  it("shows the breadcrumb and a back link on the form pages", () => {
    const form = render(<ContractPageHeader title="إضافة عقد" current="إضافة عقد" />);
    expect(form).toContain('aria-label="العودة إلى العقود"');
    expect(form).toContain('href="/business/contracts"');
    expect(form).toContain('aria-current="page">إضافة عقد<');
    const list = render(<ContractPageHeader title="العقود" />, "en");
    expect(list).not.toContain("Back to contracts");
    const missing = render(<ContractProblem state="not_found" retryHref="/x" />);
    expect(missing).toContain("لم يتم العثور على العقد.");
    expect(missing).toContain('href="/business/contracts"');
  });
});
