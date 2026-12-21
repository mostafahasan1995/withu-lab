import { describe, expect, it } from "vitest";
import { cellOf, csvOf, exportBody, moneyText, tsvOf } from "./hr-cells";
import {
  currentMonth,
  filtersOfHrHref,
  hrHref,
  hrListQuery,
  hrPageOf,
  noHrFilters,
  pageOfAll,
  parseHrDialog,
  parseHrFilters,
  parseHrNotice,
  payrollQuery,
  payrollYears,
  toggledHrColumns,
} from "./hr-records";
import { checkAttendance, checkBenefit, checkPlan } from "./hr-records-forms";
import {
  accountOptionsOf,
  employeeOptionsOf,
  hoursMinutes,
  salaryRowsOf,
  toAttendanceRow,
  toBenefitRow,
  toPlanRow,
} from "./hr-records-rows";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const ID_2 = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const NOW = new Date("2026-12-03T08:00:00Z");
const labels = { currency: "SAR", reason: (r: string) => `R:${r}` };

describe("HR list filters and URLs", () => {
  it("reads the URL and drops anything invalid", () => {
    expect(
      parseHrFilters("attendance", { search: "  huda ", hide: "date,bogus,entry", page: "3" }, NOW),
    ).toEqual({ search: "huda", hide: ["date", "entry"], page: 3, year: null, month: null });
    expect(parseHrFilters("insurance", { page: "-2", search: "   " }, NOW)).toEqual({
      search: null,
      hide: [],
      page: 1,
      year: null,
      month: null,
    });
  });

  it("salaries default to this month in app time and keep a valid year and month", () => {
    expect(currentMonth(new Date("2026-12-31T22:30:00Z"))).toEqual({ year: 2027, month: 1 });
    expect(parseHrFilters("salaries", {}, NOW)).toMatchObject({ year: 2026, month: 12 });
    expect(parseHrFilters("salaries", { year: "2025", month: "3" }, NOW)).toMatchObject({
      year: 2025,
      month: 3,
    });
    expect(parseHrFilters("salaries", { year: "1999", month: "13" }, NOW)).toMatchObject({
      year: 2026,
      month: 12,
    });
    expect(payrollYears(NOW)[0]).toBe(2027);
    expect(payrollYears(NOW).at(-1)).toBe(2020);
  });

  it("builds hrefs and reads them back from a form's `back`", () => {
    const f = { ...noHrFilters("salaries", NOW), search: "ali", hide: ["net" as const], page: 2 };
    const href = hrHref("salaries", f);
    expect(href).toBe("/business/hr/salaries?year=2026&month=12&search=ali&hide=net&page=2");
    expect(filtersOfHrHref("salaries", href, NOW)).toEqual(f);
    expect(filtersOfHrHref("insurance", "https://evil.example/x", NOW)).toEqual(
      noHrFilters("insurance", NOW),
    );
    expect(
      hrHref("insurance", noHrFilters("insurance"), { dialog: { type: "edit", id: ID } }),
    ).toBe(`/business/hr/insurance?edit=${ID}`);
    expect(
      hrHref("insurance", noHrFilters("insurance"), {
        notice: "deleted",
        dialog: { type: "delete", id: ID },
      }),
    ).toBe(`/business/hr/insurance?notice=deleted&delete=${ID}`);
  });

  it("opens only the dialogs a list has", () => {
    expect(parseHrDialog("insurance", { delete: ID, edit: ID_2 })).toEqual({
      type: "delete",
      id: ID,
    });
    expect(parseHrDialog("insurance", { edit: ID })).toEqual({ type: "edit", id: ID });
    expect(parseHrDialog("attendance", { add: "1" })).toEqual({ type: "add" });
    expect(parseHrDialog("attendance", { edit: ID })).toBeNull();
    expect(parseHrDialog("salaries", { add: "1" })).toBeNull();
    expect(parseHrNotice({ notice: "created" })).toBe("created");
    expect(parseHrNotice({ notice: "hacked" })).toBeNull();
  });

  it("toggles columns in the list's order and builds the backend queries", () => {
    expect(toggledHrColumns("insurance", ["date"], "name")).toEqual(["name", "date"]);
    expect(toggledHrColumns("insurance", ["name", "date"], "name")).toEqual(["date"]);
    expect(hrListQuery({ ...noHrFilters("entitlements"), search: "#12", page: 2 })).toBe(
      "page=2&per_page=10&search=12",
    );
    expect(payrollQuery(parseHrFilters("salaries", { year: "2025", month: "3" }, NOW))).toBe(
      "year=2025&month=3",
    );
  });

  it("pages a Laravel body and an unpaged list", () => {
    expect(
      hrPageOf({ data: [{ id: ID }, 5], total: 11, current_page: 2, last_page: 2 }, (r) =>
        typeof r === "object" ? r : null,
      ),
    ).toEqual({ rows: [{ id: ID }], total: 11, page: 2, lastPage: 2 });
    expect(hrPageOf([], () => null)).toBeNull();
    const all = Array.from({ length: 23 }, (_, i) => i);
    expect(pageOfAll(all, 3)).toEqual({ rows: [20, 21, 22], total: 23, page: 3, lastPage: 3 });
    expect(pageOfAll(all, 9).page).toBe(3);
    expect(pageOfAll([], 1)).toEqual({ rows: [], total: 0, page: 1, lastPage: 1 });
  });
});

describe("HR rows from the backend", () => {
  it("reads an attendance day with its employee", () => {
    expect(
      toAttendanceRow({
        id: ID,
        date: "2026-04-24",
        entry_time: "14:51:00",
        exit_time: "17:51:00",
        duration: "03:00:00",
        employee: {
          first_name: "Huda",
          last_name: "Saleh",
          employee_name: "huda1",
          job_title: "Guard",
        },
      }),
    ).toEqual({
      id: ID,
      employee: "Huda Saleh",
      jobTitle: "Guard",
      date: "2026-04-24",
      entry: "14:51:00",
      exit: "17:51:00",
      duration: "03:00:00",
    });
    expect(toAttendanceRow({ id: ID, employee: { employee_name: "login" } })?.employee).toBe(
      "login",
    );
    expect(toAttendanceRow({})).toBeNull();
  });

  it("reads the payroll lines the backend computed", () => {
    const rows = salaryRowsOf([
      {
        employee: {
          id: ID,
          name: "huda1",
          first_name: "Huda",
          last_name: null,
          salary: "4800.00",
          transportation_allowance: "300.00",
          housing_allowance: "500.00",
          profit_commission: "0",
        },
        total_delays: { hours: "0", minutes: "30", total_amount: "150", ratePerMinute: "5" },
        work_hours: "25.5",
        overtime_hours: { hours: "1", minutes: "30", total_amount: "1800", ratePerMinute: "20" },
        total_rewards: "300.5",
        total_discounts: "50",
        total_social_insurance: "516.75",
        total_advances: "400",
        total_pledges: "75",
        total_salary: "7100.5",
      },
      { employee: null },
    ]);
    expect(rows).toHaveLength(1);
    const row = rows?.[0];
    expect(row).toMatchObject({
      employee: "Huda",
      salary: 4800,
      delay: { hours: 0, minutes: 30, amount: 150 },
      overtime: { hours: 1, minutes: 30, amount: 1800 },
      workHours: 25.5,
      pledges: 75,
      socialInsurance: 516.75,
      net: 7100.5,
    });
    // Older backends send no social insurance: 0.
    expect(salaryRowsOf([{ employee: { id: ID } }])?.[0]?.socialInsurance).toBe(0);
    expect(salaryRowsOf({})).toBeNull();
    expect(hoursMinutes(25.5)).toEqual({ hours: 25, minutes: 30 });
    expect(hoursMinutes(7.83)).toEqual({ hours: 7, minutes: 50 });
    if (!row) throw new Error("no row");
    expect(cellOf("salaries", row, "workHours", labels)).toBe("25h 30m");
    expect(cellOf("salaries", row, "delayTime", labels)).toBe("0h 30m");
    expect(cellOf("salaries", row, "net", labels)).toBe("7,100.50 SAR");
    expect(cellOf("salaries", row, "socialInsurance", labels)).toBe("516.75 SAR");
  });

  it("reads a benefit and a plan with its accounts", () => {
    const benefit = toBenefitRow({
      id: ID,
      unique_id: "10",
      reason: "contract_ended",
      date: "2026-02-20",
      amount: "10.00",
      note: "test",
      employee: { id: ID_2, employee_name: "ahmad", first_name: null, last_name: null },
    });
    expect(benefit).toEqual({
      id: ID,
      number: "10",
      employee: "ahmad",
      reason: "contract_ended",
      date: "2026-02-20",
      amount: 10,
      note: "test",
    });
    if (!benefit) throw new Error("no benefit");
    expect(cellOf("entitlements", benefit, "reason", labels)).toBe("R:contract_ended");
    expect(cellOf("entitlements", benefit, "date", labels)).toBe("20/02/2026");
    expect(toBenefitRow({ id: ID, reason: "fired" })?.reason).toBeNull();

    const raw = {
      id: ID,
      unique_id: "INS3",
      name: "GOSI",
      employee_share: "9.75",
      company_share: "11.75",
      account_tree_deductions: ID_2,
      account_tree_expenses: ID,
      deductions_account: { id: ID_2, code: "1", name_ar: "الأصول", name_en: "Assets" },
      expenses_account: null,
      created_at: "2026-04-24 10:00:00",
    };
    const plan = toPlanRow(raw, "ar");
    expect(plan).toMatchObject({
      number: "INS3",
      employeeShare: 9.75,
      deductions: { id: ID_2, code: "1", name: "الأصول" },
      expenses: { id: ID, code: null, name: null },
      created: "2026-04-24",
    });
    expect(toPlanRow(raw, "en")?.deductions?.name).toBe("Assets");
    if (!plan) throw new Error("no plan");
    expect(cellOf("insurance", plan, "deductionsAccount", labels)).toBe("1 - الأصول");
    expect(cellOf("insurance", plan, "expensesAccount", labels)).toBe(ID);
    expect(cellOf("insurance", plan, "employeeShare", labels)).toBe("9.75 SAR");
    expect(cellOf("insurance", plan, "number", labels)).toBe("#INS3");
  });

  it("lists the employees and flattens the chart of accounts", () => {
    expect(
      employeeOptionsOf({
        data: [
          {
            id: ID,
            first_name: "Huda",
            last_name: "Saleh",
            nationality: "Saudi",
            account_number: "SA03 8000",
          },
          { id: ID_2, employee_name: "ali" },
          { nope: true },
        ],
      }),
    ).toEqual([
      { id: ID, name: "Huda Saleh", nationality: "Saudi", iban: "SA03 8000" },
      { id: ID_2, name: "ali", nationality: null, iban: null },
    ]);
    expect(
      accountOptionsOf([
        {
          id: "a",
          code: "1",
          name: "الأصول",
          children: [{ id: "b", code: "11", name: "النقد", children: [] }],
        },
        { id: "c", code: "2", name: "الخصوم" },
      ]),
    ).toEqual([
      { id: "a", label: "1 - الأصول" },
      { id: "b", label: "11 - النقد" },
      { id: "c", label: "2 - الخصوم" },
    ]);
  });
});

describe("HR dialog checks and bodies", () => {
  it("attendance: every field, the exit after the entry and both places", () => {
    expect(checkAttendance({})).toEqual({
      ok: false,
      fieldErrors: {
        employeeId: { code: "required" },
        date: { code: "required" },
        entry: { code: "required" },
        exit: { code: "required" },
        entryLocation: { code: "location" },
        exitLocation: { code: "location" },
      },
    });
    const values = {
      employeeId: ID,
      date: "2026-04-24",
      entry: "09:00",
      exit: "08:59",
      entryLat: "24.713600",
      entryLng: "46.675300",
      exitLat: "95",
      exitLng: "46.6",
    };
    expect(checkAttendance(values)).toEqual({
      ok: false,
      fieldErrors: { exit: { code: "time_order" }, exitLocation: { code: "location" } },
    });
    expect(checkAttendance({ ...values, exit: "17:30:00", exitLat: "24.7" })).toEqual({
      ok: true,
      body: {
        employee_id: ID,
        date: "2026-04-24",
        entry_time: "09:00",
        latitude_entry: "24.713600",
        longitude_entry: "46.675300",
        exit_time: "17:30",
        latitude_exit: "24.7",
        longitude_exit: "46.6",
      },
    });
  });

  it("benefit: reason from the list, amount, date and a note", () => {
    expect(
      checkBenefit({ employeeId: ID, reason: "fired", amount: "-1", date: "x", note: "" }),
    ).toEqual({
      ok: false,
      fieldErrors: {
        reason: { code: "required" },
        amount: { code: "min" },
        date: { code: "date" },
        note: { code: "required" },
      },
    });
    expect(
      checkBenefit({
        employeeId: ID,
        reason: "resignation",
        amount: "12500.75",
        date: "2026-03-31",
        note: " Moved ",
      }),
    ).toEqual({
      ok: true,
      body: {
        employee_id: ID,
        reason: "resignation",
        amount: 12500.75,
        date: "2026-03-31",
        note: "Moved",
      },
    });
  });

  it("plan: name, two shares and two accounts", () => {
    expect(checkPlan({ name: "x".repeat(256), employeeShare: "1.234", companyShare: "" })).toEqual({
      ok: false,
      fieldErrors: {
        name: { code: "too_long" },
        employeeShare: { code: "number" },
        companyShare: { code: "required" },
        deductionsAccount: { code: "required" },
        expensesAccount: { code: "required" },
      },
    });
    expect(
      checkPlan({
        name: "GOSI",
        employeeShare: "100",
        companyShare: "100",
        deductionsAccount: ID,
        expensesAccount: ID_2,
      }),
    ).toEqual({
      ok: true,
      body: {
        name: "GOSI",
        employee_share: 100,
        company_share: 100,
        account_tree_deductions: ID,
        account_tree_expenses: ID_2,
      },
    });
  });
});

describe("HR export", () => {
  it("writes the shown columns as tab text and as a safe CSV", () => {
    expect(moneyText(1450.5, "SAR")).toBe("1,450.50 SAR");
    expect(moneyText(null, "SAR")).toBe("-");
    const benefit = toBenefitRow({ id: ID, reason: "resignation", amount: "5", note: 'a,"b"\nc' });
    if (!benefit) throw new Error("no benefit");
    const body = exportBody("entitlements", [benefit], ["reason", "amount", "note"], labels);
    expect(body).toEqual([["R:resignation", "5.00 SAR", 'a,"b"\nc']]);
    expect(tsvOf(["A", "B", "C"], body)).toBe('A\tB\tC\nR:resignation\t5.00 SAR\ta,"b" c');
    expect(csvOf(["A"], [["=HYPERLINK(1)"], ["-5"], ['x,"y"']])).toBe(
      '﻿A\r\n\'=HYPERLINK(1)\r\n-5\r\n"x,""y"""\r\n',
    );
  });
});
