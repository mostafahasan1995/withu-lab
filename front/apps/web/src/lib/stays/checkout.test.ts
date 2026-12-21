import { describe, expect, it } from "vitest";
import { payOptionsOf } from "@/lib/account/bookings";
import {
  checkGift,
  failureReasonOf,
  isPayReturn,
  myBookingsReturnUrl,
  parseCheckout,
  paymentReturnUrl,
  problemOf,
  receivedAmountOf,
  resultStateOf,
  resultViewOf,
  retryChoiceOf,
  safeCheckoutUrl,
  toBookingChoice,
  toCheckoutQuote,
  toPaymentState,
  toResultBooking,
} from "./checkout";

const UNIT = "94185325-4afe-4ba2-8c8b-eadd9c135677";
const SERVICE = "11111111-2222-4333-8444-555555555555";
const SNAPSHOT = "0b6c1c9e-0000-4000-8000-0000000000a1";

/** A `CalculateTheReservationPrice` `data` (day rent, 3 nights, a deal-free offer, a coupon). */
const quote = (over: Record<string, unknown> = {}, unit: Record<string, unknown> = {}) => ({
  reservation_source: "with_u",
  rent_type: "day",
  from: "2026-12-12",
  to: "2026-12-14",
  details_unit_prices: [
    {
      unit_id: UNIT,
      title: "شقة",
      deposit: 30,
      num_days: 3,
      days: {
        friday: {
          beforePrice: 450,
          afterPrice: 382.5,
          count: 1,
          total_price_before: 450,
          total_price_after: 382.5,
        },
        other_days: {
          beforePrice: 350,
          afterPrice: 297.5,
          count: 2,
          total_price_before: 700,
          total_price_after: 595,
        },
      },
      total_unit_price_before: 1150,
      total_unit_price_after: 977.5,
      services: [
        { name: "تقديم وجبات", price: 300, required: 1 },
        { name: "صالة رياضية", price: 150, required: 0 },
      ],
      total_unit_price: 1427.5,
      price_after_coupon: 1284.75,
      price_after_lessor_discount: 1284.75,
      discount_amount: 315.25,
      ...unit,
    },
  ],
  code_coupon: "WINTER10",
  final_unit_price: 1284.75,
  total_price: 1284.75,
  final_price: 1536.56,
  insurance: 500,
  tenant_commission: 4,
  tenant_commission_amount: 51.39,
  state_tax: 15,
  state_tax_amount: 200.42,
  partial_amount: 502.08,
  balance: 1034.48,
  reservation_price_id: SNAPSHOT,
  ...over,
});

describe("parseCheckout", () => {
  it("reads the stay page's link (day and hour)", () => {
    expect(
      parseCheckout({
        mode: "day",
        from: "2026-12-12",
        to: "2026-12-15",
        adults: "2",
        children: "1",
        services: `${SERVICE},${SERVICE}`,
      }),
    ).toEqual({
      mode: "day",
      from: "2026-12-12",
      to: "2026-12-15",
      adults: 2,
      children: 1,
      services: [SERVICE],
    });
    expect(
      parseCheckout({
        mode: "hour",
        from: "2026-12-12 16:00:00",
        to: "2026-12-13 00:00:00",
        adults: "1",
      }),
    ).toMatchObject({ mode: "hour", children: 0, services: [] });
  });

  it("refuses a link that is not usable", () => {
    const base = { mode: "day", from: "2026-12-12", to: "2026-12-15", adults: "2" };
    expect(parseCheckout({ ...base, mode: "week" })).toBeNull();
    expect(parseCheckout({ ...base, to: "2026-12-12" })).toBeNull();
    expect(parseCheckout({ ...base, adults: "0" })).toBeNull();
    expect(parseCheckout({ ...base, from: "2026-12-12 10:00:00" })).toBeNull();
    expect(parseCheckout({ ...base, services: "not-an-id" })).toBeNull();
    expect(parseCheckout({ ...base, mode: "hour" })).toBeNull();
  });
});

describe("toBookingChoice", () => {
  it("gives the hour pickers numbers, midnight as 24", () => {
    expect(
      toBookingChoice({
        mode: "hour",
        from: "2026-12-12 16:00:00",
        to: "2026-12-13 00:00:00",
        adults: 1,
        children: 0,
        services: [],
      }),
    ).toMatchObject({ from: "2026-12-12", startHour: 16, endHour: 24 });
  });
});

describe("toCheckoutQuote", () => {
  it("lists the lines in the backend's order, the coupon apart, insurance outside the total", () => {
    const q = toCheckoutQuote(quote())!;
    expect(q.snapshotId).toBe(SNAPSHOT);
    expect(q.rent.map((line) => [line.kind, line.amount])).toEqual([
      ["nights", 450],
      ["nights", 700],
    ]);
    // Offer: rent before - rent after; coupon: rent + services - after the coupon.
    expect(q.discount).toBe(172.5);
    expect(q.services).toEqual([
      { name: "تقديم وجبات", amount: 300, required: true },
      { name: "صالة رياضية", amount: 150, required: false },
    ]);
    expect(q.coupon).toBe(142.75);
    expect(q.couponCode).toBe("WINTER10");
    expect(q).toMatchObject({ fee: 51.39, vat: 200.42, vatPercent: 15, total: 1536.56 });
    expect(q.insurance).toBe(500);
    expect(q.deposit).toBe(502.08);
    expect(q.balance).toBe(1034.48);
  });

  it("has no deposit choice for a unit without a deposit, no coupon without one", () => {
    const q = toCheckoutQuote(
      quote({ code_coupon: null }, { deposit: 0, price_after_coupon: 1427.5 }),
    )!;
    expect(q.deposit).toBeNull();
    expect(q.coupon).toBe(0);
    expect(q.couponCode).toBeNull();
  });

  it("reads the hour quote", () => {
    const q = toCheckoutQuote({
      ...quote(),
      rent_type: "hour",
      details_unit_prices: [
        {
          unit_id: UNIT,
          deposit: 0,
          num_hours: 2,
          hours: { beforePrice: 40, afterPrice: 40 },
          total_unit_price_before: 80,
          total_unit_price_after: 80,
          services: [],
          total_unit_price: 80,
          price_after_coupon: 80,
        },
      ],
    })!;
    expect(q.rent).toEqual([{ kind: "hours", count: 2, price: 40, amount: 80 }]);
    expect(q.discount).toBe(0);
  });

  it("is null for an answer that is not a quote", () => {
    expect(toCheckoutQuote(null)).toBeNull();
    expect(toCheckoutQuote({ details_unit_prices: [] })).toBeNull();
  });
});

describe("paying", () => {
  it("maps the choice to received_amount_tenant", () => {
    expect([receivedAmountOf(null), receivedAmountOf("deposit"), receivedAmountOf("full")]).toEqual(
      [0, 1, 2],
    );
  });

  it("returns to the payment result page of the locale", () => {
    expect(paymentReturnUrl("https://withu.sa/", "en", "deposit")).toBe(
      "https://withu.sa/en/booking/payment?choice=deposit",
    );
  });

  it("returns a payment opened from My Bookings to My Bookings (its result window)", () => {
    expect(myBookingsReturnUrl("https://withu.sa//", "ar", "full")).toBe(
      "https://withu.sa/ar/account/bookings?choice=full",
    );
    expect([isPayReturn("result"), isPayReturn("bookings"), isPayReturn("https://x")]).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("opens only http(s) checkout pages", () => {
    expect(safeCheckoutUrl("https://pay.fake.local/checkout/x?ref=1")).toBe(
      "https://pay.fake.local/checkout/x?ref=1",
    );
    expect(safeCheckoutUrl("javascript:alert(1)")).toBeNull();
    expect(safeCheckoutUrl(null)).toBeNull();
  });

  it("reads the pay options of a reservation row", () => {
    const row = {
      final_price: "1536.56",
      price_calculation_details: quote(),
    };
    expect(payOptionsOf(row)).toEqual({ deposit: 502.08, total: 1536.56, balance: 1034.48 });
    expect(payOptionsOf({ ...row, price_calculation_details: quote({}, { deposit: 0 }) })).toEqual({
      deposit: null,
      total: 1536.56,
      balance: 0,
    });
    expect(payOptionsOf({})).toBeNull();
  });
});

describe("problemOf", () => {
  const refused = (message: string) => problemOf(400, { success: false, message });

  it("names the refusals the page explains", () => {
    expect(refused("The selected coupon is no longer available.").problem).toBe("coupon");
    expect(refused("The price is no longer valid. Please try again.").problem).toBe("expired");
    expect(refused("The selected offer(s) are no longer available.").problem).toBe("expired");
    expect(refused("The selected unit(s) are no longer available for reservation.").problem).toBe(
      "taken",
    );
    expect(refused("The reservation is no longer available for completion.").problem).toBe(
      "not_payable",
    );
  });

  it("names a taken unit in Arabic too (the backend answers in the request language)", () => {
    expect(
      refused("الوحدات المختارة غير متاحة للحجز في هذه الفترة. اختر تواريخ أخرى.").problem,
    ).toBe("taken");
    expect(refused("الوحدة لم تعد متاحة للحجز في هذه التواريخ.").problem).toBe("taken");
  });

  it("keeps other texts and maps the statuses", () => {
    expect(refused("The escorts field is required.")).toEqual({
      problem: "backend",
      message: "The escorts field is required.",
    });
    expect(problemOf(502, { message: "x" }).problem).toBe("gateway");
    expect(problemOf(401, null).problem).toBe("session");
    expect(problemOf(429, null).problem).toBe("rate_limited");
    expect(problemOf(0, null).problem).toBe("unavailable");
    expect(problemOf(500, null).problem).toBe("unavailable");
  });
});

describe("checkGift", () => {
  it("requires the phone and the ID; sends the phone as 9665XXXXXXXX", () => {
    expect(checkGift({ name: " ", company: "", phone: "", identity: "" })).toEqual({
      ok: false,
      errors: { phone: "required", identity: "required" },
    });
    expect(checkGift({ name: "", company: "", phone: "12345", identity: "1" })).toEqual({
      ok: false,
      errors: { phone: "invalid" },
    });
    expect(
      checkGift({ name: " محمد ", company: "", phone: "0512 345 678", identity: "1012345678" }),
    ).toEqual({
      ok: true,
      body: { phone: "966512345678", identity_residence: "1012345678", username: "محمد" },
    });
  });
});

describe("result pages", () => {
  const booking = (over: Record<string, unknown> = {}) => ({
    id: SNAPSHOT,
    unique_id: "BN000124",
    status: "payment_pending",
    rent_type: "day",
    from: "2026-12-12 00:00:00",
    to: "2026-12-15 00:00:00",
    num_days: 3,
    final_price: "1536.56",
    received_amount: "0",
    remaining_amount: "1536.56",
    price_calculation_details: quote(),
    property: { name: "عقار", user: { username: "أحمد", company_name: null } },
    units: [{ id: UNIT, title: "شقة سكنية", "main-image": "images/PropertySection/Unit/a.webp" }],
    ...over,
  });

  it("reads the booking with its unit photo, host and pay options", () => {
    const b = toResultBooking(booking(), "ar")!;
    expect(b).toMatchObject({
      code: "BN000124",
      status: "payment_pending",
      unitId: UNIT,
      photo: "/media/images/PropertySection/Unit/a.webp",
      hostName: "أحمد",
      pay: { deposit: 502.08, total: 1536.56 },
    });
  });

  it("decides the state from the booking first, then the payment", () => {
    const pending = toPaymentState({ id: SNAPSHOT, status: "pending", amount: "502.08" })!;
    const failed = { ...pending, status: "failed" as const };
    expect(resultStateOf({ status: "accept" }, pending)).toBe("success");
    expect(resultStateOf({ status: "cancel" }, failed)).toBe("cancelled");
    expect(resultStateOf({ status: "payment_pending" }, pending)).toBe("pending");
    expect(resultStateOf({ status: "payment_pending" }, failed)).toBe("failed");
    expect(resultStateOf({ status: "payment_pending" }, null)).toBe("failed");
    expect(toPaymentState({ id: SNAPSHOT, status: "weird" })).toBeNull();
    // The page's and the window's view: a request not accepted yet; a payment that cannot be read.
    expect(resultViewOf({ status: "pending" }, pending)).toBe("requested");
    expect(resultViewOf({ status: "payment_pending" }, "error")).toBe("pending");
    expect(resultViewOf({ status: "payment_pending" }, "missing")).toBe("failed");
    expect(resultViewOf({ status: "payment_pending" }, failed)).toBe("failed");
    expect(resultViewOf({ status: "accept" }, "missing")).toBe("success");
  });

  it("retries with the same choice", () => {
    const b = toResultBooking(booking(), "ar")!;
    const paid = (amount: number) => ({
      id: SNAPSHOT,
      status: "failed" as const,
      amount,
      failureReason: null,
    });
    expect(retryChoiceOf("deposit", null, b)).toBe("deposit");
    expect(retryChoiceOf(null, paid(502.08), b)).toBe("deposit");
    expect(retryChoiceOf(null, paid(1536.56), b)).toBe("full");
    const noDeposit = toResultBooking(
      booking({ price_calculation_details: quote({}, { deposit: 0 }) }),
      "ar",
    )!;
    expect(retryChoiceOf("deposit", null, noDeposit)).toBe("full");
  });

  it("names the known failure reasons only", () => {
    expect(failureReasonOf("card_declined")).toBe("card_declined");
    expect(failureReasonOf("something")).toBeNull();
  });
});
