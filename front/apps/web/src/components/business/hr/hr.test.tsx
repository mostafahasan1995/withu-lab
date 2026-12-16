import { describe, expect, it, vi } from "vitest";
import { currentPage } from "@/components/business/shell/nav";
import { BusinessSidebar } from "@/components/business/shell/sidebar";
import {
  emptyEmployeeDraft,
  employeeBody,
  employeeDraftOf,
  employeesHref,
  employeesPageOf,
  employeesQuery,
  filtersOfEmployeesHref,
  firstInvalidStep,
  insurancePlansOf,
  joinMobile,
  noEmployeeFilters,
  parseEmployeeDialog,
  parseEmployeeDraft,
  parseEmployeeFilters,
  permissionTreeOf,
  permissionVerb,
  splitMobile,
  stepErrors,
  toEmployeeRow,
  toggledEmployeeColumns,
  type EmployeeLookups,
  type EmployeesPage,
} from "@/lib/business/hr-employees";
import {
  fileProblem,
  hrSettingsBody,
  hrSettingsOf,
  parseRules,
  ruleErrors,
} from "@/lib/business/hr-settings";
import { navigationState } from "@/test/navigation-mock";
import { countOf, render } from "@/test/render";
import { EmployeeDialog } from "./employee-dialog-shell";
import {
  EmployeeDeleteDialog,
  EmployeesCard,
  EmployeesNotice,
  EmployeesToolbar,
  HrPageHeader,
} from "./employees-list";
import { HrSettingsForm } from "./hr-settings-form";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need functions.
vi.mock("@/lib/business/hr-employees-actions", () => ({
  saveEmployeeAction: async () => ({ ok: false, error: "unavailable" }),
  deleteEmployeeAction: async () => {},
}));
vi.mock("@/lib/business/hr-settings-actions", () => ({
  saveHrSettingsAction: async () => ({ ok: false, error: "unavailable" }),
}));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const EMPLOYEE_ID = "7d3c1f50-6f0e-4a59-9a3b-2d7c1a0e5b11";
const BOSS_ID = "0b9f4c2e-1d2a-4f3b-8c5d-6e7f8a9b0c1d";
const TYPE_ID = "5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d";
const PERM_ADD = "11111111-1111-4111-8111-111111111111";
const PERM_EDIT = "22222222-2222-4222-8222-222222222222";
const PERM_DELETE = "33333333-3333-4333-8333-333333333333";
const PLAN_ID = "44444444-4444-4444-8444-444444444444";

/** An employee as `employeeJson` of the backend shows it. */
const backendEmployee = (over: Record<string, unknown> = {}) => ({
  id: EMPLOYEE_ID,
  unique_id: "10",
  user_id: "u1",
  employee_name: "salem",
  first_name: "سالم",
  last_name: "السالم",
  birth_date: "1999-02-24T21:00:00.000000Z",
  gender: "male",
  nationality: "سعودي",
  residence_permit_photo: null,
  employee_type_id: TYPE_ID,
  job_title: "مساعد مشرف عقاري",
  ide: "535474",
  mobile_number: "966550611111",
  bank_name: "الراجحي",
  account_number: "SA0380000000608010167519",
  shift_start: "09:00:00",
  shift_end: "17:00:00",
  overtime_start: "17:00:00",
  overtime_end: "20:00:00",
  holidays: ["friday", "saturday"],
  salary: "5000.00",
  housing_allowance: "1000.00",
  transportation_allowance: "300.00",
  ratio: "5.00",
  profit_commission: "2.50",
  social_welfare: "9.75",
  calculation_method: "basic",
  manager_id: BOSS_ID,
  permissions: [{ id: PERM_ADD, name: "add_employee", pivot: {} }],
  ...over,
});

const pageBody = (rows: unknown[], over: Record<string, unknown> = {}) => ({
  current_page: 1,
  data: rows,
  last_page: 1,
  per_page: 10,
  total: rows.length,
  ...over,
});

const lookups: EmployeeLookups = {
  types: [{ id: TYPE_ID, name: "موظف" }],
  managers: [
    { id: BOSS_ID, name: "سعيد احمد" },
    { id: EMPLOYEE_ID, name: "سالم السالم" },
  ],
  permissions: permissionTreeOf([
    {
      id: "m1",
      name_main_department: "الموارد البشرية",
      sub_departments: [
        {
          id: "s1",
          name_sub_department: "الموظفين",
          permissions: [
            { id: PERM_ADD, name: "add_employee" },
            { id: PERM_EDIT, name: "edit_employee" },
            { id: PERM_DELETE, name: "delete_employee" },
          ],
        },
      ],
    },
  ]),
  plans: [{ id: PLAN_ID, name: "التأمينات السعودية", employeeShare: 9.75 }],
};

describe("sidebar human resources group", () => {
  it("lists the nine HR pages in the design's order and opens on one of them", () => {
    navigationState.pathname = "/business/hr/employees";
    const html = render(
      <BusinessSidebar
        workspace={{ title: "مساحة الاعمال", subtitle: "إدارة الاعمال", initial: "W" }}
      />,
    );
    expect(html).toMatch(/<details open=""[^>]*data-nav-group="hr"/);
    const pages = [
      ["/business/hr/employees", "الموظفين"],
      ["/business/hr/bonuses", "المكافآت"],
      ["/business/hr/deductions", "الخصومات"],
      ["/business/hr/attendance", "الحضور"],
      ["/business/hr/advances", "السلف"],
      ["/business/hr/insurance", "التأمينات الاجتماعية"],
      ["/business/hr/entitlements", "المستحقات"],
      ["/business/hr/salaries", "الرواتب"],
      ["/business/hr/settings", "الإعدادات"],
    ];
    const order = pages.map(([href]) => html.indexOf(`href="${href}"`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const [, label] of pages) expect(html).toContain(label);
    expect(html).toContain("الموارد البشرية");
    expect(html).toMatch(/href="\/business\/hr\/employees"[^>]*aria-current="page"/);
  });

  it("names every HR page in the top bar (sub pages too), the ones of other branches included", () => {
    const keys = [
      "employees",
      "bonuses",
      "deductions",
      "attendance",
      "advances",
      "insurance",
      "entitlements",
      "salaries",
      "settings",
    ];
    for (const key of keys) {
      const expected = `hr${key.charAt(0).toUpperCase()}${key.slice(1)}`;
      expect(currentPage(`/business/hr/${key}`)?.key).toBe(expected);
      expect(currentPage(`/business/hr/${key}/x`)?.key).toBe(expected);
    }
    // The labels exist in both languages (the shell shows them with web.business.nav).
    const html = render(
      <BusinessSidebar workspace={{ title: "W", subtitle: "", initial: "W" }} />,
      "en",
    );
    for (const label of [
      "Employees",
      "Bonuses",
      "Deductions",
      "Attendance",
      "Advances",
      "Social insurance",
      "Entitlements",
      "Salaries",
      "Settings",
    ]) {
      expect(html).toContain(label);
    }
  });

  it("stays closed on other pages", () => {
    navigationState.pathname = "/business/bookings";
    const html = render(<BusinessSidebar workspace={{ title: "W", subtitle: "", initial: "W" }} />);
    expect(html).not.toMatch(/<details open=""[^>]*data-nav-group="hr"/);
  });
});

describe("employees list URLs", () => {
  it("reads and writes the filters and the dialogs", () => {
    const f = parseEmployeeFilters({ search: " سالم ", hide: "gender,bogus,number", page: "3" });
    expect(f).toEqual({ search: "سالم", hide: ["number", "gender"], page: 3 });
    expect(employeesHref(f)).toBe(
      "/business/hr/employees?search=%D8%B3%D8%A7%D9%84%D9%85&hide=number%2Cgender&page=3",
    );
    expect(employeesHref(noEmployeeFilters, { dialog: { type: "add" } })).toBe(
      "/business/hr/employees?add=1",
    );
    expect(
      employeesHref(noEmployeeFilters, { notice: "deleted", dialog: { type: "delete", id: "x" } }),
    ).toBe("/business/hr/employees?notice=deleted&delete=x");
    expect(parseEmployeeDialog({ edit: EMPLOYEE_ID })).toEqual({ type: "edit", id: EMPLOYEE_ID });
    expect(parseEmployeeDialog({ delete: "a/b" })).toBeNull();
    expect(parseEmployeeFilters({ page: "-1" }).page).toBe(1);
    expect(filtersOfEmployeesHref("https://evil.example/business/hr/employees?page=2")).toEqual(
      noEmployeeFilters,
    );
    expect(filtersOfEmployeesHref("/business/hr/employees?page=2").page).toBe(2);
    expect(toggledEmployeeColumns(["gender"], "number")).toEqual(["number", "gender"]);
    expect(toggledEmployeeColumns(["gender"], "gender")).toEqual([]);
    expect(employeesQuery({ search: "a", hide: [], page: 2 })).toBe("page=2&per_page=10&search=a");
  });
});

describe("employee rows", () => {
  it("maps every field of the backend employee", () => {
    const row = toEmployeeRow(backendEmployee());
    expect(row).toMatchObject({
      id: EMPLOYEE_ID,
      number: "10",
      name: "سالم السالم",
      birthDate: "1999-02-25",
      shiftStart: "09:00",
      overtimeEnd: "20:00",
      holidays: ["saturday", "friday"],
      salary: "5000",
      profitCommission: "2.5",
      socialWelfare: "9.75",
      loginName: "salem",
      permissionIds: [PERM_ADD],
    });
    expect(toEmployeeRow({})).toBeNull();
    expect(toEmployeeRow(backendEmployee({ first_name: null, last_name: null }))?.name).toBe(
      "salem",
    );
  });

  it("reads a Laravel page", () => {
    const page = employeesPageOf(
      pageBody([backendEmployee(), { nope: 1 }], { total: 12, last_page: 2 }),
    );
    expect(page).toMatchObject({ total: 12, lastPage: 2, page: 1 });
    expect(page?.rows).toHaveLength(1);
    expect(employeesPageOf([])).toBeNull();
  });

  it("builds the permission tree and its labels", () => {
    expect(lookups.permissions).toHaveLength(1);
    expect(lookups.permissions[0]?.sections[0]?.permissions).toHaveLength(3);
    expect(permissionTreeOf([{ id: "m", name_main_department: "x", sub_departments: [] }])).toEqual(
      [],
    );
    expect(permissionVerb("add_employee")).toBe("add");
    expect(permissionVerb("update_employee")).toBe("edit");
    expect(permissionVerb("show_employee")).toBe("show");
    expect(permissionVerb("export_report")).toBeNull();
  });
});

describe("employee form", () => {
  const row = toEmployeeRow(backendEmployee());
  if (!row) throw new Error("row");

  it("splits and joins the mobile number with its calling code", () => {
    expect(splitMobile("966550611111")).toEqual({ callingCode: "966", mobile: "550611111" });
    expect(splitMobile("0550611111")).toEqual({ callingCode: "966", mobile: "0550611111" });
    expect(joinMobile("966", "055 061 1111")).toBe("966550611111");
    expect(joinMobile("971", "")).toBe("");
  });

  it("checks each step with the backend's rules", () => {
    const empty = emptyEmployeeDraft(lookups);
    expect(empty.employeeTypeId).toBe(TYPE_ID);
    expect(stepErrors("info", empty, { hasLogin: false })).toEqual({ firstName: "required" });
    const d = { ...empty, firstName: "سالم" };
    expect(stepErrors("salary", { ...d, salary: "-5", ratio: "120" }, { hasLogin: false })).toEqual(
      {
        salary: "min",
        ratio: "max_percent",
      },
    );
    expect(stepErrors("hours", { ...d, overtime: true }, { hasLogin: false })).toEqual({
      overtimeStart: "required",
      overtimeEnd: "required",
    });
    expect(stepErrors("contact", { ...d, mobile: "05x" }, { hasLogin: false })).toEqual({
      mobile: "phone",
    });
    const dash = { ...d, dashboard: true, loginName: "salem" };
    expect(stepErrors("dashboard", dash, { hasLogin: false })).toEqual({ password: "required" });
    expect(stepErrors("dashboard", dash, { hasLogin: true })).toEqual({});
    expect(stepErrors("dashboard", { ...dash, password: "short" }, { hasLogin: true })).toEqual({
      password: "password_min",
    });
    expect(firstInvalidStep({ ...d, socialWelfare: "abc" }, { hasLogin: false })).toBe("insurance");
    expect(firstInvalidStep(d, { hasLogin: false })).toBeNull();
  });

  it("sends every field; empty ones as null; the dashboard switch off removes the login", () => {
    const draft = employeeDraftOf(row);
    expect(draft).toMatchObject({
      callingCode: "966",
      mobile: "550611111",
      overtime: true,
      dashboard: true,
    });
    const body = employeeBody({ ...draft, password: "secret-pass-1", nationality: " " });
    expect(body).toMatchObject({
      first_name: "سالم",
      birth_date: "1999-02-25",
      mobile_number: "966550611111",
      nationality: null,
      salary: 5000,
      overtime_start: "17:00",
      holidays: ["saturday", "friday"],
      // "9.75" is an older value (a percent), not one of the plans: no plan.
      social_welfare: null,
      dashboard: true,
      employee_name: "salem",
      password: "secret-pass-1",
      permissionsId: [PERM_ADD],
    });
    const off = employeeBody({ ...draft, overtime: false, dashboard: false, managerId: "" });
    expect(off).toMatchObject({
      overtime_start: null,
      overtime_end: null,
      manager_id: null,
      dashboard: false,
      permissionsId: [],
    });
    expect(off).not.toHaveProperty("employee_name");
    expect(off).not.toHaveProperty("password");
  });

  it("links the employee to one of the owner's plans; an older value or a removed plan is none", () => {
    expect(
      insurancePlansOf(
        pageBody([
          { id: PLAN_ID, name: "التأمينات السعودية", employee_share: "9.75" },
          { id: BOSS_ID, name: "", employee_share: null },
          { nope: 1 },
        ]),
      ),
    ).toEqual([
      { id: PLAN_ID, name: "التأمينات السعودية", employeeShare: 9.75 },
      { id: BOSS_ID, name: BOSS_ID, employeeShare: null },
    ]);
    expect(insurancePlansOf(null)).toEqual([]);
    // An older percent ("9.75") is shown as no plan, and saved as none.
    expect(employeeDraftOf(row, lookups.plans).socialWelfare).toBe("");
    const linked = toEmployeeRow(backendEmployee({ social_welfare: PLAN_ID }));
    if (!linked) throw new Error("linked");
    const draft = employeeDraftOf(linked, lookups.plans);
    expect(draft.socialWelfare).toBe(PLAN_ID);
    expect(employeeBody(draft)).toMatchObject({ social_welfare: PLAN_ID });
    // The plan was removed since: none.
    expect(employeeDraftOf(linked, []).socialWelfare).toBe("");
    expect(stepErrors("insurance", draft, { hasLogin: false })).toEqual({});
    expect(stepErrors("insurance", { ...draft, socialWelfare: "" }, { hasLogin: false })).toEqual(
      {},
    );
    expect(
      stepErrors("insurance", { ...draft, socialWelfare: "9.75" }, { hasLogin: false }),
    ).toEqual({ socialWelfare: "plan" });
  });

  it("parses the posted draft and drops anything else", () => {
    const parsed = parseEmployeeDraft(
      JSON.stringify({
        ...employeeDraftOf(row),
        gender: "x",
        holidays: ["friday", "funday"],
        extra: 1,
      }),
    );
    expect(parsed).toMatchObject({ gender: "male", holidays: ["friday"], firstName: "سالم" });
    expect(parsed).not.toHaveProperty("extra");
    expect(parseEmployeeDraft("nope")).toBeNull();
  });
});

describe("employees page parts", () => {
  const list = employeesPageOf(pageBody([backendEmployee()])) as EmployeesPage;

  it("draws the toolbar, the card with the rows and the page links", () => {
    const html = render(
      <>
        <HrPageHeader title="الموظفين" />
        <EmployeesToolbar filters={noEmployeeFilters} />
        <EmployeesCard list={list} filters={noEmployeeFilters} />
      </>,
    );
    for (const text of [
      "المعرف",
      "اسم الموظف",
      "المسمى الوظيفي",
      "رقم الجوال",
      "الجنس",
      "تاريخ الميلاد",
      "الاجراء",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("#10");
    expect(html).toContain("سالم السالم");
    expect(html).toContain("966550611111");
    expect(html).toContain("25/02/1999");
    expect(html).toContain("ذكر");
    expect(html).toContain("عرض 1 من أصل 1 موظفين");
    expect(html).toContain('href="/business/hr/employees?add=1"');
    expect(html).toContain(`href="/business/hr/employees?edit=${EMPLOYEE_ID}"`);
    expect(html).toContain(`href="/business/hr/employees?delete=${EMPLOYEE_ID}"`);
  });

  it("hides the chosen columns and shows the empty states", () => {
    const html = render(
      <EmployeesCard list={list} filters={{ ...noEmployeeFilters, hide: ["gender", "mobile"] }} />,
    );
    expect(countOf(html, "data-col=")).toBe(4);
    expect(html).not.toContain("966550611111");
    const empty = render(
      <EmployeesCard
        list={{ rows: [], total: 0, page: 1, lastPage: 1 }}
        filters={noEmployeeFilters}
      />,
    );
    expect(empty).toContain("لا يوجد موظفون بعد");
    const filtered = render(
      <EmployeesCard
        list={{ rows: [], total: 0, page: 1, lastPage: 1 }}
        filters={{ ...noEmployeeFilters, search: "x" }}
      />,
    );
    expect(filtered).toContain("مسح البحث");
  });

  it("draws the delete dialog and the notices", () => {
    const html = render(<EmployeeDeleteDialog id={EMPLOYEE_ID} filters={noEmployeeFilters} />);
    expect(html).toContain("هل أنت متأكد من حذف الموظف؟");
    expect(html).toContain("لا يمكنك استعادة هذا الموظف بعد حذفه!");
    expect(html).toContain(`value="${EMPLOYEE_ID}"`);
    expect(render(<EmployeesNotice notice="delete_manager" />)).toContain('role="alert"');
    expect(render(<EmployeesNotice notice="created" />)).toContain("تمت إضافة الموظف.");
  });

  it("draws the add dialog on its first step, and the edit dialog with the employee", () => {
    const add = render(
      <EmployeeDialog filters={noEmployeeFilters} row={null} editing={false} lookups={lookups} />,
    );
    expect(add).toContain("أضف موظف");
    expect(add).toContain("إعداد الملف الوظيفي");
    expect(add).toContain("الخطوة 1 من 6");
    for (const step of [
      "معلومات الموظف",
      "معلومات الاتصال",
      "معلومات الراتب",
      "معلومات الدوام",
      "الضمان الاجتماعي",
      "صلاحيات لوحة التحكم",
    ]) {
      expect(add).toContain(step);
    }
    for (const label of [
      "الاسم الأول",
      "اسم العائلة",
      "تاريخ الميلاد",
      "الجنس",
      "نوع الموظف",
      "المسمى الوظيفي",
      "المعرف",
      "المدير",
    ]) {
      expect(add).toContain(label);
    }
    expect(add).toContain("سعيد احمد");
    const edit = render(
      <EmployeeDialog
        filters={noEmployeeFilters}
        row={toEmployeeRow(backendEmployee())}
        editing
        lookups={lookups}
      />,
    );
    expect(edit).toContain("تعديل موظف");
    expect(edit).toContain('value="سالم"');
    expect(edit).toContain('value="535474"');
    // The employee cannot be its own manager.
    expect(countOf(edit, `<option value="${EMPLOYEE_ID}"`)).toBe(0);
  });

  it("explains a dialog without lookups or employee", () => {
    expect(
      render(
        <EmployeeDialog filters={noEmployeeFilters} row={null} editing={false} lookups={null} />,
      ),
    ).toContain('data-state="lookups"');
    expect(
      render(<EmployeeDialog filters={noEmployeeFilters} row={null} editing lookups={lookups} />),
    ).toContain('data-state="missing"');
  });
});

describe("HR settings", () => {
  const body = {
    id: "s1",
    data: [
      { type: "extra", from_minute: 10, to_minute: 60, salary_percentage: 25 },
      { type: "delay", from_minute: 0, to_minute: 30, salary_percentage: 50 },
      { type: "bogus", from_minute: 0, to_minute: 1, salary_percentage: 1 },
    ],
    files: [
      {
        id: "f1",
        name: "stamp.png",
        mime_type: "image/png",
        path: "images/HR/Files/stamp_1.png",
        size: 70,
      },
      {
        id: "f2",
        name: "policy.pdf",
        mime_type: "application/pdf",
        path: "images/HR/Files/p_1.pdf",
        size: 90,
      },
    ],
  };

  it("reads the rules and the files", () => {
    const s = hrSettingsOf(body);
    expect(s?.rules.extra).toEqual([{ key: "saved-0", from: "10", to: "60", percent: "25" }]);
    expect(s?.rules.delay).toHaveLength(1);
    expect(s?.files[0]).toMatchObject({ isImage: true, src: "/media/images/HR/Files/stamp_1.png" });
    expect(s?.files[1]).toMatchObject({ isImage: false, src: null });
  });

  it("checks the ranges like the backend and builds the body", () => {
    const rules = {
      extra: [{ key: "a", from: "10", to: "5", percent: "120" }],
      delay: [{ key: "b", from: "", to: "x", percent: "50" }],
    };
    expect(ruleErrors(rules)).toEqual({
      "extra.0.to": "after_from",
      "extra.0.percent": "max_percent",
      "delay.0.from": "required",
      "delay.0.to": "integer",
    });
    const ok = { extra: [{ key: "a", from: "0", to: "60", percent: "12.5" }], delay: [] };
    expect(ruleErrors(ok)).toEqual({});
    expect(hrSettingsBody(ok)).toEqual({
      data: [{ type: "extra", from_minute: 0, to_minute: 60, salary_percentage: 12.5 }],
    });
    expect(parseRules(JSON.stringify(ok))?.extra[0]).toMatchObject({ from: "0", to: "60" });
    expect(fileProblem({ type: "text/plain", size: 1 })).toBe("file_type");
    expect(fileProblem({ type: "application/pdf", size: 6 * 1024 * 1024 })).toBe("file_size");
  });

  it("draws both range sections, the empty note and the files", () => {
    const s = hrSettingsOf({ ...body, data: [body.data[0]] });
    if (!s) throw new Error("settings");
    const html = render(<HrSettingsForm rules={s.rules} files={s.files} />);
    for (const text of [
      "ساعات الإضافة",
      "ساعات التأخير",
      "اضافة ملفات",
      "من الدقيقة",
      "إلى الدقيقة",
      "النسبة من الراتب",
      "لا توجد نطاقات مضافة",
      "اسحب الملفات وأفلتها هنا",
      "استعراض الملفات",
      "حفظ",
      "إلغاء",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("1 نطاق");
    expect(html).toContain("2 ملف");
    expect(html).toContain("stamp.png");
    expect(html).toContain('src="/media/images/HR/Files/stamp_1.png"');
  });
});
