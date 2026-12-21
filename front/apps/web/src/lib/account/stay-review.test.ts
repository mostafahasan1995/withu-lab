import { describe, expect, it } from "vitest";
import { myBookingRowsOf, myBookingsHref } from "./bookings";
import {
  checkStayReview,
  emptyStayReview,
  formatOverall,
  overallOf,
  REVIEW_TEXT_MAX,
  reviewUnitOf,
  UNIT_CRITERIA,
  type StayReviewValues,
} from "./stay-review";
import { noFilters } from "@/lib/business/query";

/** The design's example: 4, 2, 1, 4, 3 (2.8), the host 4 stars. */
const filled: StayReviewValues = {
  cleanliness: 4,
  accuracy: 2,
  check_in: 1,
  communication: 4,
  value: 3,
  host_rating: 4,
  reason: "  وحدة نظيفة  ",
  host_reason: " تجاوب سريع ",
};

describe("rate your stay: overall rating", () => {
  it("is the average of the five, to one decimal (4, 2, 1, 4, 3 -> 2.8)", () => {
    expect(overallOf(filled)).toBe(2.8);
    expect(formatOverall(overallOf(filled))).toBe("2.8");
    expect(formatOverall(overallOf({ ...filled, check_in: 4, accuracy: 4, value: 4 }))).toBe("4.0");
  });

  it("follows the criteria chosen so far, and shows a dash before the first", () => {
    expect(overallOf(emptyStayReview)).toBeNull();
    expect(formatOverall(null)).toBe("–");
    expect(overallOf({ ...emptyStayReview, cleanliness: 5 })).toBe(5);
    expect(overallOf({ ...emptyStayReview, cleanliness: 5, accuracy: 2 })).toBe(3.5);
    expect(overallOf({ ...emptyStayReview, cleanliness: 4, accuracy: 4, value: 5 })).toBe(4.3);
  });
});

describe("rate your stay: the form", () => {
  it("lists every missing required field in the window's order", () => {
    const empty = checkStayReview(emptyStayReview);
    expect(empty).toEqual({
      ok: false,
      missing: [...UNIT_CRITERIA, "host_rating", "host_reason"],
    });
    expect(checkStayReview({ ...filled, accuracy: null, host_reason: "   " })).toEqual({
      ok: false,
      missing: ["accuracy", "host_reason"],
    });
    // Only whole stars 1..5.
    expect(checkStayReview({ ...filled, value: 6 })).toEqual({ ok: false, missing: ["value"] });
    expect(checkStayReview({ ...filled, value: 2.5 })).toEqual({ ok: false, missing: ["value"] });
  });

  it("sends the five scores, the trimmed comment, the host rating and its reason", () => {
    expect(checkStayReview(filled)).toEqual({
      ok: true,
      body: {
        cleanliness: 4,
        accuracy: 2,
        check_in: 1,
        communication: 4,
        value: 3,
        reason: "وحدة نظيفة",
        host_rating: 4,
        host_reason: "تجاوب سريع",
      },
    });
  });

  it("leaves the optional comment out when it is empty, and cuts long texts", () => {
    const checked = checkStayReview({ ...filled, reason: "  ", host_reason: "x".repeat(1500) });
    expect(checked.ok && checked.body).not.toHaveProperty("reason");
    expect(checked.ok && checked.body.host_reason).toHaveLength(REVIEW_TEXT_MAX);
  });
});

describe("rate your stay: the bookings list", () => {
  const row = (extra: Record<string, unknown>) => ({
    id: "b1",
    unique_id: "BN000010",
    status: "accept",
    final_price: "200",
    from: "2026-11-20 15:00:00",
    to: "2026-11-23 12:00:00",
    created_at: "2026-11-01T10:00:00.000000Z",
    units: [{ title: "شقة غير مفروشة" }],
    property: {
      name: "عمارة العليا",
      location: { city: "الرياض", street: "شارع العليا", neighborhood: "العليا" },
    },
    ...extra,
  });

  it("offers the review only when the backend says the booking can be reviewed", () => {
    const rows = myBookingRowsOf(
      {
        data: [
          row({ id: "b1", can_review: true, reviewed: false }),
          row({ id: "b2", can_review: false, reviewed: true }),
          row({ id: "b3" }),
        ],
      },
      "ar",
    );
    expect(rows.map((r) => [r.id, r.canReview])).toEqual([
      ["b1", true],
      ["b2", false],
      ["b3", false],
    ]);
    expect(rows[0]?.reviewUnit).toEqual({
      title: "شقة غير مفروشة",
      address: "الرياض-شارع العليا-العليا",
    });
  });

  it("names the unit (else the property) and drops missing address parts", () => {
    expect(reviewUnitOf(row({ units: [], property: { name: "عمارة" } }), "ar")).toEqual({
      title: "عمارة",
      address: null,
    });
    expect(
      reviewUnitOf(row({ property: { location: { city: "جدة", street: null } } }), "ar"),
    ).toEqual({ title: "شقة غير مفروشة", address: "جدة" });
    expect(reviewUnitOf({ units: [], property: {} }, "ar")).toBeNull();
  });

  it("brings the list back with the 'review sent' note", () => {
    expect(myBookingsHref({ ...noFilters, status: "accept" }, { notice: "reviewed" })).toBe(
      "/account/bookings?status=accept&notice=reviewed",
    );
  });
});
