import { describe, expect, it } from "vitest";
import {
  backendCoupon,
  backendDealUnit,
  backendOffer,
  COUPON_2_ID,
  COUPON_ID,
  DEAL_ID,
  pageOf,
  UNIT_ID,
} from "@/test/business-pricing";
import { checkCoupon, checkDeal, checkOffer } from "./promo-forms";
import {
  appTimeMs,
  countdown,
  toCouponRow,
  toDealRow,
  toOfferRow,
  unitOptionsOf,
} from "./promo-rows";
import {
  filtersOfPromoHref,
  noPromoFilters,
  parsePromoDialog,
  parsePromoFilters,
  parsePromoNotice,
  promoHref,
  promoListQuery,
  promoPageOf,
  toggledPromoColumns,
} from "./promos";

describe("pricing list filters and URLs", () => {
  it("reads the URL and drops anything invalid", () => {
    expect(
      parsePromoFilters("coupons", {
        status: "inactive",
        search: "  FG46 ",
        sort: "oldest",
        hide: "code,bogus,usage",
        page: "3",
      }),
    ).toEqual({
      status: "inactive",
      search: "FG46",
      sort: "oldest",
      hide: ["code", "usage"],
      page: 3,
    });
    expect(
      parsePromoFilters("deals", { status: "x", sort: "y", page: "-2", hide: "code" }),
    ).toEqual(noPromoFilters);
    expect(parsePromoNotice({ notice: "conflict" })).toBe("conflict");
    expect(parsePromoNotice({ notice: "nope" })).toBeNull();
  });

  it("opens one dialog: delete (one or many) first, then edit / add, or the deal price", () => {
    expect(parsePromoDialog("coupons", { delete: [COUPON_ID, COUPON_2_ID, COUPON_ID] })).toEqual({
      type: "delete",
      ids: [COUPON_ID, COUPON_2_ID],
    });
    expect(parsePromoDialog("coupons", { delete: `${COUPON_ID},${COUPON_2_ID}` })).toEqual({
      type: "delete",
      ids: [COUPON_ID, COUPON_2_ID],
    });
    expect(parsePromoDialog("offers", { edit: COUPON_ID, add: "1" })).toEqual({
      type: "edit",
      id: COUPON_ID,
    });
    expect(parsePromoDialog("offers", { add: "1" })).toEqual({ type: "add" });
    expect(parsePromoDialog("deals", { deal: UNIT_ID, add: "1" })).toEqual({
      type: "deal",
      unitId: UNIT_ID,
    });
    expect(parsePromoDialog("deals", { add: "1" })).toBeNull();
    expect(parsePromoDialog("coupons", { edit: "../x", delete: "<b>" })).toBeNull();
  });

  it("builds list hrefs that read back to the same filters", () => {
    const f = { ...noPromoFilters, status: "active" as const, search: "7", page: 2 };
    const href = promoHref("offers", f, { dialog: { type: "edit", id: "abc" } });
    expect(href).toBe("/business/pricing/offers?status=active&search=7&page=2&edit=abc");
    expect(filtersOfPromoHref("offers", promoHref("offers", f))).toEqual(f);
    expect(filtersOfPromoHref("offers", "https://evil.test/business/pricing/offers")).toEqual(
      noPromoFilters,
    );
    expect(filtersOfPromoHref("coupons", promoHref("offers", f))).toEqual(noPromoFilters);
    expect(
      promoHref("deals", noPromoFilters, { dialog: { type: "delete", ids: ["a", "b"] } }),
    ).toBe("/business/pricing/deals?delete=a%2Cb");
    expect(toggledPromoColumns("coupons", ["to"], "code")).toEqual(["code", "to"]);
    expect(toggledPromoColumns("coupons", ["code", "to"], "code")).toEqual(["to"]);
  });

  it("asks the backend with its own search key, the status and the sort", () => {
    const f = {
      ...noPromoFilters,
      status: "active" as const,
      search: "#12",
      sort: "oldest" as const,
    };
    expect(promoListQuery(f, "code")).toBe("page=1&per_page=10&status=active&sort=oldest&code=12");
    expect(promoListQuery(noPromoFilters, "search")).toBe("page=1&per_page=10");
  });
});

describe("pricing rows", () => {
  it("maps a coupon: uses left = allowed - taken", () => {
    const row = toCouponRow(backendCoupon());
    expect(row).toEqual({
      id: COUPON_ID,
      number: "10",
      name: "عطلة",
      code: "FG463453",
      usage: 5,
      remaining: 3,
      type: "fixed",
      value: 10,
      from: "2026-05-19",
      to: "2026-05-22",
      active: true,
    });
    expect(toCouponRow(backendCoupon({ remaining_usage: 9 }))?.remaining).toBe(0);
    expect(toCouponRow({ name: "x" })).toBeNull();
  });

  it("maps an offer with its unit and property", () => {
    expect(toOfferRow(backendOffer({ status: "inactive" }))).toMatchObject({
      number: "9",
      unitId: UNIT_ID,
      unitName: "شقة مميزة",
      propertyName: "شقة سكنية كسوة ديلوكس",
      type: "percent",
      value: 10,
      active: false,
    });
  });

  it("maps a deal unit with or without its running deal", () => {
    expect(toDealRow(backendDealUnit())).toEqual({
      unitId: UNIT_ID,
      unitNumber: "21",
      unitName: "شقة مفروشة",
      price: 100,
      deal: {
        id: DEAL_ID,
        number: "7",
        price: 60,
        expireAt: "2026-12-02 12:00:00",
        active: true,
      },
    });
    expect(toDealRow(backendDealUnit({ latest_deal: null }))?.deal).toBeNull();
  });

  it("reads a Laravel page", () => {
    const page = promoPageOf(
      pageOf([backendCoupon(), { bad: true }], { total: 12, current_page: 2, last_page: 2 }),
      toCouponRow,
    );
    expect(page).toMatchObject({ total: 12, page: 2, lastPage: 2 });
    expect(page?.rows).toHaveLength(1);
    expect(promoPageOf([], toCouponRow)).toBeNull();
    expect(unitOptionsOf([{ id: UNIT_ID, title: "شقة" }, { title: "x" }])).toEqual([
      { id: UNIT_ID, title: "شقة" },
    ]);
  });

  it("counts down to the deal's end in app time", () => {
    const end = appTimeMs("2026-12-02 12:00:00");
    expect(end).toBe(Date.parse("2026-12-02T09:00:00Z"));
    expect(countdown(end, Date.parse("2026-12-02T07:58:55Z"))).toBe("01:01:05");
    expect(countdown(end, Date.parse("2026-12-02T09:00:01Z"))).toBe("00:00:00");
    expect(countdown(null, 0)).toBe("00:00:00");
    expect(appTimeMs("soon")).toBeNull();
  });
});

describe("pricing forms", () => {
  const coupon = {
    name: " عطلة ",
    code: "FG46",
    usage: "5",
    from: "2026-05-19",
    to: "2026-05-22",
    type: "fixed",
    value: "10.5",
  };

  it("builds the coupon bodies; the code is only sent when adding", () => {
    expect(checkCoupon(coupon, false)).toEqual({
      ok: true,
      body: {
        name: "عطلة",
        code: "FG46",
        num_usage: 5,
        type_coupon: "fixed",
        value_coupon: 10.5,
        from: "2026-05-19",
        to: "2026-05-22",
        status: "active",
      },
    });
    const edit = checkCoupon(coupon, true);
    expect(edit.ok && edit.body).not.toHaveProperty("code");
    expect(edit.ok && edit.body).not.toHaveProperty("status");
  });

  it("checks the coupon fields like the backend", () => {
    const result = checkCoupon(
      {
        name: "",
        code: "",
        usage: "1.5",
        from: "2026-05-22",
        to: "2026-05-19",
        type: "percent",
        value: "120",
      },
      false,
    );
    expect(result.ok ? null : result.fieldErrors).toEqual({
      name: { code: "required" },
      code: { code: "required" },
      usage: { code: "integer" },
      value: { code: "percent" },
      to: { code: "order" },
    });
    const percent = checkCoupon({ ...coupon, type: "percent", value: "12.5" }, true);
    expect(percent.ok ? null : percent.fieldErrors).toEqual({ value: { code: "percent_integer" } });
    expect(checkCoupon({ ...coupon, type: "percent", value: "12.5" }, false).ok).toBe(true);
    const dates = checkCoupon({ ...coupon, from: "2026-02-30", to: "" }, false);
    expect(dates.ok ? null : dates.fieldErrors).toEqual({
      from: { code: "date" },
      to: { code: "required" },
    });
  });

  it("checks the offer unit and builds its body", () => {
    const offer = { ...coupon, unitId: UNIT_ID };
    expect(checkOffer(offer, false)).toEqual({
      ok: true,
      body: {
        name: "عطلة",
        num_usage: 5,
        unit_id: UNIT_ID,
        type_offer: "fixed",
        value_offer: 10.5,
        from: "2026-05-19",
        to: "2026-05-22",
      },
    });
    const missing = checkOffer({ ...offer, unitId: "" }, false);
    expect(missing.ok ? null : missing.fieldErrors).toEqual({ unitId: { code: "required" } });
  });

  it("keeps the deal price below the unit price", () => {
    expect(checkDeal({ price: "60" }, 100)).toEqual({ ok: true, body: { price: 60 } });
    const high = checkDeal({ price: "100" }, 100);
    expect(high.ok ? null : high.fieldErrors).toEqual({ price: { code: "below_price" } });
    const bad = checkDeal({ price: "-1" }, null);
    expect(bad.ok ? null : bad.fieldErrors).toEqual({ price: { code: "min" } });
    expect(checkDeal({ price: "5000" }, null).ok).toBe(true);
  });
});
