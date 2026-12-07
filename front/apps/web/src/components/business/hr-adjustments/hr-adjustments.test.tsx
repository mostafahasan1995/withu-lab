import { describe, expect, it, vi } from "vitest";
import {
  employeeOptionsOf,
  toAdvanceRow,
  toBonusRow,
  toDeductionRow,
  type HrAdjustRow,
} from "@/lib/business/hr-adjustment-rows";
import { noHrAdjustFilters, type HrAdjustPage } from "@/lib/business/hr-adjustments";
import { promoPageOf } from "@/lib/business/promos";
import {
  ADVANCE_ID,
  backendAdvance,
  backendBonus,
  backendDeduction,
  backendEmployee,
  BONUS_ID,
  DEDUCTION_ID,
  EMPLOYEE_2_ID,
  EMPLOYEE_ID,
} from "@/test/business-hr-adjustments";
import { pageOf } from "@/test/business-pricing";
import { countOf, render } from "@/test/render";
import { toCsv, toTsv } from "./export-menu";
import { HrAdjustDialog } from "./hr-dialogs";
import { HrDeleteDialog, HrError, HrNoticeBanner, HrPageHeader, HrToolbar } from "./hr-list";
import { HrAdjustList } from "./hr-tables";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/hr-adjustments-actions", () => ({
  saveHrAdjustmentAction: async () => ({}),
  deleteHrAdjustmentAction: async () => {},
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

/** The readable number of the fixtures (written apart: "#" + 6 digits reads as a colour). */
const NUMBER = "000010";

const page = (rows: unknown[], toRow: (raw: unknown) => HrAdjustRow | null) =>
  promoPageOf(pageOf(rows), toRow) as HrAdjustPage<HrAdjustRow>;

const employees = employeeOptionsOf(
  pageOf([
    backendEmployee(),
    backendEmployee({
      id: EMPLOYEE_2_ID,
      first_name: "ahmad",
      last_name: null,
      job_title: "إشراف عقاري",
      mobile_number: "966550610408",
    }),
  ]),
);

describe("bonuses list (design hr-bonuses 03)", () => {
  const list = page([backendBonus()], toBonusRow);

  it("shows the design's columns, toolbar, row menu and footer", () => {
    const html = render(<HrAdjustList kind="bonuses" list={list} filters={noHrAdjustFilters} />);
    for (const text of [
      "اسم الموظف",
      "المسمى الوظيفي",
      "رقم الجوال",
      "المبلغ",
      "نوع المكافأة",
      "التاريخ",
      "الاجراء",
      "سالم سليم",
      "مساعد مشرف عقاري",
      "966550611111",
      "10 SAR",
      "منحة",
      "2026-04-24",
      "الأعمدة",
      "اضافة",
      "عرض 1 من أصل 1 مكافآت",
    ]) {
      expect(html).toContain(text);
    }
    // Bonuses have no number column (only deductions and advances do).
    expect(html).not.toContain("المعرف");
    expect(html).toContain('data-dropdown="export"');
    expect(html).toContain('data-export="print"');
    expect(html).toContain('data-export="excel"');
    expect(html).toContain('data-export="copy"');
    expect(countOf(html, 'data-bulk="true"')).toBe(1);
    expect(html).toContain('data-select-all="true"');
    expect(html).toContain(`href="/business/hr/bonuses?edit=${BONUS_ID}"`);
    expect(html).toContain(`href="/business/hr/bonuses?delete=${BONUS_ID}"`);
    expect(html).toContain('href="/business/hr/bonuses?add=1"');
    expect(html).not.toContain("style=");
  });

  it("hides the columns chosen in the menu", () => {
    const filters = { ...noHrAdjustFilters, hide: ["phone" as const, "type" as const] };
    const html = render(<HrAdjustList kind="bonuses" list={list} filters={filters} />);
    const head = /<thead[\s\S]*<\/thead>/.exec(html)?.[0] ?? "";
    expect(html).not.toContain("966550611111");
    expect(head).not.toContain("نوع المكافأة");
    expect(head).toContain("اسم الموظف");
    expect(html).toContain('data-column="phone" data-shown="false"');
  });

  it("shows the empty and the no-result notes", () => {
    const empty = page([], toBonusRow);
    expect(
      render(<HrAdjustList kind="bonuses" list={empty} filters={noHrAdjustFilters} />),
    ).toContain("لا توجد مكافآت بعد");
    const searched = render(
      <HrAdjustList kind="bonuses" list={empty} filters={{ ...noHrAdjustFilters, search: "x" }} />,
    );
    expect(searched).toContain("لا توجد نتائج");
    expect(searched).toContain('href="/business/hr/bonuses"');
  });
});

describe("deductions and advances lists (designs 03)", () => {
  it("shows the deduction number and type", () => {
    const list = page([backendDeduction()], toDeductionRow);
    const html = render(<HrAdjustList kind="deductions" list={list} filters={noHrAdjustFilters} />);
    for (const text of [
      "المعرف",
      `#${NUMBER}`,
      "نوع الخصم",
      "مخالفة انظمة",
      "عرض 1 من أصل 1 خصومات",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain(`?edit=${DEDUCTION_ID}`);
  });

  it("shows the advance amounts with two decimals, the monthly deduction and the status", () => {
    const list = page(
      [backendAdvance(), backendAdvance({ id: "a2", start_date: null })],
      toAdvanceRow,
    );
    const html = render(<HrAdjustList kind="advances" list={list} filters={noHrAdjustFilters} />);
    for (const text of [
      "يخصم شهريا",
      "الحالة",
      "100.00 SAR",
      "10.00 SAR",
      "966598737583",
      "عرض 2 من أصل 2 سلف",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/data-status="(upcoming|repaying|done)"/);
    expect(html).toContain(`?delete=${ADVANCE_ID}`);
  });
});

describe("HR pay-adjustment dialogs (designs 00-02)", () => {
  it("adds a bonus: employee, amount (SAR), type, date, description", () => {
    const html = render(
      <HrAdjustDialog
        kind="bonuses"
        filters={noHrAdjustFilters}
        row={null}
        employees={employees}
      />,
    );
    for (const text of [
      "اضافة مكافأة",
      "يرجى تعبئة المعلومات التالية لإضافة مكافأة إلى النظام.",
      "اختر موظف",
      "سالم سليم",
      "نوع المكافأة",
      "منحة",
      "عمولة",
      "ادخل الوصف",
      "حفظ",
      "إلغاء",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain('id="hr-employeeId"');
    expect(html).toMatch(/<input id="hr-date"[^>]*type="date"/);
    expect(html).not.toContain("سيتم تطبيق التعديلات على هذا السجل فقط.");
  });

  it("edits a bonus without the employee field, with the note", () => {
    const row = toBonusRow(backendBonus());
    const html = render(
      <HrAdjustDialog kind="bonuses" filters={noHrAdjustFilters} row={row} employees={employees} />,
    );
    expect(html).toContain("تعديل المكافأة");
    expect(html).not.toContain('id="hr-employeeId"');
    expect(html).toContain(`type="hidden" name="employeeId" value="${EMPLOYEE_ID}"`);
    expect(html).toContain('value="عمل اضافي"');
    expect(html).toContain('value="2026-04-24"');
    expect(html).toContain("سيتم تطبيق التعديلات على هذا السجل فقط.");
  });

  it("edits a deduction with the employee's job title (read only)", () => {
    const row = toDeductionRow(backendDeduction());
    const html = render(
      <HrAdjustDialog
        kind="deductions"
        filters={noHrAdjustFilters}
        row={row}
        employees={employees}
      />,
    );
    expect(html).toContain("تعديل الخصم");
    expect(html).toMatch(/id="hr-jobTitle"[^>]*readOnly=""|id="hr-jobTitle"[^>]*readonly=""/);
    expect(html).toContain('value="مساعد مشرف عقاري"');
    expect(html).toContain("مخالفة انظمة");
  });

  it("adds an advance: +966 mobile, amounts and the repayment days", () => {
    const html = render(
      <HrAdjustDialog
        kind="advances"
        filters={noHrAdjustFilters}
        row={null}
        employees={employees}
      />,
    );
    for (const text of [
      "اضافة سلفة",
      "رقم الجوال",
      "+966",
      "قيمة السلفة",
      "يخصم شهريا",
      "بداية تاريخ السداد",
      "نهاية تاريخ السداد",
    ]) {
      expect(html).toContain(text);
    }
    expect(countOf(html, 'type="date"')).toBe(3);
  });

  it("warns when the owner has no employee yet", () => {
    const html = render(
      <HrAdjustDialog kind="advances" filters={noHrAdjustFilters} row={null} employees={[]} />,
    );
    expect(html).toContain('data-no-employees="true"');
  });

  it("asks before deleting and posts the row id", () => {
    const html = render(
      <HrDeleteDialog kind="advances" id={ADVANCE_ID} filters={noHrAdjustFilters} />,
    );
    expect(html).toContain("هل أنت متأكد من حذف السلفة؟");
    expect(html).toContain("لا يمكنك استعادة السلفة بعد حذفها!");
    expect(html).toContain(`name="id" value="${ADVANCE_ID}"`);
    expect(html).toContain("تأكيد");
  });
});

describe("HR page parts", () => {
  it("renders the title, error, notices and an English page", () => {
    expect(render(<HrPageHeader kind="deductions" />)).toContain("الخصومات");
    const error = render(
      <>
        <HrToolbar kind="advances" filters={noHrAdjustFilters} exportTable={null} />
        <HrError kind="advances" filters={noHrAdjustFilters} />
      </>,
    );
    expect(error).toContain("تعذّر تحميل السلف.");
    expect(error).not.toContain('data-dropdown="export"');
    expect(render(<HrNoticeBanner kind="bonuses" notice="created" />)).toContain(
      "تمت إضافة المكافأة.",
    );
    expect(render(<HrNoticeBanner kind="bonuses" notice="delete_failed" />)).toContain(
      'role="alert"',
    );
    const list = page([backendDeduction()], toDeductionRow);
    const en = render(
      <HrAdjustList kind="deductions" list={list} filters={noHrAdjustFilters} />,
      "en",
    );
    expect(en).toContain("Policy violation");
    expect(en).toContain("Showing 1 of 1 deductions");
  });

  it("exports CSV with a BOM and quoting, and TSV on one line per row", () => {
    expect(toCsv(["a", "b"], [["x,1", 'say "hi"']])).toBe('﻿a,b\r\n"x,1","say ""hi"""');
    expect(toTsv(["a"], [["x\ty"]])).toBe("a\nx y");
  });
});
