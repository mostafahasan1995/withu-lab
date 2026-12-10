import { describe, expect, it } from "vitest";
import {
  bankListHref,
  bankQuery,
  banksPageOf,
  bankValues,
  chartOptionsOf,
  checkBank,
  filtersOfBankHref,
  isIban,
  noBankFilters,
  normalizeIban,
  parseBankDialog,
  parseBankFilters,
  parseBankNotice,
  toBankRecord,
  toggledBankColumns,
} from "./bank-accounts";

const ID = "8c0f8f2e-6b1d-4f53-9a43-2f0a4c8e9b11";
const CHART = "5b7e1c3a-2d4f-4e6a-8b9c-0d1e2f3a4b5c";

const backendRow = (extra: Record<string, unknown> = {}) => ({
  id: ID,
  unique_id: "BN000010",
  bank_name: "بنك الرياض",
  account_name: "شركة معكم لبيوت العطلات",
  account_number: "900375842030004",
  iban_number: "SA9003758420300040000000",
  account_tree_bank: CHART,
  account_tree_network: null,
  user_id: "u1",
  ...extra,
});

describe("bank account filters and hrefs", () => {
  it("parses the URL and drops what is invalid; the IBAN column is hidden by default", () => {
    expect(parseBankFilters({})).toEqual(noBankFilters);
    expect(noBankFilters.hide).toEqual(["iban"]);
    expect(parseBankFilters({ q: "  رياض ", hide: "bankName,nope", page: "3" })).toEqual({
      q: "رياض",
      hide: ["bankName"],
      page: 3,
    });
    expect(parseBankFilters({ hide: "", page: "-1" })).toEqual({ q: null, hide: [], page: 1 });
    expect(parseBankNotice({ notice: "created" })).toBe("created");
    expect(parseBankNotice({ notice: "hacked" })).toBeNull();
    expect(parseBankDialog({ add: "1" })).toEqual({ type: "add" });
    expect(parseBankDialog({ edit: ID })).toEqual({ type: "edit", id: ID });
    expect(parseBankDialog({ delete: ID, edit: ID })).toEqual({ type: "delete", id: ID });
    expect(parseBankDialog({ edit: "x" })).toBeNull();
  });

  it("builds list hrefs that round-trip", () => {
    expect(bankListHref(noBankFilters)).toBe("/business/bank-accounts");
    const f = { q: "رياض", hide: [] as never[], page: 2 };
    const href = bankListHref(f, { dialog: { type: "edit", id: ID } });
    expect(href).toBe(`/business/bank-accounts?q=%D8%B1%D9%8A%D8%A7%D8%B6&hide=&page=2&edit=${ID}`);
    expect(filtersOfBankHref(bankListHref(f))).toEqual(f);
    expect(filtersOfBankHref("/elsewhere?q=1")).toEqual(noBankFilters);
    expect(bankListHref(noBankFilters, { notice: "deleted" })).toBe(
      "/business/bank-accounts?notice=deleted",
    );
    expect(toggledBankColumns(["iban"], "iban")).toEqual([]);
    expect(toggledBankColumns([], "accountName")).toEqual(["accountName"]);
  });

  it("sends the search (a # number as it is)", () => {
    expect(bankQuery({ q: "#BN00", hide: [], page: 2 })).toBe("page=2&per_page=10&search=%23BN00");
    expect(bankQuery(noBankFilters)).toBe("page=1&per_page=10");
  });
});

describe("bank account records", () => {
  it("maps a backend row and a page", () => {
    expect(toBankRecord(backendRow())).toEqual({
      id: ID,
      number: "BN000010",
      bankName: "بنك الرياض",
      accountName: "شركة معكم لبيوت العطلات",
      accountNumber: "900375842030004",
      iban: "SA9003758420300040000000",
      transferAccount: CHART,
      networkAccount: null,
    });
    expect(toBankRecord({ bank_name: "x" })).toBeNull();
    const page = banksPageOf({
      data: [backendRow(), "junk"],
      total: 11,
      current_page: 2,
      last_page: 2,
    });
    expect(page).toMatchObject({ total: 11, page: 2, lastPage: 2 });
    expect(page?.rows).toHaveLength(1);
    expect(banksPageOf([])).toBeNull();
  });

  it("labels the chart accounts with their code", () => {
    expect(
      chartOptionsOf([
        { id: CHART, code: "01.02.02.01", name: "النقدية في البنك" },
        { id: "x", name: "" },
      ]),
    ).toEqual([{ id: CHART, label: "01.02.02.01 – النقدية في البنك" }]);
    expect(chartOptionsOf(null)).toEqual([]);
  });
});

describe("bank account form", () => {
  it("checks the IBAN format only and normalises it", () => {
    expect(normalizeIban(" sa03 8000 0000 6080 1016 7519 ")).toBe("SA0380000000608010167519");
    expect(isIban("SA0380000000608010167519")).toBe(true);
    expect(isIban("GB82WEST12345698765432")).toBe(true);
    expect(isIban("SA03")).toBe(false);
    expect(isIban("1234567890123456")).toBe(false);
    expect(isIban(`SA03${"1".repeat(31)}`)).toBe(false);
  });

  it("requires the four text fields and builds the body", () => {
    expect(checkBank({})).toEqual({
      ok: false,
      fieldErrors: {
        bankName: { code: "required" },
        accountName: { code: "required" },
        accountNumber: { code: "required" },
        iban: { code: "required" },
      },
    });
    const bad = checkBank({
      bankName: "b",
      accountName: "a",
      accountNumber: "1",
      iban: "nope",
      transferAccount: "not-a-uuid",
      networkAccount: "",
    });
    expect(bad).toEqual({
      ok: false,
      fieldErrors: { iban: { code: "iban" }, transferAccount: { code: "account" } },
    });
    expect(
      checkBank({
        bankName: " بنك الرياض ",
        accountName: "شركة",
        accountNumber: "900375842030004",
        iban: "sa90 0375 8420 3000 4000 0000",
        transferAccount: CHART,
        networkAccount: "",
      }),
    ).toEqual({
      ok: true,
      body: {
        bank_name: "بنك الرياض",
        account_name: "شركة",
        account_number: "900375842030004",
        iban_number: "SA9003758420300040000000",
        account_tree_bank: CHART,
        account_tree_network: null,
      },
    });
    expect(
      checkBank({
        bankName: "x".repeat(256),
        accountName: "a",
        accountNumber: "1",
        iban: "SA0380000000608010167519",
      }),
    ).toEqual({
      ok: false,
      fieldErrors: { bankName: { code: "too_long" } },
    });
  });

  it("fills the edit dialog from a record", () => {
    const record = toBankRecord(backendRow());
    expect(bankValues(record)).toEqual({
      bankName: "بنك الرياض",
      accountName: "شركة معكم لبيوت العطلات",
      accountNumber: "900375842030004",
      iban: "SA9003758420300040000000",
      transferAccount: CHART,
      networkAccount: "",
    });
    expect(bankValues(null)).toEqual({});
  });
});
