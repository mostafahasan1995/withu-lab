import { describe, expect, it } from "vitest";
import { mockActiveUnits, mockBusinessBookings } from "@/mocks/business";
import {
  countdownParts,
  formatDay,
  formatNumber,
  initialOf,
  money,
  riyadhDayOf,
  timeOf,
} from "./format";
import { accountRedirect, businessRedirect } from "./guard";
import {
  bookingRowsOf,
  customerNamesOf,
  profileName,
  toBookingDetails,
  toBookingRow,
  totalOf,
} from "./map";
import { confirmedRevenue, isUpcoming, mockOverview } from "./overview";
import { isOpenRequest, refuseProblemOf } from "./requests";
import {
  backendQuery,
  bookingsHref,
  matchesFilters,
  noFilters,
  pageOf,
  pageWindow,
  parseFilters,
  parseSelected,
} from "./query";

const UUID = "0b6c1c9e-0000-4000-8000-000000000001";

describe("business guards", () => {
  it("sends guests to login and back to the business area afterwards", () => {
    expect(businessRedirect(null, "ar", "/ar/business")).toBe(
      "/ar/login/business?next=%2Far%2Fbusiness",
    );
  });

  it("sends ordinary users to their account page and lets business accounts in", () => {
    expect(businessRedirect({ actor: "ordinary" }, "en", "/en/business")).toBe("/en/account");
    expect(businessRedirect({ actor: "business" }, "ar", "/ar/business")).toBeNull();
  });

  it("moves business accounts from /account to /business, nobody else", () => {
    expect(accountRedirect({ actor: "business" }, "ar")).toBe("/ar/business");
    expect(accountRedirect({ actor: "ordinary" }, "ar")).toBeNull();
    expect(accountRedirect(null, "en")).toBeNull();
  });
});

describe("URL search params -> filters", () => {
  it("reads status, dates and page", () => {
    expect(
      parseFilters({ status: "accept", from: "2026-12-01", to: "2026-12-31", page: "3" }),
    ).toEqual({
      search: null,
      sort: "latest",
      status: "accept",
      from: "2026-12-01",
      to: "2026-12-31",
      page: 3,
    });
  });

  it("drops invalid values instead of failing and swaps a reversed range", () => {
    expect(
      parseFilters({ status: "deleted", from: "2026-02-30", to: "tomorrow", page: "-2" }),
    ).toEqual(noFilters);
    expect(parseFilters({ page: ["2", "5"], status: ["cancel"] })).toEqual({
      ...noFilters,
      status: "cancel",
      page: 2,
    });
    const f = parseFilters({ from: "2026-12-31", to: "2026-12-01" });
    expect([f.from, f.to]).toEqual(["2026-12-01", "2026-12-31"]);
  });

  it("reads the open booking", () => {
    expect(parseSelected({ booking: UUID })).toBe(UUID);
    expect(parseSelected({ booking: "../etc" })).toBeNull();
    expect(parseSelected({})).toBeNull();
  });
});

describe("filters -> GET /business/reservation query", () => {
  it("sends page, per_page and the backend filter names", () => {
    const query = backendQuery({
      status: "payment_pending",
      from: "2026-12-01",
      to: "2026-12-31",
      page: 2,
    });
    expect(Object.fromEntries(new URLSearchParams(query))).toEqual({
      page: "2",
      per_page: "10",
      status: "payment_pending",
      from_date: "2026-12-01",
      to_date: "2026-12-31 23:59:59",
    });
    expect(backendQuery(noFilters)).toBe("page=1&per_page=10");
  });
});

describe("page links", () => {
  it("keeps the filters in the URL and drops defaults", () => {
    expect(bookingsHref(noFilters)).toBe("/business/bookings");
    expect(bookingsHref({ ...noFilters, status: "cancel", page: 2 })).toBe(
      "/business/bookings?status=cancel&page=2",
    );
    expect(bookingsHref({ ...noFilters, from: "2026-12-01" }, { booking: "abc" })).toBe(
      "/business/bookings?from=2026-12-01&booking=abc",
    );
  });

  it("shows a window of page numbers with gaps", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(1, 20)).toEqual([1, 2, null, 20]);
    expect(pageWindow(10, 20)).toEqual([1, null, 9, 10, 11, null, 20]);
  });
});

describe("mock data filtered and paged like the backend", () => {
  const rows = mockBusinessBookings("en");

  it("filters by status, check-in from and check-out by", () => {
    expect(rows.filter((r) => matchesFilters(r, { ...noFilters, status: "cancel" }))).toHaveLength(
      2,
    );
    const inRange = rows.filter((r) =>
      matchesFilters(r, { ...noFilters, from: "2026-12-01", to: "2026-12-12" }),
    );
    expect(inRange.map((r) => r.code)).toEqual(["WU-2010", "WU-2009", "WU-2008", "WU-2007"]);
  });

  it("pages the rows and clamps a page past the end", () => {
    const first = pageOf(rows, 1);
    expect([first.rows.length, first.total, first.lastPage]).toEqual([10, 12, 2]);
    const past = pageOf(rows, 9);
    expect([past.page, past.rows.length]).toEqual([2, 2]);
    expect(pageOf([], 1)).toMatchObject({ rows: [], total: 0, page: 1, lastPage: 1 });
  });
});

describe("backend reservation -> view models", () => {
  const listRow = {
    id: UUID,
    unique_id: "BN000123",
    status: "accept",
    reservation_source: "reception",
    rent_type: "day",
    num_days: 2,
    num_hours: 0,
    from: "2026-12-03 16:00:00",
    to: "2026-12-05 12:00:00",
    final_price: "1450.5",
    user_ordinary: { username: "سارة", phone: "+966552345678" },
    property: { name: "Areej Resort", translated_data: { name: "منتجع أريج" } },
    units: [{ title: "Areej Chalet", translated_data: null }],
    can_cancel: true,
  };

  it("maps a business/reservation list row", () => {
    expect(toBookingRow(listRow, "ar")).toEqual({
      id: UUID,
      code: "BN000123",
      guest: "سارة",
      phone: "+966552345678",
      unit: "Areej Chalet",
      property: "منتجع أريج",
      checkIn: "2026-12-03 16:00:00",
      checkOut: "2026-12-05 12:00:00",
      duration: { unit: "nights", count: 2 },
      amount: 1450.5,
      status: "accept",
      source: "reception",
      createdAt: null,
      received: null,
      paymentDueIn: null,
      refused: false,
      refusalReason: null,
    });
  });

  it("reads the payment deadline and the refusal of a booking request", () => {
    const waiting = toBookingRow(
      { ...listRow, status: "payment_pending", payment_due_in: 3599.7, refused_at: null },
      "ar",
    );
    expect(waiting).toMatchObject({ paymentDueIn: 3599, refused: false, refusalReason: null });
    expect(
      toBookingRow({ ...listRow, status: "payment_pending", payment_due_in: -5 }, "ar"),
    ).toMatchObject({ paymentDueIn: 0 });
    // Only a booking waiting for its payment has a deadline; only a cancelled one a refusal.
    expect(
      toBookingRow({ ...listRow, status: "accept", payment_due_in: 10 }, "ar")?.paymentDueIn,
    ).toBeNull();
    expect(
      toBookingRow(
        {
          ...listRow,
          status: "cancel",
          refused_at: "2026-12-14T10:00:00.000000Z",
          refusal_reason: " مغلق للصيانة ",
        },
        "ar",
      ),
    ).toMatchObject({ refused: true, refusalReason: "مغلق للصيانة" });
    expect(toBookingRow({ ...listRow, status: "cancel", refused_at: null }, "ar")).toMatchObject({
      refused: false,
    });
  });

  it("reads hourly rent, company guests, translated titles and skips bad rows", () => {
    const row = toBookingRow(
      {
        id: "x1",
        status: "pending",
        rent_type: "hour",
        num_hours: 5,
        user_ordinary: { company_name: "ACME" },
        units: [{ title: { ar: "شاليه", en: "Chalet" } }],
      },
      "en",
    );
    expect(row?.duration).toEqual({ unit: "hours", count: 5 });
    expect(row?.guest).toBe("ACME");
    expect(row?.unit).toBe("Chalet");
    expect(row?.code).toBe("x1");
    expect(toBookingRow({ id: "x2", status: "weird" }, "en")).toBeNull();
    expect(toBookingRow({ status: "accept" }, "en")).toBeNull();
  });

  it("maps a business/reservation/:id body for the drawer", () => {
    const details = toBookingDetails(
      {
        ...listRow,
        escorts: 3,
        escorts_child: 1,
        total_price: "1261.3",
        rent_discount_amount: "0",
        state_tax_amount: "189.2",
        insurance: "0",
        received_amount: "1450.5",
        remaining_amount: "0",
        created_at: "2026-11-20T21:30:00.000000Z",
        user_ordinary: { username: "Sarah", email: "s@example.com" },
        property: { name: "Areej Resort", location: { city: "Riyadh" } },
        units: [{ title: "Chalet A" }, { title: "Chalet B" }],
      },
      "en",
    );
    expect(details).toMatchObject({
      guest: "Sarah",
      guestEmail: "s@example.com",
      escorts: 3,
      escortsChild: 1,
      city: "Riyadh",
      units: ["Chalet A", "Chalet B"],
      price: { total: 1261.3, discount: 0, tax: 189.2, final: 1450.5, received: 1450.5 },
      createdAt: "2026-11-20T21:30:00.000000Z",
    });
  });

  it("names guests from their account, then the owner's customer list, then the phone", () => {
    const names = customerNamesOf({
      data: [
        { user_ordinary_id: "o1", username: "سارة القحطاني" },
        { user_ordinary_id: "o2", company_name: "ACME" },
        { username: "without an account id" },
      ],
    });
    expect([...names]).toEqual([
      ["o1", "سارة القحطاني"],
      ["o2", "ACME"],
    ]);
    const guest = (row: Record<string, unknown>) =>
      toBookingRow({ id: "r1", status: "accept", ...row }, "ar", names)?.guest;
    expect(guest({ user_ordinary_id: "o1", user_ordinary: { id: "o1", phone: "0552" } })).toBe(
      "سارة القحطاني",
    );
    expect(guest({ user_ordinary: { id: "o2", username: null } })).toBe("ACME");
    expect(guest({ user_ordinary_id: "o1", user_ordinary: { username: "Own name" } })).toBe(
      "Own name",
    );
    expect(guest({ user_ordinary: { id: "o9", phone: "0552345678" } })).toBe("0552345678");
    expect(guest({})).toBe("-");
    expect(customerNamesOf(null).size).toBe(0);
  });

  it("reads pages, plain arrays, totals and the profile name", () => {
    expect(bookingRowsOf({ data: [listRow, { id: "bad" }] }, "en")).toHaveLength(1);
    expect(bookingRowsOf([listRow], "en")).toHaveLength(1);
    expect(bookingRowsOf(null, "en")).toEqual([]);
    expect(totalOf({ total: 7, data: [] })).toBe(7);
    expect(totalOf([1, 2])).toBe(2);
    expect(totalOf("x")).toBeNull();
    expect(profileName({ user: { company_name: " Areej Co ", username: "a" } })).toBe("Areej Co");
    expect(profileName({ user: { company_name: null, username: null } })).toBeNull();
  });
});

describe("overview numbers", () => {
  const rows = mockBusinessBookings("ar");

  it("counts confirmed stays from today on and sums confirmed revenue", () => {
    expect(rows.filter((r) => isUpcoming(r, "2026-11-28")).map((r) => r.code)).toEqual([
      "WU-2011",
      "WU-2009",
      "WU-2008",
      "WU-2006",
    ]);
    expect(confirmedRevenue(rows)).toBe(15020);
    expect(confirmedRevenue([])).toBe(0);
  });

  it("builds the mock overview, every number marked as mock", () => {
    const data = mockOverview("ar", "2026-11-28");
    expect(data).toMatchObject({
      state: "ok",
      stats: { totalBookings: 12, upcoming: 4, revenue: 15020, activeUnits: mockActiveUnits },
    });
    if (data.state !== "ok") throw new Error("expected ok");
    expect(data.recent.map((r) => r.code)).toEqual([
      "WU-2012",
      "WU-2011",
      "WU-2010",
      "WU-2009",
      "WU-2008",
    ]);
    expect(new Set(Object.values(data.sources))).toEqual(new Set(["mock"]));
  });
});

describe("formatting", () => {
  it("formats days, times, amounts and initials", () => {
    expect(formatDay("2026-12-03 14:00:00")).toBe("03/12/2026");
    expect(formatDay(null)).toBe("-");
    expect(timeOf("2026-12-03 16:00:00")).toBe("16:00");
    expect(timeOf("2026-12-03")).toBeNull();
    // 21:30 UTC is already the next day in Riyadh (UTC+3).
    expect(riyadhDayOf("2026-11-20T21:30:00.000000Z")).toBe("2026-11-21");
    expect(riyadhDayOf(new Date("2026-11-28T20:59:00Z"))).toBe("2026-11-28");
    expect(riyadhDayOf(null)).toBeNull();
    expect(money(1450.5, "SAR")).toBe("1,450.5 SAR");
    expect(money(null, "SAR")).toBe("-");
    expect(formatNumber(15040)).toBe("15,040");
    expect(initialOf(" عبدالله")).toBe("ع");
  });
});

describe("booking requests and the payment countdown", () => {
  it("splits the seconds left into two-digit hours, minutes and seconds", () => {
    expect(countdownParts(85491)).toEqual({ hours: "23", minutes: "44", secs: "51" });
    expect(countdownParts(86400)).toEqual({ hours: "24", minutes: "00", secs: "00" });
    expect(countdownParts(59.9)).toEqual({ hours: "00", minutes: "00", secs: "59" });
    expect(countdownParts(-3)).toEqual({ hours: "00", minutes: "00", secs: "00" });
    expect(countdownParts(Number.NaN)).toEqual({ hours: "00", minutes: "00", secs: "00" });
  });

  it("only offers accept / refuse on a request that waits for the owner", () => {
    expect(isOpenRequest({ status: "pending" })).toBe(true);
    for (const status of ["accept", "payment_pending", "cancel"] as const) {
      expect(isOpenRequest({ status })).toBe(false);
    }
  });

  it("names the backend's refusals of a refusal", () => {
    expect(refuseProblemOf("The reservation date has passed and cannot be canceled.")).toBe(
      "passed",
    );
    expect(refuseProblemOf("The reservation has already been canceled.")).toBe("already_cancelled");
    expect(refuseProblemOf("Something else")).toBeNull();
    expect(refuseProblemOf(undefined)).toBeNull();
  });
});
