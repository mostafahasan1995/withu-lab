import { describe, expect, it } from "vitest";
import { designRow, reservationRow } from "@/test/business-bookings";
import {
  addBody,
  bankLabel,
  bookedDaysOf,
  deskMethods,
  dayRanges,
  draftProblem,
  emptyDraft,
  firstInvalidStep,
  guestLimit,
  paidOf,
  parseDraft,
  paymentOptionsOf,
  periodClashes,
  periodCount,
  propertiesOf,
  quoteBody,
  quoteOf,
  stepErrors,
  unitOptionsOf,
  customerOptionsOf,
  contractOptionsOf,
  type BookingDraft,
  type UnitOption,
} from "./booking-form";
import {
  backendOf,
  editBody,
  editValuesOf,
  inputOf,
  isEditable,
  refundLines,
  refundProblem,
} from "./booking-edit";
import {
  cleanAddress,
  groupedRentLines,
  plainText,
  rentLinesOf,
  summaryOf,
  toBookingFull,
} from "./map";
import { displayHtml } from "./rich-html";
import { backendQuery, bookingsHref, noFilters, parseFilters } from "./query";

const U1 = "0b6c1c9e-0000-4000-8000-0000000000a1";
const U2 = "0b6c1c9e-0000-4000-8000-0000000000a2";
const C1 = "0b6c1c9e-0000-4000-8000-0000000000c1";
const M1 = "0b6c1c9e-0000-4000-8000-0000000000d1";

const units: UnitOption[] = unitOptionsOf(
  [
    {
      id: U1,
      title: "شقة سكنية",
      property_id: "p1",
      property: { id: "p1", name: "عقار سكني" },
      rent_type: "day",
      price: "300",
      num_person_guest: 2,
      services: [
        { id: "s1", name: "تقديم وجبات", price: "300", required: true },
        { id: "s2", name: "تنظيف", price: "50", required: false },
      ],
    },
    {
      id: U2,
      title: "شقة مميزة",
      property_id: "p1",
      property: { name: "عقار سكني" },
      rent_type: "hour",
      price: "90",
    },
    { title: "no id" },
  ],
  "ar",
);

const ready: BookingDraft = {
  ...emptyDraft(),
  propertyId: "p1",
  unitIds: [U1],
  from: "2026-12-10",
  to: "2026-12-13",
  customer: { id: C1, name: "سالم", phone: null },
  escorts: 2,
};

describe("bookings list query", () => {
  it("reads search and sort from the URL and sends them to the backend", () => {
    const f = parseFilters({ q: "  #BN0001 ", sort: "oldest", page: "2" });
    expect(f).toMatchObject({ search: "#BN0001", sort: "oldest", page: 2 });
    expect(backendQuery(f)).toBe("page=2&per_page=10&search=%23BN0001&sort=oldest");
    expect(bookingsHref(f, { booking: "x" })).toBe(
      "/business/bookings?q=%23BN0001&sort=oldest&page=2&booking=x",
    );
    expect(parseFilters({ sort: "weird" }).sort).toBe("latest");
    expect(parseFilters({ q: "x".repeat(300) }).search).toHaveLength(100);
    expect(backendQuery(noFilters)).toBe("page=1&per_page=10");
  });
});

describe("booking details mapping", () => {
  const full = toBookingFull(reservationRow, "ar")!;

  it("maps the parties, unit, location, payments and terms", () => {
    expect(full).toMatchObject({
      code: "BN000010",
      rentType: "day",
      unitNumber: "9",
      guestInfo: { name: "سالم السالم", identity: "1234567890", nationality: "سعودي" },
      lessor: { name: "وائل الديري", commercialRegister: "11111111", taxNumber: "741" },
      location: { building: "الطابق 3", zipCode: "12251", lat: 24.7136, lng: 46.6753 },
      features: ["مصعد خاص"],
      payments: [
        { name: "Cash", amount: 150 },
        { name: "Bank", amount: 50 },
      ],
      taxRate: 15,
      terms: {
        conditions: "<p>الحفاظ على أثاث العقار.</p>",
        cancellationPolicy: "<p>سياسة الإلغاء للعقارات المؤجرة</p>",
      },
      contract: "<p>عقد إيجار للاختبار</p>",
    });
    expect(full.price).toMatchObject({
      final: 655.5,
      received: 200,
      remaining: 455.5,
      discount: 30,
    });
    expect(full.createdAt).toBe("2026-11-23T09:30:00.000000Z");
  });

  it("orders the rent lines (weekdays before other days) and adds the services", () => {
    expect(rentLinesOf(reservationRow.price_calculation_details, "ar")).toEqual([
      { kind: "thursday", title: "شقة غير مفروشة", count: 1, price: 250, total: 250 },
      { kind: "other_days", title: "شقة غير مفروشة", count: 2, price: 200, total: 400 },
      { kind: "service", title: "تقديم وجبات", count: 1, price: 50, total: 50 },
    ]);
    expect(
      rentLinesOf(
        { details_unit_prices: [{ title: "Hall", num_hours: 3, hours: { afterPrice: 40.5 } }] },
        "en",
      ),
    ).toEqual([{ kind: "hours", title: "Hall", count: 3, price: 40.5, total: 121.5 }]);
    expect(rentLinesOf(null, "en")).toEqual([]);
  });

  it("shows contract HTML as plain text", () => {
    expect(plainText("<p>البند 1</p><p>A &amp; B<br>C</p><script>x</script>")).toBe(
      "البند 1\nA & B\nC\nx",
    );
  });

  it("shows the HTML terms and contract formatted, cleaned with the contracts allow list", () => {
    const html = toBookingFull(
      {
        ...reservationRow,
        contract:
          '<h2 class="x">العقد</h2><p onclick="x()" style="color:red">نص <b>مهم</b></p><script>alert(1)</script>',
        property: {
          ...reservationRow.property,
          user: {
            ...reservationRow.property.user,
            terms_conditions_user: {
              conditions: "<ul><li>البند الأول</li><li>البند الثاني</li></ul>",
              cancellation_policy:
                '<p class="text-align-center"><strong>سياسة</strong> الإلغاء</p><p class="text-align-end">نهاية</p><img src=x onerror=alert(1)>',
            },
          },
        },
      },
      "ar",
    )!;
    expect(html.terms).toEqual({
      conditions: "<ul><li>البند الأول</li><li>البند الثاني</li></ul>",
      cancellationPolicy:
        '<p align="center"><strong>سياسة</strong> الإلغاء</p><p align="left">نهاية</p>',
    });
    expect(html.contract).toBe("<h2>العقد</h2><p>نص <strong>مهم</strong></p>");
    // End is the right side in English; empty texts are none.
    expect(displayHtml('<p class="text-align-end">x</p>', "ltr")).toBe('<p align="right">x</p>');
    expect(displayHtml("  ", "rtl")).toBeNull();
    expect(displayHtml("سطر 1\nسطر 2", "rtl")).toBe("<p>سطر 1<br>سطر 2</p>");
  });

  it("falls back to the tenant account when the owner saved no customer row", () => {
    const bare = toBookingFull({ ...reservationRow, customer: null, payment_lines: "junk" }, "ar")!;
    expect(bare.guestInfo).toMatchObject({ phone: "966550610408", identity: null });
    expect(bare.payments).toEqual([]);
  });
});

describe("booking details v2", () => {
  const design = toBookingFull(designRow, "ar")!;
  const sum = (values: (number | null)[]) =>
    Math.round(values.reduce<number>((a, b) => a + (b ?? 0), 0) * 100) / 100;

  it("adds up the money card from the API and strikes the total before the discount", () => {
    const s = design.summary;
    expect(s).toMatchObject({
      rent: [{ title: "شقة غير مفروشة", count: 17, total: 8750 }],
      services: null,
      coupon: null,
      discount: 875,
      discountPercent: 10,
      commission: null,
      tax: 1181.25,
      final: 9056.25,
      // 8,750 x 1.15, as in the design (10,062.5 struck).
      beforeDiscount: 10062.5,
      received: 200,
      remaining: 8856.25,
    });
    expect(sum([...s.rent.map((r) => r.total), s.services, -(s.discount ?? 0), s.tax])).toBe(
      s.final,
    );
    expect(sum([s.received, s.remaining])).toBe(s.final);
    // Insurance is not part of the total (backend price-engine.ts): no line for it.
    expect(Object.keys(s)).not.toContain("insurance");
  });

  it("has no struck total without a discount, and shows services, coupon and platform fee", () => {
    const plain = summaryOf({ ...designRow, rent_discount_amount: "0", rent_discount: "0" }, "ar");
    expect(plain.beforeDiscount).toBeNull();
    expect(plain.discountPercent).toBeNull();
    // Online booking: 8,750 rent + 100 service, coupon 10% (885), platform fee 2%, VAT 15%.
    const online = summaryOf(
      {
        ...designRow,
        reservation_source: "with_u",
        rent_discount_type: "fixed",
        rent_discount: "0",
        rent_discount_amount: "0",
        tenant_commission: 2,
        tenant_commission_amount: "159.3",
        state_tax_amount: "1218.64",
        final_price: "9342.94",
        received_amount: "0",
        remaining_amount: "9342.94",
        price_calculation_details: {
          ...designRow.price_calculation_details,
          final_unit_price: 7965,
          details_unit_prices: [
            {
              ...designRow.price_calculation_details.details_unit_prices[0],
              services: [{ name: "تنظيف", price: 100, required: 0 }],
              total_unit_price: 8850,
            },
          ],
        },
      },
      "ar",
    );
    expect(online).toMatchObject({
      services: 100,
      coupon: 885,
      discount: 0,
      commission: 159.3,
      commissionRate: 2,
      beforeDiscount: Math.round(8850 * 1.02 * 1.15 * 100) / 100,
    });
    expect(sum([8750, online.services, -(online.coupon ?? 0), online.commission, online.tax])).toBe(
      online.final,
    );
  });

  it("groups the rent rows by day and price across units, services last, no unit names", () => {
    const lines = rentLinesOf(
      {
        details_unit_prices: [
          {
            title: "A",
            days: {
              other_days: { afterPrice: 250, count: 2, total_price_after: 500 },
              thursday: { afterPrice: 750, count: 1, total_price_after: 750 },
            },
            services: [{ name: "تنظيف", price: 50 }],
          },
          {
            title: "B",
            days: {
              thursday: { afterPrice: 750, count: 1, total_price_after: 750 },
              other_days: { afterPrice: 300, count: 2, total_price_after: 600 },
            },
            services: [{ name: "تنظيف", price: 50 }],
          },
        ],
      },
      "ar",
    );
    expect(groupedRentLines(lines)).toEqual([
      { kind: "thursday", title: null, count: 2, price: 750, total: 1500 },
      { kind: "other_days", title: null, count: 2, price: 250, total: 500 },
      { kind: "other_days", title: null, count: 2, price: 300, total: 600 },
      { kind: "service", title: "تنظيف", count: 2, price: 50, total: 100 },
    ]);
  });

  it("counts nights for an overnight unit, days for a day use, hours for hourly rent", () => {
    expect(design.stay).toEqual({ unit: "nights", count: 17 });
    const dayUse = {
      ...designRow,
      units: [{ ...designRow.units[0], access_time: "08:00", leaving_time: "22:00" }],
    };
    expect(toBookingFull(dayUse, "ar")!.stay).toEqual({ unit: "days", count: 17 });
    const noTimes = { ...designRow, units: [{ ...reservationRow.units[0] }] };
    expect(toBookingFull(noTimes, "ar")!.stay).toEqual({ unit: "nights", count: 17 });
    const hourly = {
      ...reservationRow,
      rent_type: "hour",
      num_days: 0,
      num_hours: 4,
      price_calculation_details: { details_unit_prices: [{ title: "Hall", num_hours: 4 }] },
    };
    expect(toBookingFull(hourly, "ar")!.stay).toEqual({ unit: "hours", count: 4 });
  });

  it("never shows null in an address", () => {
    expect(design.guestInfo.address).toBe("صقلية-سعودية");
    expect(cleanAddress("null-صقلية-سعودية")).toBe("صقلية-سعودية");
    expect(cleanAddress("الرياض، null، العليا")).toBe("الرياض، العليا");
    expect(cleanAddress(" null ")).toBeNull();
    expect(cleanAddress("Al-Olaya, Riyadh")).toBe("Al-Olaya, Riyadh");
    const parts = toBookingFull(
      {
        ...reservationRow,
        customer: { ...reservationRow.customer, city: "null", country: "", full_address: null },
        property: {
          ...reservationRow.property,
          location: { ...reservationRow.property.location, neighborhood: "null" },
        },
      },
      "ar",
    )!;
    expect(parts.guestInfo.address).toBeNull();
    expect(parts.address).toBe("الرياض، شارع العليا");
  });
});

describe("add booking form", () => {
  it("reads the units, properties, payments, contracts and customers of the backend", () => {
    expect(units.map((u) => [u.id, u.rentType, u.price, u.guests])).toEqual([
      [U1, "day", 300, 2],
      [U2, "hour", 90, 0],
    ]);
    expect(units[0]?.services[0]).toEqual({
      id: "s1",
      name: "تقديم وجبات",
      price: 300,
      required: true,
    });
    expect(propertiesOf(units)).toEqual([{ id: "p1", name: "عقار سكني" }]);
    expect(
      paymentOptionsOf({
        paymentMethods: [{ id: M1, name: "Cash" }, { name: "x" }],
        banks: [
          { id: "b1", account_name: "حساب الاستقبال", bank_name: "بنك الراجحي" },
          { id: "b2", account_name: "حساب قديم" },
          { id: "b3", account_name: null, bank_name: "البنك الأهلي" },
          { id: "b4" },
        ],
      }),
    ).toEqual({
      methods: [{ id: M1, name: "Cash" }],
      banks: [
        { id: "b1", name: "حساب الاستقبال", bank: "بنك الراجحي" },
        { id: "b2", name: "حساب قديم", bank: null },
        { id: "b3", name: "البنك الأهلي", bank: "البنك الأهلي" },
      ],
    });
    // The contract templates keep their formatting (clean HTML for the editor).
    expect(
      contractOptionsOf({
        data: [
          { id: "k1", name: "test", content: "نص" },
          {
            id: "k2",
            name: "rich",
            content: '<p onclick="x()">عقد <b>مهم</b></p><script>1</script>',
          },
        ],
      }),
    ).toEqual([
      { id: "k1", name: "test", content: "<p>نص</p>" },
      { id: "k2", name: "rich", content: "<p>عقد <strong>مهم</strong></p>" },
    ]);
    expect(
      customerOptionsOf([{ id: "t1", user_ordinary_id: C1, username: "سالم", phone: "0555" }]),
    ).toEqual([{ id: C1, name: "سالم", phone: "0555" }]);
    // `CustomerList/add` answers one row.
    expect(customerOptionsOf({ user_ordinary_id: C1, username: "سالم" })).toHaveLength(1);
  });

  it("counts nights and hours and the guests of the picked units", () => {
    expect(periodCount(ready)).toBe(3);
    expect(
      periodCount({ rentType: "hour", from: "2026-12-10T10:00", to: "2026-12-10T14:00" }),
    ).toBe(4);
    expect(periodCount({ rentType: "day", from: "2026-12-10", to: "2026-12-10" })).toBe(0);
    expect(guestLimit(units, [U1, U2])).toBe(2);
  });

  it("checks each step", () => {
    const data = { units, methods: [{ id: M1, name: "Cash" }] };
    expect(stepErrors(emptyDraft(), "booking", data)).toEqual({
      propertyId: "required",
      unitIds: "required",
      from: "required",
      to: "required",
      customer: "required",
    });
    expect(stepErrors({ ...ready, unitIds: [U2] }, "booking", data).unitIds).toBe("invalid");
    expect(stepErrors({ ...ready, to: "2026-12-01" }, "booking", data).to).toBe("order");
    expect(stepErrors(ready, "booking", data)).toEqual({});
    expect(
      stepErrors(
        { ...ready, discountOn: true, discountType: "percent", discountValue: "120" },
        "pricing",
        data,
      ),
    ).toEqual({ discountValue: "max" });
    expect(stepErrors({ ...ready, couponOn: true }, "pricing", data)).toEqual({
      coupon: "required",
    });
    expect(
      stepErrors(
        { ...ready, payments: [{ methodId: "nope", amount: "1x", bankId: "" }] },
        "payment",
        data,
      ),
    ).toEqual({ "payments.0.methodId": "invalid", "payments.0.amount": "invalid" });
    expect(firstInvalidStep(ready, data)).toBeNull();
    expect(draftProblem(ready)).toBeNull();
    expect(draftProblem({ ...ready, unitIds: ["x"] })).toBe("booking");
    expect(draftProblem({ ...ready, insuranceOn: true, insurance: "-5" })).toBe("pricing");
  });

  it("builds the quote and booking bodies of the backend", () => {
    const draft: BookingDraft = {
      ...ready,
      services: ["s2"],
      discountOn: true,
      discountType: "fixed",
      discountValue: "30",
      insuranceOn: true,
      insurance: "100",
      tax: true,
      couponOn: true,
      coupon: " EX55 ",
      contract: "نص العقد",
      payments: [
        { methodId: M1, amount: "150.5", bankId: "" },
        { methodId: "m2", amount: "", bankId: "b1" },
      ],
    };
    expect(quoteBody(draft)).toEqual({
      reservation_source: "reception",
      status: "day",
      unit_ids: [U1],
      additional_services: ["s2"],
      from: "2026-12-10",
      to: "2026-12-13",
      code_coupon: "EX55",
      rent_discount_type: "fixed",
      rent_discount_value: 30,
      tax_rate: true,
      insurance: 100,
      escorts: 2,
      escorts_child: 0,
    });
    expect(
      quoteBody({ ...ready, rentType: "hour", from: "2026-12-10T10:00", to: "2026-12-10T12:00" }),
    ).toMatchObject({
      status: "hour",
      from: "2026-12-10 10:00:00",
      to: "2026-12-10 12:00:00",
      code_coupon: null,
      rent_discount_type: null,
    });
    expect(quoteBody(ready)).not.toHaveProperty("insurance");
    expect(addBody(draft, "price-1")).toEqual({
      reservationPrice_id: "price-1",
      user_ordinary_id: C1,
      escorts: 2,
      escorts_child: 0,
      contract: "نص العقد",
      payment_method: [
        { id: M1, amount: 150.5 },
        { id: "m2", amount: 0, bank_id: "b1" },
      ],
    });
    expect(addBody(ready, "p").payment_method).toEqual([]);
    expect(paidOf(draft)).toBe(150.5);
    // The contract editor's HTML is cleaned again; an empty editor sends no contract.
    expect(
      addBody(
        { ...draft, contract: '<p align="center">عقد <b>مهم</b></p><img src=x onerror=y>' },
        "p",
      ).contract,
    ).toBe('<p align="center">عقد <strong>مهم</strong></p>');
    expect(addBody({ ...draft, contract: "<p><br></p>" }, "p").contract).toBeNull();
    expect(addBody({ ...draft, contract: "" }, "p").contract).toBeNull();
  });

  it("counts the contract's text, not its formatting, against the limit", () => {
    const data = { units, methods: [] };
    const long = `<p><strong>${"ا".repeat(19_990)}</strong></p>`;
    expect(stepErrors({ ...ready, contract: long }, "pricing", data).contract).toBeUndefined();
    expect(
      stepErrors({ ...ready, contract: `<p>${"ا".repeat(20_001)}</p>` }, "pricing", data).contract,
    ).toBe("max");
  });

  it("offers the designed desk methods in their order, and names the banks", () => {
    const methods = [
      { id: "1", name: "Bank" },
      { id: "2", name: "Cash" },
      { id: "3", name: "DeferredPayment" },
      { id: "4", name: "Network" },
    ];
    expect(deskMethods(methods).map((m) => m.name)).toEqual(["Cash", "Bank", "Network"]);
    const rajhi = { id: "b1", name: "حساب الاستقبال", bank: "بنك الراجحي" };
    const rajhi2 = { id: "b2", name: "حساب الرواتب", bank: "بنك الراجحي" };
    const old = { id: "b3", name: "حساب قديم", bank: null };
    expect(bankLabel(rajhi, [rajhi, old])).toBe("بنك الراجحي");
    expect(bankLabel(rajhi, [rajhi, rajhi2])).toBe("بنك الراجحي — حساب الاستقبال");
    expect(bankLabel(old, [rajhi, old])).toBe("حساب قديم");
  });

  it("reads the quote and parses a draft safely", () => {
    const quote = quoteOf(
      {
        final_unit_price: 900,
        state_tax: 15,
        state_tax_amount: 130.5,
        insurance: 0,
        final_price: 1000.5,
        details_unit_prices: [
          {
            title: "A",
            discount_amount: 30,
            days: { other_days: { afterPrice: 300, count: 3, total_price_after: 900 } },
          },
        ],
      },
      "ar",
    );
    expect(quote).toMatchObject({
      total: 900,
      discount: 30,
      tax: 130.5,
      taxRate: 15,
      final: 1000.5,
    });
    expect(quote?.lines).toHaveLength(1);
    expect(quoteOf("nope", "ar")).toBeNull();
    expect(parseDraft(JSON.stringify(ready))).toEqual(ready);
    expect(parseDraft("{bad")).toBeNull();
    expect(parseDraft(JSON.stringify({ ...ready, rentType: "week" }))).toBeNull();
    expect(parseDraft(null)).toBeNull();
  });
});

describe("edit and refund helpers", () => {
  const start = { from: "2026-12-10", to: "2026-12-13", note: "قديمة" };

  it("opens with the booking's dates and first note", () => {
    const full = toBookingFull(
      { ...reservationRow, notes: [{ note: "أولى" }, { note: "ثانية" }] },
      "ar",
    )!;
    expect(full.notes).toEqual(["أولى", "ثانية"]);
    expect(editValuesOf(full)).toEqual({ from: "2026-11-26", to: "2026-11-29", note: "أولى" });
    expect(inputOf("2026-12-10 14:00:00", true)).toBe("2026-12-10T14:00");
    expect(backendOf("2026-12-10T14:00", true)).toBe("2026-12-10 14:00:00");
    expect(backendOf("2026-12-10", true)).toBeNull();
  });

  it("sends only what changed, never dates the owner may not change", () => {
    expect(editBody(start, { ...start, note: " جديدة " }, false, true)).toEqual({
      body: { note: "جديدة" },
    });
    expect(
      editBody(start, { ...start, from: "2026-12-11", to: "2026-12-15" }, false, true),
    ).toEqual({
      body: { from: "2026-12-11", to: "2026-12-15" },
    });
    expect(editBody(start, { ...start, to: "2026-12-09" }, false, true)).toEqual({
      problem: "order",
    });
    expect(editBody(start, { ...start, from: "x" }, false, true)).toEqual({ problem: "from" });
    expect(editBody(start, { ...start, from: "2026-12-11" }, false, false)).toEqual({ body: {} });
  });

  it("allows editing until the check-out (Riyadh time), never a cancelled booking", () => {
    const at = Date.parse("2026-11-28T21:00:00Z"); // 2026-11-29 00:00 in Riyadh
    expect(isEditable({ status: "accept", checkOut: "2026-11-29 00:00:00" }, at - 1)).toBe(true);
    expect(isEditable({ status: "accept", checkOut: "2026-11-29 00:00:00" }, at)).toBe(false);
    expect(isEditable({ status: "cancel", checkOut: "2030-01-01 00:00:00" }, at)).toBe(false);
  });

  it("builds the refund line, none for 0, refuses more than received", () => {
    const refund = { methodId: "m1", bankId: "", amount: "150.5" };
    expect(refundLines(refund, 200)).toEqual([{ id: "m1", amount: 150.5 }]);
    expect(refundLines({ ...refund, bankId: "b1" }, 200)).toEqual([
      { id: "m1", amount: 150.5, bank_id: "b1" },
    ]);
    expect(refundLines({ ...refund, amount: "0" }, 200)).toEqual([]);
    expect(refundLines(null, 200)).toEqual([]);
    expect(refundLines({ ...refund, amount: "201" }, 200)).toBeNull();
    expect(refundLines({ ...refund, amount: "-1" }, 200)).toBeNull();
    expect(refundLines({ ...refund, methodId: "" }, 200)).toBeNull();
    // The dialog's error follows the typing: 999 is a problem, 100 right after is not.
    expect(refundProblem({ ...refund, amount: "999" }, 150)).toBe(true);
    expect(refundProblem({ ...refund, amount: "100" }, 150)).toBe(false);
    expect(refundProblem({ ...refund, amount: "" }, 150)).toBe(true);
  });
});

describe("booked days of the picked units (QA B14)", () => {
  const calendar = [
    { day: "2026-12-19", hours: [], is_blocked: false, reservation_ids: ["r0"] },
    { day: "2026-12-20", hours: [], is_blocked: false, reservation_ids: ["r1"] },
    { day: "2026-12-21", hours: [], is_blocked: false, reservation_ids: ["r1"] },
    { day: "2026-12-25", hours: [], is_blocked: true, reservation_ids: [] },
    {
      day: "2026-12-27",
      hours: [{ hour: "14:00", reservation_ids: ["r2"] }, { hour: "15:00" }],
      is_blocked: false,
      reservation_ids: ["r2"],
    },
    { day: "2026-12-28", hours: [], is_blocked: false, reservation_ids: [] },
    "junk",
  ];
  const booked = bookedDaysOf(calendar, "2026-12-20");

  it("keeps the booked and blocked days from today on, with their hours", () => {
    expect(booked).toEqual([
      { day: "2026-12-20", hours: [] },
      { day: "2026-12-21", hours: [] },
      { day: "2026-12-25", hours: [] },
      { day: "2026-12-27", hours: ["14:00", "15:00"] },
    ]);
    expect(bookedDaysOf(null, "2026-12-20")).toEqual([]);
  });

  it("finds the taken nights of a day booking (check-out day excluded)", () => {
    const day = (from: string, to: string) => periodClashes({ rentType: "day", from, to }, booked);
    expect(day("2026-12-19", "2026-12-23")).toEqual(["2026-12-20", "2026-12-21"]);
    // Back to back: leaving on the 20th, or arriving on the 22nd, is free.
    expect(day("2026-12-18", "2026-12-20")).toEqual([]);
    expect(day("2026-12-22", "2026-12-25")).toEqual([]);
    expect(day("2026-12-24", "2026-12-26")).toEqual(["2026-12-25"]);
    expect(day("2026-12-24", "")).toEqual([]);
  });

  it("finds the taken hours of an hour booking", () => {
    const hour = (from: string, to: string) =>
      periodClashes({ rentType: "hour", from, to }, booked);
    expect(hour("2026-12-27T10:00", "2026-12-27T14:00")).toEqual([]);
    expect(hour("2026-12-27T13:00", "2026-12-27T15:00")).toEqual(["2026-12-27"]);
    // A whole blocked day stops every hour of it.
    expect(hour("2026-12-25T09:00", "2026-12-25T10:00")).toEqual(["2026-12-25"]);
  });

  it("groups consecutive days into ranges", () => {
    expect(
      dayRanges(["2026-12-21", "2026-12-20", "2026-12-25", "2026-12-31", "2027-01-01"]),
    ).toEqual([
      ["2026-12-20", "2026-12-21"],
      ["2026-12-25", "2026-12-25"],
      ["2026-12-31", "2027-01-01"],
    ]);
  });
});
