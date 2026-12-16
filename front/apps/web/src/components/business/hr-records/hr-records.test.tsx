import { describe, expect, it, vi } from "vitest";
import { noHrFilters, type HrPage } from "@/lib/business/hr-records";
import {
  salaryRowsOf,
  toAttendanceRow,
  toBenefitRow,
  toPlanRow,
  type PlanRow,
} from "@/lib/business/hr-records-rows";
import { countOf, render } from "@/test/render";
import { AttendanceDialog, BenefitDialog, PlanDialog } from "./hr-dialogs";
import { HrCard, HrDeleteDialog, HrNoticeBanner, HrPageHeader, HrToolbar } from "./hr-list";
import { AttendanceTable, BenefitsTable, PlansTable, SalariesTable } from "./hr-tables";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/hr-records-actions", () => ({
  saveHrAction: async () => ({}),
  deleteHrAction: async () => {},
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const ACCOUNT = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const NOW = new Date("2026-12-03T08:00:00Z");

const pageOf = <Row,>(rows: Row[]): HrPage<Row> => ({
  rows,
  total: rows.length,
  page: 1,
  lastPage: 1,
});

const attendance = pageOf(
  [
    toAttendanceRow({
      id: ID,
      date: "2026-04-24",
      entry_time: "14:51:00",
      exit_time: "17:51:00",
      duration: "03:00:00",
      employee: { employee_name: "ahmad", job_title: "مساعد مشرف عقاري" },
    }),
  ].filter((r) => r !== null),
);
const salaries = pageOf(
  salaryRowsOf([
    {
      employee: {
        id: ID,
        name: "ahmad",
        salary: "10.00",
        transportation_allowance: "10.00",
        housing_allowance: "10.00",
        profit_commission: "10.00",
      },
      total_delays: { hours: "0", minutes: "0", total_amount: "10", ratePerMinute: "0" },
      work_hours: "0",
      overtime_hours: { hours: "0", minutes: "0", total_amount: "10", ratePerMinute: "0" },
      total_rewards: "10",
      total_discounts: "10",
      total_social_insurance: "609.38",
      total_advances: "10",
      total_pledges: "10",
      total_salary: "10",
    },
  ]) ?? [],
);
const benefits = pageOf(
  [
    toBenefitRow({
      id: ID,
      unique_id: "BN000010",
      reason: "contract_ended",
      date: "2026-02-20",
      amount: "10.00",
      note: "test",
      employee: { id: ID, employee_name: "ahmad" },
    }),
  ].filter((r) => r !== null),
);
const plan = toPlanRow(
  {
    id: ID,
    unique_id: "INS1",
    name: "TEST",
    employee_share: "100.00",
    company_share: "100.00",
    account_tree_deductions: ACCOUNT,
    account_tree_expenses: ACCOUNT,
    deductions_account: { id: ACCOUNT, code: "1", name_ar: "اصول", name_en: "Assets" },
    expenses_account: { id: ACCOUNT, code: "1", name_ar: "اصول", name_en: "Assets" },
    created_at: "2026-04-24 10:00:00",
  },
  "ar",
) as PlanRow;
const plans = pageOf([plan]);

describe("attendance page", () => {
  it("lists the design's columns with the count and footer, no export menu", () => {
    const filters = noHrFilters("attendance");
    const html = render(
      <>
        <HrPageHeader kind="attendance" />
        <HrToolbar kind="attendance" filters={filters} addLabel="اضافة" />
        <HrCard kind="attendance" list={attendance} filters={filters} addLabel="اضافة">
          <AttendanceTable rows={attendance.rows} filters={filters} />
        </HrCard>
      </>,
    );
    for (const text of [
      "الحضور",
      "اسم الموظف",
      "المسمى الوظيفي",
      "التاريخ",
      "وقت الدخول",
      "وقت الخروج",
      "المدة",
      "ahmad",
      "مساعد مشرف عقاري",
      "2026-04-24",
      "14:51:00",
      "03:00:00",
      "1 حضور",
      "عرض 1 من أصل 1 حضور",
      "الأعمدة",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain('href="/business/hr/attendance?add=1"');
    expect(html).not.toContain('data-dropdown="export"');
    expect(html).not.toContain("style=");
  });

  it("opens the add dialog with the employee, the times and two maps (pins on Riyadh)", () => {
    const html = render(
      <AttendanceDialog
        filters={noHrFilters("attendance")}
        employees={[
          { id: ID, name: "ahmad", nationality: "سعودي", iban: "SA0380000000608010167519" },
        ]}
        cities={[{ name: "الرياض", lat: 24.7136, lng: 46.6753 }]}
      />,
    );
    for (const text of [
      "إضافة حضور موظف",
      "معلومات الموظف",
      "معلومات الدخول",
      "معلومات الخروج",
      "الجنسية",
      "رقم الايبان",
      "موقع الدخول",
      "موقع الخروج",
      "حدد على الخريطة",
      "ابحث عن مدينة أو موقع",
      "24.713600, 46.675300",
      "الرياض",
      "حفظ",
      "إلغاء",
      "سيتم تطبيق التعديلات على هذا السجل فقط.",
    ]) {
      expect(html).toContain(text);
    }
    expect(countOf(html, 'type="time"')).toBe(2);
    expect(html).toContain('name="entryLat" value="24.713600"');
    expect(html).toContain('name="exitLng" value="46.675300"');
    expect(html).toContain('<option value="0f8fad5b-d9cb-469f-a165-70867728950e">ahmad</option>');
    expect(html).not.toContain("style=");
  });
});

describe("salaries page", () => {
  it("shows the 16 payroll columns (social insurance next to the deductions), year and month, export menu and no add button", () => {
    const filters = noHrFilters("salaries", NOW);
    const html = render(
      <>
        <HrToolbar
          kind="salaries"
          filters={filters}
          exportData={{ head: ["a"], body: [["b"]], fileName: "x" }}
        />
        <HrCard kind="salaries" list={salaries} filters={filters}>
          <SalariesTable rows={salaries.rows} filters={filters} />
        </HrCard>
      </>,
    );
    for (const text of [
      "الراتب",
      "بدل النقل",
      "بدل السكن",
      "عمولة الأرباح",
      "التأخير (وقت)",
      "مبلغ التأخير",
      "ساعات العمل",
      "الوقت الإضافي",
      "مبلغ الإضافي",
      "إجمالي المكافآت",
      "إجمالي الخصومات",
      "التأمينات الاجتماعية",
      "إجمالي السلف",
      "إجمالي التعهدات",
      "صافي الراتب",
      "10.00 ر.س",
      "609.38 ر.س",
      "0h 0m",
      "ديسمبر",
      "طباعة",
      "ملف اكسل",
      "نسخ",
      "عرض 1 من أصل 1 رواتب",
    ]) {
      expect(html).toContain(text);
    }
    expect(countOf(html, "<th ")).toBe(16);
    // The social insurance column comes right after the deductions.
    expect(html.indexOf("إجمالي الخصومات")).toBeLessThan(html.indexOf("التأمينات الاجتماعية"));
    expect(html.indexOf("التأمينات الاجتماعية")).toBeLessThan(html.indexOf("إجمالي السلف"));
    expect(html).toContain('href="/business/hr/salaries?year=2025&amp;month=12"');
    expect(html).toContain('href="/business/hr/salaries?year=2026&amp;month=3"');
    expect(html).not.toContain("add=1");
  });

  it("hides the columns chosen in the menu", () => {
    const filters = { ...noHrFilters("salaries", NOW), hide: ["pledges" as const, "net" as const] };
    const html = render(<SalariesTable rows={salaries.rows} filters={filters} />);
    expect(html).not.toContain("إجمالي التعهدات");
    expect(html).not.toContain("صافي الراتب");
    expect(countOf(html, "<th ")).toBe(14);
  });
});

describe("entitlements page", () => {
  it("lists the benefits with the translated reason and opens the add dialog", () => {
    const filters = noHrFilters("entitlements");
    const html = render(<BenefitsTable rows={benefits.rows} filters={filters} />);
    for (const text of [
      "المعرف",
      "السبب",
      "المبلغ",
      "الملاحظات",
      "#BN000010",
      "انتهاء العقد",
      "20/02/2026",
      "10.00 ر.س",
      "test",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain("contract_ended");
    const dialog = render(
      <BenefitDialog
        filters={filters}
        employees={[{ id: ID, name: "ahmad", nationality: null, iban: null }]}
      />,
    );
    for (const text of [
      "إضافة مستحقات",
      "الموظف",
      "اختر موظف",
      "السبب",
      "المبلغ",
      "التاريخ",
      "الملاحظات",
      "استقالة",
      "التقاعد",
      "حفظ",
    ]) {
      expect(dialog).toContain(text);
    }
    expect(dialog).toContain('name="kind" value="entitlements"');
    expect(dialog).not.toContain('name="id"');
  });
});

describe("insurance page", () => {
  it("lists plans with their accounts and a row menu", () => {
    const filters = noHrFilters("insurance");
    const html = render(<PlansTable rows={plans.rows} filters={filters} />);
    for (const text of [
      "#INS1",
      "TEST",
      "100.00 ر.س",
      "1 - اصول",
      "2026-04-24",
      "حصة الموظف",
      "حصة الشركة",
      "حساب الخصومات",
      "حساب المصاريف",
      "الإجراء",
      "تعديل",
      "حذف",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain(`href="/business/hr/insurance?edit=${ID}"`);
    expect(html).toContain(`href="/business/hr/insurance?delete=${ID}"`);
  });

  it("adds and edits a plan, asks before deleting it, and shows notices", () => {
    const filters = noHrFilters("insurance");
    const accounts = [{ id: ACCOUNT, label: "1 - اصول" }];
    const add = render(<PlanDialog filters={filters} row={null} accounts={accounts} />);
    for (const text of [
      "اضافة خطة",
      "الاسم",
      "حصة الموظف",
      "حصة الشركة",
      "حساب خصومات التأمينات الاجتماعية",
      "حساب مصاريف التأمينات الاجتماعية",
      "ر.س",
    ]) {
      expect(add).toContain(text);
    }
    expect(add).not.toContain("سيتم تطبيق التعديلات على هذا السجل فقط.");
    const edit = render(<PlanDialog filters={filters} row={plan} accounts={[]} />);
    expect(edit).toContain("تعديل الخطة");
    expect(edit).toContain(`name="id" value="${ID}"`);
    expect(edit).toContain('value="TEST"');
    expect(edit).toContain('value="100"');
    // The plan's own account stays in the select.
    expect(edit).toContain(`<option value="${ACCOUNT}" selected="">1 - اصول</option>`);
    expect(edit).toContain("سيتم تطبيق التعديلات على هذا السجل فقط.");

    const remove = render(<HrDeleteDialog kind="insurance" id={ID} filters={filters} />);
    expect(remove).toContain("هل أنت متأكد من حذف الخطة؟");
    expect(remove).toContain("لا يمكنك استعادة الخطة بعد حذفها!");
    expect(remove).toContain(`name="id" value="${ID}"`);
    expect(render(<HrNoticeBanner kind="insurance" notice="deleted" />)).toContain("تم حذف الخطة.");
    expect(render(<HrNoticeBanner kind="insurance" notice="delete_failed" />)).toContain(
      'role="alert"',
    );
  });

  it("speaks English too", () => {
    const html = render(<HrPageHeader kind="insurance" />, "en");
    expect(html).toContain("Social insurance");
  });
});
