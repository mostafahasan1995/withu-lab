import { describe, expect, it } from "vitest";
import {
  BOOKING_ID,
  CATEGORY_ID,
  listPage,
  lookupsData,
  reservationRow,
} from "@/test/admin-bookings";
import { money, riyadhDayOf, stayTime } from "./format";
import { bookingRowsOf, lookupsOf, rentLinesOf, toBookingFull, toBookingRow } from "./map";
import { qrModules } from "./qr";
import {
  backendQuery,
  bookingHref,
  bookingsHref,
  noFilters,
  pageWindow,
  parseFilters,
  parseSelected,
} from "./query";

const lookups = lookupsOf(lookupsData);

describe("URL search params -> filters", () => {
  it("reads the search, the order and the page", () => {
    expect(parseFilters({ q: "  BN0001 ", sort: "oldest", page: "3" })).toEqual({
      q: "BN0001",
      sort: "oldest",
      page: 3,
    });
  });

  it("drops invalid values instead of failing", () => {
    expect(parseFilters({ sort: "price", page: "-2" })).toEqual(noFilters);
    expect(parseFilters({ page: "abc", q: ["first", "second"] })).toEqual({
      ...noFilters,
      q: "first",
    });
    expect(parseFilters({ q: "x".repeat(300) }).q).toHaveLength(100);
    expect(parseFilters({ page: "999999999" }).page).toBe(100_000);
  });

  it("reads the expanded card id and ignores junk", () => {
    expect(parseSelected({ booking: BOOKING_ID })).toBe(BOOKING_ID);
    expect(parseSelected({ booking: "../x" })).toBeNull();
    expect(parseSelected({})).toBeNull();
  });
});

describe("backend query and links", () => {
  it("sends the search and the order to GET /admin/reservation", () => {
    expect(backendQuery(noFilters)).toBe("page=1&per_page=10");
    expect(backendQuery({ q: "#BN0001", sort: "oldest", page: 2 })).toBe(
      "page=2&per_page=10&search=%23BN0001&sort=oldest",
    );
  });

  it("keeps the filters in the page links, the default order left out", () => {
    expect(bookingsHref(noFilters)).toBe("/bookings");
    expect(bookingsHref({ q: "سالم", sort: "oldest", page: 2 }, { booking: BOOKING_ID })).toBe(
      `/bookings?q=%D8%B3%D8%A7%D9%84%D9%85&sort=oldest&page=2&booking=${BOOKING_ID}`,
    );
    expect(bookingHref(BOOKING_ID)).toBe(`/bookings/${BOOKING_ID}`);
  });

  it("windows the page numbers", () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
  });
});

describe("backend rows -> cards", () => {
  it("maps a page: bad rows dropped, the lessor's saved name for a nameless guest", () => {
    const rows = bookingRowsOf(listPage, "ar", lookups);
    expect(rows.map((r) => r.code)).toEqual(["BN000010", "BN000011"]);
    expect(rows[0]).toMatchObject({
      id: BOOKING_ID,
      guest: "سالم السالم",
      phone: "966550610408",
      unit: "شقة غير مفروشة",
      kind: "شقة سكنية",
      amount: 4516,
      status: "accept",
      source: "with_u",
      duration: { unit: "days", count: 17 },
      createdAt: "2026-11-23T09:30:00.000000Z",
    });
  });

  it("has no amount for a booking without a price, and falls back to the unit title", () => {
    const second = bookingRowsOf(listPage, "ar", lookups)[1];
    expect(second).toMatchObject({ amount: null, kind: "شاليه البحر", guest: "نورة" });
    expect(toBookingRow({ ...reservationRow, final_price: null }, "ar")?.amount).toBeNull();
  });

  it("reads category and feature names of /translatedConfig, skipping empty ones", () => {
    expect(lookups.categories.get(CATEGORY_ID)).toBe("شقة سكنية");
    expect(lookups.categories.has("bad")).toBe(false);
    expect(lookupsOf(null).features.size).toBe(0);
  });
});

describe("backend reservation -> booking page", () => {
  const full = toBookingFull(reservationRow, "ar", lookups)!;

  it("has the lessor with commercial register and tax number", () => {
    expect(full.lessor).toEqual({
      name: "وائل الديري",
      phone: "966550610408",
      address: "الورود، حي الورود، الرياض، سعودية",
      identity: null,
      nationality: null,
      commercialRegister: "11111111",
      taxNumber: "741",
    });
  });

  it("takes the guest's identity, nationality and phone from the lessor's record", () => {
    expect(full.guestInfo).toMatchObject({
      name: "سالم السالم",
      identity: "12345678",
      nationality: "سعودي",
      phone: "966550610409",
      address: "صقلية، سعودية",
    });
  });

  it("has the unit, the address, the features in the request language and the money", () => {
    expect(full).toMatchObject({
      unitNumber: "9",
      rentType: "day",
      address: "الرياض-شارع العليا-العليا",
      location: { building: "الطابق 3", zipCode: "12251", lat: 24.7136, lng: 46.6753 },
      features: ["مصعد خاص"],
      payments: [
        { name: "Cash", amount: 150 },
        { name: "Cash", amount: 50 },
      ],
      taxRate: 15,
      price: { discount: 200, tax: 532.5, final: 4516, received: 200, remaining: 4316 },
    });
  });

  it("lists the rent lines: weekday groups first, other days, then services", () => {
    expect(full.rentLines).toEqual([
      { kind: "thursday", title: "شقة غير مفروشة", count: 3, price: 250, total: 750 },
      { kind: "other_days", title: "شقة غير مفروشة", count: 14, price: 200, total: 2800 },
      { kind: "service", title: "تقديم وجبات", count: 1, price: 50, total: 50 },
    ]);
    expect(
      rentLinesOf(
        { details_unit_prices: [{ title: "قاعة", num_hours: 3, hours: { afterPrice: 90 } }] },
        "ar",
      ),
    ).toEqual([{ kind: "hours", title: "قاعة", count: 3, price: 90, total: 270 }]);
    expect(rentLinesOf(null, "ar")).toEqual([]);
  });

  it("cleans the terms HTML: no script, the alignment class becomes an attribute", () => {
    expect(full.terms.conditions).toContain("الحفاظ على أثاث العقار.");
    expect(full.terms.conditions).not.toContain("script");
    expect(full.terms.cancellationPolicy).toContain('align="center"');
    expect(full.terms.cancellationPolicy).not.toContain("class=");
  });

  it("is null for a row without an id or status", () => {
    expect(toBookingFull({ id: BOOKING_ID }, "ar")).toBeNull();
  });
});

describe("format and QR", () => {
  it("formats amounts, days and stay times", () => {
    expect(money(4516, "SAR")).toBe("4,516 SAR");
    expect(money(null, "SAR")).toBe("-");
    expect(riyadhDayOf("2026-11-23T22:30:00.000000Z")).toBe("2026-11-24");
    expect(riyadhDayOf("junk")).toBeNull();
    expect(stayTime("2026-11-26 14:00:00", true)).toBe("2026-11-26 14:00");
    expect(stayTime("2026-11-26 00:00:00", false)).toBe("2026-11-26");
  });

  it("encodes the booking number as a QR code", () => {
    const modules = qrModules("BN000010");
    expect(modules?.length).toBeGreaterThan(20);
    expect(qrModules("")).toBeNull();
  });
});
