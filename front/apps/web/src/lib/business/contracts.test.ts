import { describe, expect, it } from "vitest";
import { backendContract, CONTRACT_ID } from "@/test/business-contracts";
import {
  contractFormValues,
  contractRowsOf,
  contractsHref,
  editContractHref,
  filtersOfHref,
  isContractFieldValid,
  listContracts,
  newContractHref,
  noContractFilters,
  parseContractFilters,
  parseContractNotice,
  parseDeleteParam,
  showContractFailure,
  toContractRow,
  toggledColumns,
  type ContractRow,
} from "./contracts";

const row = (n: number, over: Partial<ContractRow> = {}): ContractRow => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  number: String(n),
  name: `Contract ${n}`,
  description: "d",
  content: "<p>c</p>",
  active: n % 2 === 1,
  createdAt: `2026-11-${String(n).padStart(2, "0")}T09:00:00.000000Z`,
  ...over,
});

describe("contract rows", () => {
  it("maps the backend row (snake_case) and skips rows without an id", () => {
    expect(toContractRow(backendContract())).toEqual({
      id: CONTRACT_ID,
      number: "10",
      name: "سالم السالم",
      description: "شقة سكنية",
      content: "<p>عقد جديد مخصص للاختبار</p>",
      active: true,
      createdAt: "2026-11-30T10:00:00.000000Z",
    });
    expect(toContractRow(backendContract({ unique_id: 7, active: 0 }))).toMatchObject({
      number: "7",
      active: false,
    });
    expect(toContractRow({ name: "x" })).toBeNull();
    expect(contractRowsOf([backendContract(), null, { id: "" }])).toHaveLength(1);
    expect(contractRowsOf({ data: [backendContract()] })).toHaveLength(1);
    expect(contractRowsOf("nope")).toEqual([]);
  });

  it("fills the form from a saved contract, or empty", () => {
    expect(contractFormValues(null)).toEqual({ name: "", description: "", content: "" });
    const saved = toContractRow(backendContract());
    expect(contractFormValues(saved)).toEqual({
      name: "سالم السالم",
      description: "شقة سكنية",
      content: "<p>عقد جديد مخصص للاختبار</p>",
    });
  });
});

describe("contract filters and links", () => {
  it("reads the URL and drops anything invalid", () => {
    expect(parseContractFilters({})).toEqual(noContractFilters);
    expect(
      parseContractFilters({
        status: "inactive",
        search: "  #12 ",
        sort: "oldest",
        hide: "status,bogus,number",
        page: "3",
      }),
    ).toEqual({
      status: "inactive",
      search: "#12",
      sort: "oldest",
      hide: ["number", "status"],
      page: 3,
    });
    expect(parseContractFilters({ status: "x", sort: "y", page: "-2" })).toEqual(noContractFilters);
    expect(parseContractNotice({ notice: "deleted" })).toBe("deleted");
    expect(parseContractNotice({ notice: "hacked" })).toBeNull();
    expect(parseDeleteParam({ delete: CONTRACT_ID })).toBe(CONTRACT_ID);
    expect(parseDeleteParam({ delete: "../x" })).toBeNull();
  });

  it("builds list, new and edit links", () => {
    expect(contractsHref(noContractFilters)).toBe("/business/contracts");
    const f = parseContractFilters({ status: "active", search: "1", sort: "oldest", hide: "name" });
    expect(contractsHref({ ...f, page: 2 }, { notice: "updated", remove: CONTRACT_ID })).toBe(
      `/business/contracts?status=active&search=1&sort=oldest&hide=name&page=2&notice=updated&delete=${CONTRACT_ID}`,
    );
    expect(newContractHref).toBe("/business/contracts/new");
    expect(editContractHref(CONTRACT_ID)).toBe(`/business/contracts/${CONTRACT_ID}/edit`);
  });

  it("reads the filters back from a list link, and nothing else", () => {
    const f = parseContractFilters({ status: "active", page: "2", hide: "description" });
    expect(filtersOfHref(contractsHref(f, { remove: CONTRACT_ID }))).toEqual(f);
    expect(filtersOfHref("https://evil.example/business/contracts?status=active")).toEqual(
      noContractFilters,
    );
    expect(filtersOfHref("/business/contractsX?status=active")).toEqual(noContractFilters);
    expect(filtersOfHref(null)).toEqual(noContractFilters);
  });

  it("shows or hides one column at a time, in table order", () => {
    expect(toggledColumns([], "status")).toEqual(["status"]);
    expect(toggledColumns(["status"], "number")).toEqual(["number", "status"]);
    expect(toggledColumns(["number", "status"], "status")).toEqual(["number"]);
  });
});

describe("listing contracts", () => {
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => row(n));

  it("sorts newest first and pages by ten", () => {
    const first = listContracts(all, noContractFilters);
    expect(first.rows.map((r) => r.number)).toEqual([
      "12",
      "11",
      "10",
      "9",
      "8",
      "7",
      "6",
      "5",
      "4",
      "3",
    ]);
    expect(first).toMatchObject({ total: 12, page: 1, lastPage: 2, perPage: 10 });
    const second = listContracts(all, { ...noContractFilters, page: 2 });
    expect(second.rows.map((r) => r.number)).toEqual(["2", "1"]);
    // A page past the end shows the last one.
    expect(listContracts(all, { ...noContractFilters, page: 9 }).page).toBe(2);
    const oldest = listContracts(all, { ...noContractFilters, sort: "oldest" });
    expect(oldest.rows[0]?.number).toBe("1");
  });

  it("filters by the status tab and by contract number", () => {
    const active = listContracts(all, { ...noContractFilters, status: "active" });
    expect(active.total).toBe(6);
    expect(active.rows.every((r) => r.active)).toBe(true);
    const inactive = listContracts(all, { ...noContractFilters, status: "inactive" });
    expect(inactive.rows.every((r) => !r.active)).toBe(true);
    expect(
      listContracts(all, { ...noContractFilters, search: "#1" }).rows.map((r) => r.number),
    ).toEqual(["12", "11", "10", "1"]);
    expect(
      listContracts(all, { ...noContractFilters, search: "1", status: "inactive" }).total,
    ).toBe(2);
    expect(listContracts(all, { ...noContractFilters, search: "99" })).toMatchObject({
      rows: [],
      total: 0,
      page: 1,
      lastPage: 1,
    });
    // Rows without a number never match a search.
    expect(
      listContracts([row(1, { number: null })], { ...noContractFilters, search: "1" }).total,
    ).toBe(0);
  });

  it("keeps the backend order for equal times", () => {
    const same = [row(1, { createdAt: null }), row(2, { createdAt: null })];
    expect(listContracts(same, noContractFilters).rows.map((r) => r.number)).toEqual(["2", "1"]);
    expect(
      listContracts(same, { ...noContractFilters, sort: "oldest" }).rows.map((r) => r.number),
    ).toEqual(["1", "2"]);
  });
});

describe("form errors clear once fixed", () => {
  it("knows when a marked field became valid", () => {
    expect(isContractFieldValid("name", "  ")).toBe(false);
    expect(isContractFieldValid("name", " عقد ")).toBe(true);
    expect(isContractFieldValid("description", "x".repeat(255))).toBe(true);
    expect(isContractFieldValid("description", "x".repeat(256))).toBe(false);
    expect(isContractFieldValid("content", "<p><br></p>")).toBe(false);
    expect(isContractFieldValid("content", "<p>بند</p>")).toBe(true);
  });

  it("hides the banner of a field check when no marked field is left", () => {
    expect(showContractFailure(undefined, 0)).toBe(false);
    expect(showContractFailure("invalid", 2)).toBe(true);
    expect(showContractFailure("invalid", 0)).toBe(false);
    expect(showContractFailure("backend", 0)).toBe(false);
    // Other texts of the backend, a session or a network error stay until the next save.
    expect(showContractFailure("backend", 0, "Oops")).toBe(true);
    expect(showContractFailure("session", 0)).toBe(true);
    expect(showContractFailure("unavailable", 0)).toBe(true);
  });
});
