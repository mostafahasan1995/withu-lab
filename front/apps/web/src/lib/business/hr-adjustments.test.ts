import { describe, expect, it } from "vitest";
import {
  ADVANCE_ID,
  backendAdvance,
  backendBonus,
  backendDeduction,
  backendEmployee,
  EMPLOYEE_ID,
} from "@/test/business-hr-adjustments";
import { pageOf } from "@/test/business-pricing";
import {
  advanceValues,
  bonusValues,
  checkAdjustment,
  checkAdvance,
  deductionValues,
  saudiMobile,
} from "./hr-adjustment-forms";
import {
  advanceStatusOf,
  employeeNameOf,
  employeeOptionsOf,
  localMobile,
  toAdvanceRow,
  toBonusRow,
  toDeductionRow,
} from "./hr-adjustment-rows";
import {
  filtersOfHrAdjustHref,
  hrAdjustHref,
  hrAdjustListQuery,
  noHrAdjustFilters,
  parseHrAdjustDialog,
  parseHrAdjustFilters,
  parseHrAdjustNotice,
  toggledHrAdjustColumns,
} from "./hr-adjustments";

/** A readable number (written apart: "#" + 6 digits reads as a colour). */
const NUMBER = "000010";

describe("HR pay-adjustment list URLs", () => {
  it("reads the URL and drops anything invalid", () => {
    expect(
      parseHrAdjustFilters("deductions", {
        search: `  #${NUMBER} `,
        hide: "phone,bogus,number",
        page: "3",
      }),
    ).toEqual({ search: `#${NUMBER}`, hide: ["number", "phone"], page: 3 });
    expect(parseHrAdjustFilters("bonuses", { hide: "number,status", page: "-2" })).toEqual(
      noHrAdjustFilters,
    );
    expect(parseHrAdjustFilters("advances", { hide: "status", page: "x" }).hide).toEqual([
      "status",
    ]);
    expect(parseHrAdjustNotice({ notice: "deleted" })).toBe("deleted");
    expect(parseHrAdjustNotice({ notice: "conflict" })).toBeNull();
  });

  it("reads one dialog: delete, then edit, then add", () => {
    expect(parseHrAdjustDialog({ add: "1", edit: "abc", delete: "def" })).toEqual({
      type: "delete",
      id: "def",
    });
    expect(parseHrAdjustDialog({ add: "1", edit: "abc" })).toEqual({ type: "edit", id: "abc" });
    expect(parseHrAdjustDialog({ add: "1" })).toEqual({ type: "add" });
    expect(parseHrAdjustDialog({ edit: "../x" })).toBeNull();
  });

  it("builds hrefs, keeps them on the list and toggles columns", () => {
    const f = { search: "سالم", hide: ["phone" as const], page: 2 };
    const href = hrAdjustHref("bonuses", f, { dialog: { type: "edit", id: "a1" } });
    expect(href).toBe(
      `/business/hr/bonuses?search=${encodeURIComponent("سالم")}&hide=phone&page=2&edit=a1`,
    );
    expect(filtersOfHrAdjustHref("bonuses", hrAdjustHref("bonuses", f))).toEqual(f);
    expect(filtersOfHrAdjustHref("bonuses", "https://evil.test/business/hr/bonuses")).toEqual(
      noHrAdjustFilters,
    );
    expect(filtersOfHrAdjustHref("advances", hrAdjustHref("bonuses", f))).toEqual(
      noHrAdjustFilters,
    );
    expect(hrAdjustHref("advances", noHrAdjustFilters, { notice: "created" })).toBe(
      "/business/hr/advances?notice=created",
    );
    expect(toggledHrAdjustColumns("advances", ["date"], "number")).toEqual(["number", "date"]);
    expect(toggledHrAdjustColumns("advances", ["number", "date"], "number")).toEqual(["date"]);
  });

  it("asks the backend for the page and the search without '#'", () => {
    expect(hrAdjustListQuery({ search: `#${NUMBER}`, hide: [], page: 2 })).toBe(
      "page=2&per_page=10&search=000010",
    );
    expect(hrAdjustListQuery(noHrAdjustFilters)).toBe("page=1&per_page=10");
  });
});

describe("HR pay-adjustment rows", () => {
  it("maps a bonus and a deduction with their employee", () => {
    expect(toBonusRow(backendBonus())).toEqual({
      id: backendBonus().id,
      number: "BNS000010",
      employeeId: EMPLOYEE_ID,
      employeeName: "سالم سليم",
      jobTitle: "مساعد مشرف عقاري",
      phone: "966550611111",
      amount: 10,
      date: "2026-04-24",
      type: "awarding",
      description: "عمل اضافي",
    });
    expect(toDeductionRow(backendDeduction({ type: "bogus" }))?.type).toBe("others");
    expect(toBonusRow({ id: "x" })).toBeNull();
  });

  it("maps an advance with the name, job and phone saved with it", () => {
    expect(toAdvanceRow(backendAdvance())).toEqual({
      id: ADVANCE_ID,
      number: "000010",
      employeeId: EMPLOYEE_ID,
      employeeName: "ahmad",
      jobTitle: "مساعد مشرف عقاري",
      phone: "966598737583",
      amount: 100,
      monthly: 10,
      date: "2026-04-24",
      start: "2026-05-01",
      end: "2026-12-01",
    });
  });

  it("names employees by first and last name, else by login", () => {
    expect(employeeNameOf(backendEmployee())).toBe("سالم سليم");
    expect(employeeNameOf(backendEmployee({ first_name: null, last_name: " " }))).toBe("ahmad");
    expect(employeeOptionsOf(pageOf([backendEmployee(), { bogus: true }]))).toEqual([
      { id: EMPLOYEE_ID, name: "سالم سليم", jobTitle: "مساعد مشرف عقاري", phone: "966550611111" },
    ]);
  });

  it("tells the repayment state from the days", () => {
    const row = { start: "2026-05-01", end: "2026-12-01" };
    expect(advanceStatusOf(row, "2026-04-30")).toBe("upcoming");
    expect(advanceStatusOf(row, "2026-05-01")).toBe("repaying");
    expect(advanceStatusOf(row, "2026-12-01")).toBe("repaying");
    expect(advanceStatusOf(row, "2026-12-02")).toBe("done");
    expect(advanceStatusOf({ start: null, end: "2026-12-01" }, "2026-05-01")).toBeNull();
  });
});

describe("HR pay-adjustment dialogs", () => {
  it("checks a bonus like the backend and sends the description even when empty", () => {
    expect(
      checkAdjustment("bonuses", {
        employeeId: EMPLOYEE_ID,
        amount: "150.5",
        type: "commission",
        date: "2026-05-20",
        description: "",
      }),
    ).toEqual({
      ok: true,
      body: {
        employee_id: EMPLOYEE_ID,
        value: 150.5,
        type: "commission",
        date: "2026-05-20",
        description: "",
      },
    });
    expect(
      checkAdjustment("bonuses", {
        employeeId: "",
        amount: "-1",
        type: "violation_system",
        date: "2026-02-30",
        description: "x".repeat(256),
      }),
    ).toEqual({
      ok: false,
      fieldErrors: {
        employeeId: { code: "required" },
        amount: { code: "number" },
        type: { code: "required" },
        date: { code: "date" },
        description: { code: "too_long" },
      },
    });
    expect(
      checkAdjustment("deductions", {
        employeeId: "nope",
        amount: "100000000",
        type: "violation_system",
        date: "",
      }),
    ).toEqual({
      ok: false,
      fieldErrors: {
        employeeId: { code: "employee" },
        amount: { code: "too_big" },
        date: { code: "required" },
      },
    });
  });

  it("checks an advance: Saudi mobile, amounts and the repayment order", () => {
    const values = {
      employeeId: EMPLOYEE_ID,
      jobTitle: "إشراف عقاري",
      phone: "55 061 0408",
      amount: "100",
      monthly: "10",
      date: "2026-10-10",
      start: "2026-10-10",
      end: "2027-03-10",
    };
    expect(checkAdvance(values)).toEqual({
      ok: true,
      body: {
        employee_id: EMPLOYEE_ID,
        job_name: "إشراف عقاري",
        phone: "966550610408",
        advance_amount: 100,
        discount_amount: 10,
        date: "2026-10-10",
        start_date: "2026-10-10",
        end_date: "2027-03-10",
      },
    });
    expect(checkAdvance({ ...values, phone: "12345", end: "2026-10-09", jobTitle: "" })).toEqual({
      ok: false,
      fieldErrors: {
        jobTitle: { code: "required" },
        phone: { code: "phone" },
        end: { code: "order" },
      },
    });
    expect(saudiMobile("0550610408")).toBe("966550610408");
    expect(saudiMobile("966550610408")).toBe("966550610408");
    expect(saudiMobile("+1 555")).toBeNull();
    expect(localMobile("966550610408")).toBe("550610408");
  });

  it("fills the dialogs from a row, or with the design's first type", () => {
    expect(bonusValues(null)).toEqual({ type: "awarding" });
    expect(deductionValues(null)).toEqual({ type: "violation_system" });
    const bonus = toBonusRow(backendBonus());
    expect(bonusValues(bonus)).toMatchObject({ employeeId: EMPLOYEE_ID, amount: "10" });
    expect(advanceValues(toAdvanceRow(backendAdvance()))).toEqual({
      employeeId: EMPLOYEE_ID,
      jobTitle: "مساعد مشرف عقاري",
      phone: "598737583",
      amount: "100",
      monthly: "10",
      date: "2026-04-24",
      start: "2026-05-01",
      end: "2026-12-01",
    });
  });
});
