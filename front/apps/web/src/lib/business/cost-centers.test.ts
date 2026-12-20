import { describe, expect, it } from "vitest";
import {
  checkCostCenter,
  costCenterBody,
  costCenterValuesOf,
  costCentersHref,
  costCentersPageOf,
  costCentersQuery,
  filtersOfCostCentersHref,
  noCostCenterFilters,
  parseCostCenterDialog,
  parseCostCenterFilters,
  parseCostCenterNotice,
  toggledCostCenterColumns,
  type CostCenterValues,
} from "./cost-centers";

const ID = "7d3c1f50-6f0e-4a59-9a3b-2d7c1a0e5b11";
const ID2 = "0b9f4c2e-1d2a-4f3b-8c5d-6e7f8a9b0c1d";

/** A cost center as the backend's apiRow shows it. */
const backendCenter = (over: Record<string, unknown> = {}) => ({
  id: ID,
  unique_id: "CC001",
  user_id: "u1",
  name: "فرع الرياض",
  code: "CC-01",
  ...over,
});

describe("cost center list URLs", () => {
  it("reads and writes the filters and dialogs", () => {
    const f = parseCostCenterFilters({ search: " فرع ", hide: "code,x", page: "2" });
    expect(f).toEqual({ search: "فرع", hide: ["code"], page: 2 });
    expect(filtersOfCostCentersHref(costCentersHref(f))).toEqual(f);
    expect(filtersOfCostCentersHref("/business/other")).toEqual(noCostCenterFilters);
    expect(
      costCentersHref(noCostCenterFilters, { dialog: { type: "delete", ids: [ID, ID2] } }),
    ).toBe(`/business/accounting/cost-centers?delete=${ID}&delete=${ID2}`);
    expect(parseCostCenterDialog({ delete: [ID, "nope", ID] })).toEqual({
      type: "delete",
      ids: [ID],
    });
    expect(parseCostCenterDialog({ edit: ID })).toEqual({ type: "edit", id: ID });
    expect(parseCostCenterDialog({ edit: "x" })).toBeNull();
    expect(parseCostCenterDialog({ add: "1" })).toEqual({ type: "add" });
    expect(parseCostCenterNotice({ notice: "deleted" })).toBe("deleted");
    expect(costCentersQuery({ ...noCostCenterFilters, search: "#CC001" })).toBe(
      "page=1&per_page=10&search=%23CC001",
    );
    expect(toggledCostCenterColumns([], "code")).toEqual(["code"]);
    // At least one column always stays.
    expect(toggledCostCenterColumns([], "number")).toEqual(["number"]);
  });

  it("maps a Laravel page and a plain array", () => {
    const page = costCentersPageOf({
      data: [backendCenter(), { nope: 1 }],
      total: 1,
      current_page: 1,
      last_page: 1,
    });
    expect(page?.rows).toEqual([{ id: ID, number: "CC001", name: "فرع الرياض", code: "CC-01" }]);
    // Without per_page the backend answers a plain array.
    const array = costCentersPageOf([backendCenter({ id: ID2, code: "CC-02" })]);
    expect(array).toEqual({
      rows: [{ id: ID2, number: "CC001", name: "فرع الرياض", code: "CC-02" }],
      total: 1,
      page: 1,
      lastPage: 1,
    });
    expect(costCentersPageOf({ nope: 1 })).toBeNull();
  });
});

describe("the cost center dialog", () => {
  const values = (over: Partial<CostCenterValues> = {}): CostCenterValues => ({
    name: "فرع جدة",
    code: "CC-03",
    ...over,
  });

  it("starts from the row", () => {
    const row = costCentersPageOf({ data: [backendCenter()] })!.rows[0]!;
    expect(costCenterValuesOf(row)).toEqual({ name: "فرع الرياض", code: "CC-01" });
    expect(costCenterValuesOf(null)).toEqual({ name: "", code: "" });
  });

  it("requires both fields and caps their length", () => {
    expect(checkCostCenter(values())).toEqual({});
    expect(checkCostCenter(values({ name: " ", code: "" }))).toEqual({
      name: "required",
      code: "required",
    });
    expect(checkCostCenter(values({ code: "x".repeat(256) }))).toEqual({ code: "tooLong" });
  });

  it("builds the backend body (trimmed)", () => {
    expect(costCenterBody(values({ name: " فرع جدة ", code: " CC-03 " }))).toEqual({
      name: "فرع جدة",
      code: "CC-03",
    });
  });
});
