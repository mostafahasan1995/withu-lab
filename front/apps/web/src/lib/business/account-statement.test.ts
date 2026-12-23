import { describe, expect, it } from "vitest";
import {
  normalisePhone,
  parseStatementFilters,
  statementCellText,
  statementDataOf,
  statementHref,
  statementQuery,
  statementSearchParams,
  statementTotalsCells,
  toStatementSums,
} from "./account-statement";

const SAR = "SAR";

describe("parseStatementFilters", () => {
  it("reads search and a valid date range", () => {
    expect(
      parseStatementFilters({ search: " BN000009 ", from: "2026-11-01", to: "2026-11-30" }),
    ).toEqual({ search: "BN000009", from: "2026-11-01", to: "2026-11-30" });
  });

  it("drops invalid values and swaps a reversed range", () => {
    expect(parseStatementFilters({ from: "2026-13-40", to: "nope" })).toEqual({
      search: null,
      from: null,
      to: null,
    });
    expect(parseStatementFilters({ from: "2026-11-30", to: "2026-11-01" })).toEqual({
      search: null,
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });

  it("takes the first value of a repeated param and caps the search length", () => {
    expect(parseStatementFilters({ search: ["first", "second"] }).search).toBe("first");
    expect(parseStatementFilters({ search: "x".repeat(200) }).search).toHaveLength(100);
  });
});

describe("normalisePhone", () => {
  it("normalises every accepted Saudi mobile form to 9665XXXXXXXX", () => {
    expect(normalisePhone("0512345678")).toBe("966512345678");
    expect(normalisePhone("512345678")).toBe("966512345678");
    expect(normalisePhone("966512345678")).toBe("966512345678");
    expect(normalisePhone("+966 51 234 5678")).toBe("966512345678");
    expect(normalisePhone("05-1234-5678")).toBe("966512345678");
  });

  it("rejects anything that is not a Saudi mobile", () => {
    expect(normalisePhone("BN000009")).toBeNull();
    expect(normalisePhone("12345")).toBeNull();
    expect(normalisePhone("0412345678")).toBeNull();
  });
});

describe("statementSearchParams (phone vs booking number)", () => {
  it("sends a Saudi mobile as a normalised phone", () => {
    expect(statementSearchParams("0512345678")).toEqual({ phone: "966512345678" });
  });

  it("sends anything else as a booking number, with a leading # dropped", () => {
    expect(statementSearchParams("BN000009")).toEqual({ unique_reservation: "BN000009" });
    expect(statementSearchParams("#BN000009")).toEqual({ unique_reservation: "BN000009" });
  });

  it("sends nothing for an empty search", () => {
    expect(statementSearchParams(null)).toEqual({});
    expect(statementSearchParams("  ")).toEqual({});
  });
});

describe("statementQuery", () => {
  it("builds the backend query from the heuristic and the dates", () => {
    expect(statementQuery({ search: "0512345678", from: "2026-11-01", to: "2026-11-30" })).toBe(
      "phone=966512345678&from=2026-11-01&to=2026-11-30",
    );
    expect(statementQuery({ search: "BN9", from: null, to: null })).toBe("unique_reservation=BN9");
    expect(statementQuery({ search: null, from: null, to: null })).toBe("");
  });
});

describe("statementHref", () => {
  it("keeps only the set filters", () => {
    expect(statementHref({ search: null, from: null, to: null })).toBe(
      "/business/account-statement",
    );
    expect(statementHref({ search: "BN9", from: "2026-11-01", to: null })).toBe(
      "/business/account-statement?search=BN9&from=2026-11-01",
    );
  });
});

// A business (non-admin) response: the admin-only per-row fields come back null, the sums are set.
const businessBody = {
  data: [
    {
      id: "row-1",
      unique_reservation: "BN000009",
      tenant_name: "سالم السالم",
      total_price: "10.00",
      net_price: "10.00",
      received_amount_lessor: "10.00",
      lessor_commission_tax_amount: "10.00",
      lessor_commission: 10,
      tenant_commission: 15,
      final_price: null,
      received_amount: null,
      tenant_commission_tax_amount: null,
      date: "2026-11-24T06:30:00.000000Z",
      created_at: "2026-11-24T06:30:00.000000Z",
    },
  ],
  sums: {
    final_price: "0.00",
    total_price: "10.00",
    net_price: "10.00",
    received_amount: "0.00",
    received_amount_lessor: "10.00",
    tenant_commission_tax_amount: "0.00",
    lessor_commission_tax_amount: "10.00",
  },
};

describe("statementDataOf", () => {
  it("parses the rows and sums of a business response", () => {
    const parsed = statementDataOf(businessBody);
    expect(parsed).not.toBeNull();
    expect(parsed?.rows).toHaveLength(1);
    expect(parsed?.rows[0]).toMatchObject({
      id: "row-1",
      reservation: "BN000009",
      guest: "سالم السالم",
      total: 10,
      ownerCommission: 10,
      commissionTax: 10,
      net: 10,
      receivedForOwner: 10,
    });
    expect(parsed?.sums).toEqual({
      commissionTax: 10,
      receivedForOwner: 10,
      net: 10,
      totalBookings: 10,
    });
  });

  it("drops rows without an id and rejects a bad shape", () => {
    expect(statementDataOf({ data: [{ unique_reservation: "x" }], sums: {} })?.rows).toHaveLength(
      0,
    );
    expect(statementDataOf({ foo: 1 })).toBeNull();
    expect(statementDataOf(null)).toBeNull();
  });

  it("reads zero sums when the sums object is missing", () => {
    expect(toStatementSums(undefined)).toEqual({
      commissionTax: 0,
      receivedForOwner: 0,
      net: 0,
      totalBookings: 0,
    });
  });
});

describe("statementCellText", () => {
  const row = statementDataOf(businessBody)!.rows[0]!;

  it("formats each column the way the design shows it", () => {
    expect(statementCellText(row, "reservation", SAR)).toBe("BN000009");
    expect(statementCellText(row, "guest", SAR)).toBe("سالم السالم");
    expect(statementCellText(row, "total", SAR)).toBe("10.00 SAR");
    expect(statementCellText(row, "ownerCommission", SAR)).toBe("10%");
    expect(statementCellText(row, "receivedForOwner", SAR)).toBe("10.00 SAR");
    // created_at 06:30 UTC is 09:30 in Riyadh, still 24 Nov; shown DD/MM/YYYY.
    expect(statementCellText(row, "date", SAR)).toBe("24/11/2026");
  });

  it("shows a dash for a missing commission percent, guest or booking number", () => {
    const bare = statementDataOf({
      data: [{ id: "x" }],
      sums: {},
    })!.rows[0]!;
    expect(statementCellText(bare, "reservation", SAR)).toBe("-");
    expect(statementCellText(bare, "guest", SAR)).toBe("-");
    expect(statementCellText(bare, "ownerCommission", SAR)).toBe("-");
    expect(statementCellText(bare, "date", SAR)).toBe("-");
  });
});

describe("statementTotalsCells", () => {
  it("puts the label under the guest column and the money sums under their columns", () => {
    const sums = { commissionTax: 10, receivedForOwner: 10, net: 10, totalBookings: 10 };
    expect(statementTotalsCells(sums, SAR, "المجموع")).toEqual([
      "",
      "المجموع",
      "10.00 SAR",
      "",
      "10.00 SAR",
      "10.00 SAR",
      "10.00 SAR",
      "",
    ]);
  });
});
