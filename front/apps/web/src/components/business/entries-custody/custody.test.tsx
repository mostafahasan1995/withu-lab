import { describe, expect, it, vi } from "vitest";
import {
  checkCustodyForm,
  newCustodyValues,
  parseCustodyForm,
  type CustodyValues,
} from "@/lib/business/custody-form";
import { noEcFilters, type EcPage } from "@/lib/business/entries-custody";
import {
  toCustodyDetails,
  toCustodyRow,
  type CustodyDetails,
  type CustodyRow,
} from "@/lib/business/entries-custody-rows";
import { employeeOptionsOf } from "@/lib/business/hr-adjustment-rows";
import { promoPageOf } from "@/lib/business/promos";
import { backendEmployee, EMPLOYEE_ID } from "@/test/business-hr-adjustments";
import { pageOf } from "@/test/business-pricing";
import { countOf, render } from "@/test/render";
import { CustodyDetailsView, CustodyMissing } from "./custody-details";
import { CustodyDialog, CustodyList } from "./custody-list";
import { EcError, EcNoticeBanner } from "./list-parts";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The form posts to a server action; markup tests only need a function.
vi.mock("@/lib/business/custody-actions", () => ({ saveCustodyAction: async () => ({}) }));
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const CUSTODY_ID = "3a4b5c6d-7e8f-4a9b-8c0d-1e2f3a4b5c6d";
/** The readable number of the fixtures (written apart: "#" + 6 digits reads as a colour). */
const NUMBER = "000010";

const backendPledge = (over: Record<string, unknown> = {}) => ({
  id: CUSTODY_ID,
  unique_id: NUMBER,
  employee_name: "شادي",
  job_title: "مدير",
  date: "2026-05-10",
  receive_place: "ضمن الشركة",
  amount: "300.00",
  cash_pledge: 1,
  is_hr: 0,
  employee_id: null,
  employee: null,
  ...over,
});

const list = promoPageOf(
  pageOf([
    backendPledge(),
    // An HR custody saved without a name (older clients): the employee's name is shown.
    backendPledge({
      id: "4b5c6d7e-8f9a-4b0c-9d1e-2f3a4b5c6d7e",
      unique_id: "000011",
      employee_name: null,
      job_title: null,
      is_hr: 1,
      employee_id: EMPLOYEE_ID,
      employee: backendEmployee(),
    }),
  ]),
  toCustodyRow,
) as EcPage<CustodyRow>;

const employees = employeeOptionsOf(pageOf([backendEmployee()]));

describe("custody rows", () => {
  it("reads the list row and falls back to the HR employee's name and job", () => {
    expect(list.rows[0]).toEqual({
      id: CUSTODY_ID,
      number: NUMBER,
      employeeName: "شادي",
      jobTitle: "مدير",
      place: "ضمن الشركة",
      date: "2026-05-10",
    });
    expect(list.rows[1]).toMatchObject({ employeeName: "سالم سليم", jobTitle: "مساعد مشرف عقاري" });
    expect(toCustodyRow({ id: "" })).toBeNull();
  });

  it("reads one custody with its flags, employee and items", () => {
    const details = toCustodyDetails(
      backendPledge({
        cash_pledge: 0,
        is_hr: 1,
        employee: { ...backendEmployee(), gender: "male" },
        items: [{ address: "لابتوب", quantity: 2, description: "Dell", notes: null }],
      }),
    );
    expect(details).toMatchObject({
      cash: false,
      isHr: true,
      amount: 300,
      phone: "966550611111",
      gender: "male",
      items: [{ title: "لابتوب", quantity: 2, description: "Dell", notes: null }],
    });
    expect(toCustodyDetails(null)).toBeNull();
  });
});

describe("custody list (design business-custody 00)", () => {
  it("shows the design's columns, count, toolbar, eye links and footer", () => {
    const html = render(<CustodyList list={list} filters={noEcFilters} />);
    for (const text of [
      "الرقم المرجعي",
      "اسم الموظف",
      "المسمى الوظيفي",
      "مكان الاستلام",
      "التاريخ",
      "الاجراء",
      "شادي",
      "مدير",
      "ضمن الشركة",
      "10/05/2026",
      `#${NUMBER}`,
      "2 عهد",
      "الأعمدة",
      "اضافة فاتورة",
      "عرض 2 من أصل 2 عهد",
    ]) {
      expect(html, text).toContain(text);
    }
    expect(countOf(html, "data-view=")).toBe(2);
    expect(html).toContain(`href="/business/accounting/custody/${CUSTODY_ID}"`);
    expect(html).toContain('href="/business/accounting/custody?add=1"');
    expect(html).toContain('data-dropdown="export"');
    expect(html).not.toContain("style=");
  });

  it("hides the chosen columns and keeps them in the links", () => {
    const html = render(
      <CustodyList list={list} filters={{ ...noEcFilters, hide: ["jobTitle", "place"] }} />,
    );
    expect(html).not.toContain('data-cell="jobTitle"');
    expect(html).not.toContain('data-cell="place"');
    expect(html).toContain('data-cell="employee"');
    expect(html).toContain('data-column="place" data-shown="false"');
    expect(html).toContain("hide=jobTitle%2Cplace");
  });

  it("has an empty state, a filtered empty state, an error and notices", () => {
    const empty = { rows: [], total: 0, page: 1, lastPage: 1 };
    const none = render(<CustodyList list={empty} filters={noEcFilters} />);
    expect(none).toContain('data-state="empty"');
    expect(none).toContain("لا توجد عهد بعد");
    const filtered = render(<CustodyList list={empty} filters={{ ...noEcFilters, search: "x" }} />);
    expect(filtered).toContain("مسح البحث");
    const error = render(<EcError kind="custody" filters={noEcFilters} />);
    expect(error).toContain('role="alert"');
    expect(error).toContain("تعذّر تحميل العهد.");
    expect(render(<EcNoticeBanner kind="custody" notice="created" />)).toContain(
      "تمت إضافة العهدة.",
    );
  });

  it("renders in English", () => {
    const html = render(<CustodyList list={list} filters={noEcFilters} />, "en");
    expect(html).toContain("Employee name");
    expect(html).toContain("Add invoice");
    expect(html).toContain("Showing 2 of 2 custody records");
  });
});

describe("add custody dialog (designs business-custody 01 / 02)", () => {
  it("starts with cash and HR on, the amount, the employee select and one item", () => {
    const html = render(<CustodyDialog filters={noEcFilters} employees={employees} />);
    for (const text of [
      "إضافة عهدة",
      "يرجى تعبئة المعلومات التالية لإضافة عهدة إلى النظام.",
      "هل العهدة نقدية ؟",
      "المبلغ",
      "SAR",
      "هل الموظف مسجل في قسم الموارد البشرية ؟",
      "اختر موظف",
      "سالم سليم",
      "مكان الاستلام",
      "بيانات العهدة",
      'بند <bdi dir="ltr">#1</bdi>',
      "العنوان",
      "الكمية",
      "ملاحظات",
      "حفظ",
      "إلغاء",
    ]) {
      expect(html, text).toContain(text);
    }
    expect(countOf(html, 'role="switch"')).toBe(2);
    expect(countOf(html, 'aria-checked="true"')).toBe(2);
    expect(html).toContain('name="cash" value="1"');
    expect(html).toContain('name="isHr" value="1"');
    expect(html).toContain('name="employeeId"');
    expect(html).not.toContain('name="employeeName"');
    expect(html).toContain('name="items.0.title"');
    expect(countOf(html, "data-custody-item=")).toBe(1);
    expect(html).toContain('href="/business/accounting/custody"');
    expect(html).not.toContain("style=");
  });

  it("renders in English", () => {
    const html = render(<CustodyDialog filters={noEcFilters} employees={[]} />, "en");
    expect(html).toContain("Is it a cash custody?");
    expect(html).toContain('data-no-employees="true"');
  });
});

describe("custody details (design business-custody 03)", () => {
  const custody = toCustodyDetails(
    backendPledge({
      cash_pledge: 0,
      is_hr: 1,
      employee_name: "سامر سماري",
      job_title: "مساعد مشرف عقاري",
      employee_id: EMPLOYEE_ID,
      employee: { ...backendEmployee(), gender: "male" },
      items: [{ address: "لابتوب", quantity: 2, description: "Dell", notes: "جديد" }],
    }),
  ) as CustodyDetails;

  it("shows the custody and employee information, like the design (no amount, no items)", () => {
    const html = render(<CustodyDetailsView custody={custody} />);
    for (const text of [
      "تفاصيل العهدة",
      "معلومات العهدة",
      "معلومات الموظف",
      "مكان الاستلام",
      "ضمن الشركة",
      "2026-05-10",
      "هل العهدة نقدية ؟",
      "لا",
      "نعم",
      "سامر سماري",
      "مساعد مشرف عقاري",
      "966550611111",
      "ذكر",
    ]) {
      expect(html, text).toContain(text);
    }
    // The design shows neither the amount nor the items (they stay in the API).
    expect(html).not.toContain('data-fact="amount"');
    expect(html).not.toContain("لابتوب");
    expect(html).not.toContain("data-item=");
    expect(html).toContain('href="/business/accounting/custody"');
    expect(html).not.toContain("style=");
  });

  it("shows a cash custody without its amount (design) and renders in English", () => {
    const cash = { ...custody, cash: true, amount: 300, items: [] };
    const html = render(<CustodyDetailsView custody={cash} />);
    expect(html).not.toContain("300.00 SAR");
    expect(html).not.toContain('data-fact="amount"');
    expect(render(<CustodyDetailsView custody={cash} />, "en")).toContain("Male");
  });

  it("says when the custody is missing or failed", () => {
    expect(render(<CustodyMissing state="not_found" />)).toContain("هذه العهدة غير موجودة.");
    const error = render(<CustodyMissing state="error" />);
    expect(error).toContain('role="alert"');
    expect(error).toContain("تعذّر تحميل العهدة.");
  });
});

describe("custody form checks and body", () => {
  const form = (entries: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(entries)) data.append(key, value);
    return data;
  };

  it("parses the switches and the items in order", () => {
    const values = parseCustodyForm(
      form({
        cash: "1",
        amount: "150.5",
        isHr: "0",
        employeeName: "شادي",
        "items.3.title": "B",
        "items.1.title": "A",
        "items.1.quantity": "2",
      }),
    );
    expect(values).toMatchObject({ cash: true, isHr: false, employeeName: "شادي" });
    expect(values.items.map((item) => item.title)).toEqual(["A", "B"]);
  });

  it("builds the body of a cash HR custody (empty items left out)", () => {
    const values: CustodyValues = {
      ...newCustodyValues(),
      amount: "150.50",
      employeeId: EMPLOYEE_ID,
      date: "2026-05-10",
      place: " ضمن الشركة ",
      items: [
        { title: "لابتوب", quantity: "2", description: "", notes: "" },
        { title: "", quantity: "", description: "", notes: "" },
      ],
    };
    expect(checkCustodyForm(values)).toEqual({
      ok: true,
      body: {
        cash_pledge: true,
        is_hr: true,
        amount: 150.5,
        employee_id: EMPLOYEE_ID,
        date: "2026-05-10",
        receive_place: "ضمن الشركة",
        data_pledge: [{ address: "لابتوب", quantity: 2, description: null, notes: null }],
      },
    });
  });

  it("builds the body of a typed employee without cash", () => {
    const checked = checkCustodyForm({
      ...newCustodyValues(),
      cash: false,
      amount: "abc",
      isHr: false,
      employeeName: "شادي",
      jobTitle: "مدير",
      items: [],
    });
    expect(checked).toEqual({
      ok: true,
      body: {
        cash_pledge: false,
        is_hr: false,
        employee_name: "شادي",
        job_title: "مدير",
        data_pledge: [],
      },
    });
  });

  it("marks the wrong fields", () => {
    const checked = checkCustodyForm({
      ...newCustodyValues(),
      amount: "-1",
      employeeId: "nope",
      date: "2026-02-30",
      items: [{ title: "x", quantity: "1.5", description: "", notes: "y".repeat(256) }],
    });
    expect(checked).toEqual({
      ok: false,
      fieldErrors: {
        amount: { code: "number" },
        employeeId: { code: "employee" },
        date: { code: "date" },
        "items.0.quantity": { code: "integer" },
        "items.0.notes": { code: "too_long" },
      },
    });
    const missing = checkCustodyForm({ ...newCustodyValues(), isHr: false });
    expect(missing).toMatchObject({
      ok: false,
      fieldErrors: { amount: { code: "required" }, employeeName: { code: "required" } },
    });
  });
});
