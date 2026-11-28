import { describe, expect, it } from "vitest";
import { mockBookings } from "@/mocks/bookings";
import { money, riyadhDayOf, timeOf } from "./format";
import { toBookingDetails, toBookingRow } from "./map";
import {
  backendQuery,
  bookingsHref,
  matchesFilters,
  pageOf,
  pageWindow,
  parseFilters,
  parseSelected,
  searchesLocally,
} from "./query";
import type { BookingFilters } from "./types";

const none: BookingFilters = { q: "", status: null, from: null, to: null, page: 1 };
const UUID = "0b6c1c9e-0000-4000-8000-000000000001";

describe("URL search params -> filters", () => {
  it("reads every filter", () => {
    expect(
      parseFilters({
        q: "  BN0001 ",
        status: "pending",
        from: "2026-12-01",
        to: "2026-12-31",
        page: "3",
      }),
    ).toEqual({ q: "BN0001", status: "pending", from: "2026-12-01", to: "2026-12-31", page: 3 });
  });

  it("drops invalid values instead of failing", () => {
    expect(
      parseFilters({ status: "deleted", from: "2026-02-30", to: "tomorrow", page: "-2" }),
    ).toEqual(none);
    expect(parseFilters({ page: "abc", q: ["first", "second"] })).toEqual({ ...none, q: "first" });
    expect(parseFilters({ q: "x".repeat(300) }).q).toHaveLength(100);
  });

  it("swaps a reversed date range", () => {
    const f = parseFilters({ from: "2026-12-31", to: "2026-12-01" });
    expect([f.from, f.to]).toEqual(["2026-12-01", "2026-12-31"]);
  });

  it("reads the open booking", () => {
    expect(parseSelected({ booking: UUID })).toBe(UUID);
    expect(parseSelected({ booking: "../etc" })).toBeNull();
    expect(parseSelected({})).toBeNull();
  });
});

describe("filters -> GET /admin/reservation query", () => {
  it("sends page, per_page and the backend filter names", () => {
    const query = backendQuery({
      ...none,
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
  });

  it("sends a reservation id to the `id` filter", () => {
    expect(new URLSearchParams(backendQuery({ ...none, q: UUID })).get("id")).toBe(UUID);
    expect(searchesLocally({ ...none, q: UUID })).toBe(false);
  });

  it("scans the latest 100 rows for a text search (no backend search param)", () => {
    const params = new URLSearchParams(backendQuery({ ...none, q: "Sarah", page: 4 }));
    expect(params.get("page")).toBe("1");
    expect(params.get("per_page")).toBe("100");
    expect(params.has("q")).toBe(false);
    expect(params.has("search")).toBe(false);
  });
});

describe("page links", () => {
  it("keeps the filters in the URL and drops defaults", () => {
    expect(bookingsHref(none)).toBe("/bookings");
    expect(bookingsHref({ ...none, q: "سارة", status: "cancel", page: 2 })).toBe(
      "/bookings?q=%D8%B3%D8%A7%D8%B1%D8%A9&status=cancel&page=2",
    );
    expect(bookingsHref({ ...none, from: "2026-12-01" }, { booking: "abc" })).toBe(
      "/bookings?from=2026-12-01&booking=abc",
    );
  });

  it("shows a window of page numbers with gaps", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(1, 20)).toEqual([1, 2, null, 20]);
    expect(pageWindow(10, 20)).toEqual([1, null, 9, 10, 11, null, 20]);
    expect(pageWindow(20, 20)).toEqual([1, null, 19, 20]);
  });
});

describe("filtering the mock data like the backend", () => {
  const rows = mockBookings("en");

  it("filters by status, check-in from, check-out by and text", () => {
    expect(rows.filter((r) => matchesFilters(r, { ...none, status: "cancel" }))).toHaveLength(2);
    const inRange = rows.filter((r) =>
      matchesFilters(r, { ...none, from: "2026-12-10", to: "2026-12-16" }),
    );
    expect(inRange.map((r) => r.code)).toEqual(["WU-1038", "WU-1037", "WU-1036", "WU-1035"]);
    expect(rows.filter((r) => matchesFilters(r, { ...none, q: "palm" })).length).toBeGreaterThan(0);
    expect(rows.filter((r) => matchesFilters(r, { ...none, q: "wu-1041" }))).toHaveLength(1);
    expect(rows.filter((r) => matchesFilters(r, { ...none, q: "552345678" }))).toHaveLength(2);
  });

  it("pages the rows and clamps a page past the end", () => {
    const first = pageOf(rows, 1);
    expect([first.rows.length, first.total, first.lastPage]).toEqual([10, 14, 2]);
    const past = pageOf(rows, 9);
    expect([past.page, past.rows.length]).toEqual([2, 4]);
    expect(pageOf([], 1)).toMatchObject({ rows: [], total: 0, page: 1, lastPage: 1 });
  });
});

describe("backend reservation -> view models", () => {
  const listRow = {
    id: UUID,
    unique_id: "BN000123",
    status: "payment_pending",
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
  };

  it("maps an admin/reservation list row", () => {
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
      status: "payment_pending",
      source: "reception",
    });
  });

  it("reads hourly rent, company tenants and skips unknown statuses", () => {
    const row = toBookingRow(
      {
        id: "x1",
        status: "accept",
        rent_type: "hour",
        num_hours: 5,
        user_ordinary: { company_name: "ACME" },
      },
      "en",
    );
    expect(row?.duration).toEqual({ unit: "hours", count: 5 });
    expect(row?.guest).toBe("ACME");
    expect(row?.unit).toBe("-");
    expect(row?.code).toBe("x1");
    expect(toBookingRow({ id: "x2", status: "weird" }, "en")).toBeNull();
    expect(toBookingRow({ status: "accept" }, "en")).toBeNull();
  });

  it("maps an admin/reservation/:id body for the drawer", () => {
    const details = toBookingDetails(
      {
        ...listRow,
        escorts: 3,
        escorts_child: 1,
        total_price: "1261.3",
        rent_discount_amount: "0",
        state_tax_amount: "189.2",
        insurance: "0",
        received_amount: "0",
        remaining_amount: "1450.5",
        created_at: "2026-11-20T21:30:00.000000Z",
        user_ordinary: { username: "Sarah", email: "s@example.com", type: "individual" },
        property: {
          name: "Areej Resort",
          location: { city: "Riyadh", neighborhood: "Al Malqa", street: "King Fahd Rd" },
          user: { username: "Areej Hospitality", phone: "+966500000001" },
        },
        units: [{ title: "Chalet A" }, { title: "Chalet B" }],
      },
      "en",
    );
    expect(details).toMatchObject({
      guest: "Sarah",
      guestEmail: "s@example.com",
      guestType: "individual",
      escorts: 3,
      escortsChild: 1,
      city: "Riyadh",
      address: "Al Malqa, King Fahd Rd",
      lessor: "Areej Hospitality",
      lessorPhone: "+966500000001",
      units: ["Chalet A", "Chalet B"],
      price: { total: 1261.3, discount: 0, tax: 189.2, final: 1450.5, remaining: 1450.5 },
    });
  });
});

describe("formatting", () => {
  it("formats times, Riyadh days and amounts", () => {
    expect(timeOf("2026-12-03 16:00:00")).toBe("16:00");
    expect(timeOf("2026-12-03")).toBeNull();
    // 21:30 UTC is already the next day in Riyadh (UTC+3).
    expect(riyadhDayOf("2026-11-20T21:30:00.000000Z")).toBe("2026-11-21");
    expect(riyadhDayOf(null)).toBeNull();
    expect(money(1450.5, "SAR")).toBe("1,450.5 SAR");
    expect(money(null, "SAR")).toBe("-");
  });
});
