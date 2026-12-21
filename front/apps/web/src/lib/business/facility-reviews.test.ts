import { describe, expect, it } from "vitest";
import { facilityDataOf, filterFacilityRows, parseFacilityFilters, toFacilityRow } from "./reviews";

describe("facility reviews mapping", () => {
  const raw = {
    id: "r1",
    unique_id: "BN000010",
    reason: "خدمة ممتازة",
    rating: "4.5",
    created_at: "2026-04-26T10:22:00.000Z",
    UserOrdinary: { user_name: "سالم السالم", company_name: "شركة", image: null },
  };

  it("maps one review row from the my_reviews shape", () => {
    expect(toFacilityRow(raw, "ar")).toEqual({
      id: "r1",
      number: "BN000010",
      reviewer: "سالم السالم",
      reviewerSub: "شركة",
      rating: 4.5,
      text: "خدمة ممتازة",
      createdAt: "2026-04-26T10:22:00.000Z",
    });
  });

  it("clamps the rating to 0..5 and drops rows without an id", () => {
    expect(toFacilityRow({ ...raw, rating: "9" }, "ar")?.rating).toBe(5);
    expect(toFacilityRow({ ...raw, id: "" }, "ar")).toBeNull();
  });

  it("reads the average and count, newest row first", () => {
    const data = facilityDataOf(
      {
        average_rating: 4.6,
        review_count: 2,
        reviews: [
          { ...raw, id: "old" },
          { ...raw, id: "new" },
        ],
      },
      "ar",
    );
    expect(data?.average).toBe(4.6);
    expect(data?.count).toBe(2);
    expect(data?.rows.map((r) => r.id)).toEqual(["new", "old"]);
  });

  it("returns null when the body is not the expected shape", () => {
    expect(facilityDataOf({ reviews: "nope" }, "ar")).toBeNull();
  });

  it("filters rows by reviewer, id or comment (a leading # is ignored)", () => {
    const rows = facilityDataOf({ average_rating: 0, review_count: 1, reviews: [raw] }, "ar")!.rows;
    expect(filterFacilityRows(rows, "#BN000010")).toHaveLength(1);
    expect(filterFacilityRows(rows, "ممتازة")).toHaveLength(1);
    expect(filterFacilityRows(rows, "لا يوجد")).toHaveLength(0);
    expect(filterFacilityRows(rows, null)).toHaveLength(1);
  });

  it("parses the search and page params and hidden columns", () => {
    expect(parseFacilityFilters({ search: " منشأة ", page: "3", hide: "date,rating" })).toEqual({
      search: "منشأة",
      hide: ["rating", "date"],
      page: 3,
    });
    expect(parseFacilityFilters({}).page).toBe(1);
  });
});
