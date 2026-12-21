import { describe, expect, it } from "vitest";
import {
  checkEasy,
  easyBody,
  easyHref,
  easyListQuery,
  easyValuesOf,
  filtersOfEasyHref,
  noEasyFilters,
  parseEasyDialog,
  parseEasyFilters,
  parseEasyNotice,
  toJournalEasyRow,
  toggledEasyColumns,
  type EasyValues,
} from "./journals-easy";

const ID = "7d3c1f50-6f0e-4a59-9a3b-2d7c1a0e5b11";
const FROM = "0b9f4c2e-1d2a-4f3b-8c5d-6e7f8a9b0c1d";
const TO = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

/** An easy journal as the backend's present() shows it. */
const backendRow = (over: Record<string, unknown> = {}) => ({
  id: ID,
  unique_id: "PYT000001",
  type: "Transfer_Money",
  date: "2026-04-24T00:00:00.000Z",
  amount: "10.00",
  description: "إيداع",
  from_account: { id: FROM, name: "الأراضي", parent_id: null },
  to_account: { id: TO, name: "العقارات", parent_id: null },
  ...over,
});

describe("easy journal list URLs", () => {
  it("reads and writes the filters and dialogs", () => {
    const f = parseEasyFilters({ search: " إيداع ", hide: "to,x", page: "2" });
    expect(f).toEqual({ search: "إيداع", hide: ["to"], page: 2 });
    expect(filtersOfEasyHref(easyHref(f))).toEqual(f);
    expect(filtersOfEasyHref("/business/other")).toEqual(noEasyFilters);
    expect(easyHref(noEasyFilters, { dialog: { type: "edit", id: ID } })).toBe(
      `/business/accounting/journals/easy?edit=${ID}`,
    );
    expect(parseEasyDialog({ add: "1" })).toEqual({ type: "add" });
    expect(parseEasyDialog({ edit: ID })).toEqual({ type: "edit", id: ID });
    expect(parseEasyDialog({ edit: "x" })).toBeNull();
    expect(parseEasyNotice({ notice: "updated" })).toBe("updated");
    expect(parseEasyNotice({ notice: "deleted" })).toBeNull();
    // At least one column always stays.
    expect(toggledEasyColumns([], "to")).toEqual(["to"]);
  });

  it("builds the backend query with the generic search", () => {
    expect(easyListQuery(noEasyFilters)).toBe("page=1&per_page=10");
    const q = new URLSearchParams(easyListQuery({ ...noEasyFilters, search: "#PYT" }));
    expect(q.get("searchInfo[search]")).toBe("PYT");
    expect(q.getAll("searchInfo[search_on_columns][]")).toEqual(["unique_id", "description"]);
  });

  it("maps a backend row (nested accounts, ISO date)", () => {
    const row = toJournalEasyRow(backendRow());
    expect(row).toEqual({
      id: ID,
      number: "PYT000001",
      type: "Transfer_Money",
      fromId: FROM,
      fromName: "الأراضي",
      toId: TO,
      toName: "العقارات",
      description: "إيداع",
      date: "2026-04-24",
      amount: 10,
    });
    expect(toJournalEasyRow({ nope: 1 })).toBeNull();
    // An unknown type is dropped (the UI only labels the known ones).
    expect(toJournalEasyRow(backendRow({ type: "What" }))?.type).toBeNull();
  });
});

describe("easy journal validation", () => {
  const valid: EasyValues = {
    type: "Transfer_Money",
    from_account: FROM,
    to_account: TO,
    amount: "10.5",
    date: "2026-04-24",
    description: "x",
  };

  it("requires the type, both accounts, a positive amount and a date", () => {
    expect(checkEasy(valid)).toEqual({});
    expect(checkEasy({ ...valid, type: "" }).type).toBe("required");
    expect(checkEasy({ ...valid, from_account: "" }).from_account).toBe("required");
    expect(checkEasy({ ...valid, amount: "0" }).amount).toBe("invalidAmount");
    expect(checkEasy({ ...valid, amount: "1.234" }).amount).toBe("invalidAmount");
    expect(checkEasy({ ...valid, date: "" }).date).toBe("required");
    expect(checkEasy({ ...valid, to_account: FROM }).to_account).toBe("sameAccount");
  });

  it("builds the JSON body and reads a row into values", () => {
    expect(easyBody(valid)).toEqual({
      type: "Transfer_Money",
      from_account: FROM,
      to_account: TO,
      amount: "10.5",
      date: "2026-04-24",
      description: "x",
    });
    expect(easyBody({ ...valid, description: "  " }).description).toBeNull();
    const row = toJournalEasyRow(backendRow());
    expect(easyValuesOf(row)).toEqual({
      type: "Transfer_Money",
      from_account: FROM,
      to_account: TO,
      amount: "10",
      date: "2026-04-24",
      description: "إيداع",
    });
    expect(easyValuesOf(null).type).toBe("");
  });
});
