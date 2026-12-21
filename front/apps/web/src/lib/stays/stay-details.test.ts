import { describe, expect, it } from "vitest";
import {
  checkoutHref,
  dayDisabled,
  endHours,
  modesOf,
  periodOf,
  takenHours,
  toStayCalendar,
  toStayDetails,
  toStayQuote,
  type BookingChoice,
} from "./stay-details";

const ID = "94185325-4afe-4ba2-8c8b-eadd9c135677";
const HOST = "91247581-eb4f-411f-b1b2-fd0f4ba7fe83";

/** A GET /showUnitById/:id `data` as the backend answers it (trimmed). */
const unit = (over: Record<string, unknown> = {}) => ({
  id: ID,
  title: "شقة سكنية كسوة ديلوكس",
  description: "شاليه هادئ",
  house_rules: "يمنع التدخين",
  num_person_guest: 6,
  reservation_type: "auto",
  less_time_reservation: 0,
  more_time_reservation: 0,
  deposit: "30",
  access_time: "15:00:00",
  leaving_time: "12:00:00",
  "main-image": "images/PropertySection/Unit/cover_1.webp",
  images: [
    {
      id: "i1",
      url: "images/PropertySection/Unit/a_1.webp",
      video: "images/PropertySection/Unit/videos/v_1.webm",
    },
    { id: "i2", url: "images/PropertySection/Unit/cover_1.webp", video: null },
    { id: "i3", url: "https://evil.example/x.jpg", video: null },
  ],
  translated_data: null,
  category: { name: "شاليهات" },
  unit_type: { name: "فيلا فاخرة" },
  type_hosting: { name: "المسكن بالكامل" },
  price: { price: "350", type: "day", hour_price: "40" },
  get_main_infofor_unit: [
    { id: "m1", name: "غرف نوم", count: 4 },
    { id: "m2", name: "حمام", count: 0 },
  ],
  main_items: [{ id: "d1", name: "حيوي" }],
  feature: [{ id: "f1", name: "مطبخ حديث", type: "feature" }],
  safetyElements: [{ id: "f2", name: "طفايات حريق", type: "safety_element" }],
  exceptional_feature: [],
  exceptions: [{ id: "e1", title: "حفلات عائلية صغيرة" }],
  additional_services: [
    { id: "s1", name: "تقديم وجبات", price: 300, required: 1 },
    { id: "s2", name: "صالة رياضية", price: 150, required: 0 },
  ],
  rating_details: {
    total_reviewers: 5,
    current_overall_rating: 4.08,
    cleanliness: 4.2,
    accuracy: 4,
    check_in: 4,
    communication: 4.2,
    value: 4,
  },
  reviews: [
    {
      id: "r1",
      rating: "4.4",
      reason: "مكان رائع",
      created_at: "2026-11-12T22:10:35.162000Z",
      user_ordinary: { username: "خالد" },
    },
    { id: "r2", rating: "3", reason: "جيد", created_at: "2026-11-20T10:00:00Z", user_ordinary: {} },
  ],
  property: {
    location: { lat: "21.5433", lng: "39.1728", city: "جدة", neighborhood: "حي الشاطئ" },
    user: {
      id: HOST,
      username: "أحمد عبدالله",
      company_name: null,
      response_rate: 75,
      response_time: "within_hour",
      terms_conditions_user: {
        insurance: 1,
        insurance_value: 500,
        conditions: "<p>الحفاظ على الأثاث</p><script>alert(1)</script>",
        cancellation_policy: "<p>سياسة</p>",
        number_cancellation_days: 1,
        number_cancellation_days_value: 3,
      },
    },
  },
  entry_method: { id: "x", name: "استقبال" },
  current_offer: { type_offer: "percent", value_offer: "15", to: "2026-12-31" },
  current_deal: null,
  favorite_status: true,
  ...over,
});

describe("toStayDetails", () => {
  it("maps the unit, its owner, reviews and terms", () => {
    const stay = toStayDetails(unit(), "rtl")!;
    expect(stay).toMatchObject({
      id: ID,
      title: "شقة سكنية كسوة ديلوكس",
      city: "جدة",
      district: "حي الشاطئ",
      category: "شاليهات",
      unitType: "فيلا فاخرة",
      hosting: "المسكن بالكامل",
      instant: true,
      capacity: 6,
      counts: [{ name: "غرف نوم", count: 4 }],
      mainItems: ["حيوي"],
      facilities: { features: ["مطبخ حديث"], safety: ["طفايات حريق"], exceptional: [] },
      houseRules: "يمنع التدخين",
      exceptions: ["حفلات عائلية صغيرة"],
      checkIn: "15:00",
      checkOut: "12:00",
      entryMethod: "استقبال",
      nightPrice: 350,
      hourPrice: 40,
      offer: { type: "percent", value: 15, to: "2026-12-31" },
      deal: null,
      deposit: 30,
      location: { latitude: 21.5433, longitude: 39.1728 },
      host: { id: HOST, name: "أحمد عبدالله", responseRate: 75, responseTime: "within_hour" },
      favourite: true,
    });
    // The cover first, each photo once, only allowed storage paths; the video through its route.
    expect(stay.photos).toEqual([
      "/media/images/PropertySection/Unit/cover_1.webp",
      "/media/images/PropertySection/Unit/a_1.webp",
    ]);
    expect(stay.video).toBe("/media/video/images/PropertySection/Unit/videos/v_1.webm");
    expect(stay.services.map((s) => [s.name, s.required])).toEqual([
      ["تقديم وجبات", true],
      ["صالة رياضية", false],
    ]);
    expect(stay.rating).toEqual({
      overall: 4.08,
      count: 5,
      scores: { cleanliness: 4.2, accuracy: 4, checkIn: 4, communication: 4.2, value: 4 },
    });
    // Newest first, the day in app time (22:10 UTC is the next day in Riyadh).
    expect(stay.reviews.map((r) => [r.id, r.date, r.rating])).toEqual([
      ["r2", "2026-11-20", 3],
      ["r1", "2026-11-13", 4.4],
    ]);
    expect(stay.terms.insurance).toBe(500);
    expect(stay.terms.freeCancellationDays).toBe(3);
    expect(stay.terms.conditions).toContain("الحفاظ على الأثاث");
    expect(stay.terms.conditions).not.toContain("script");
  });

  it("leaves out what the unit does not have", () => {
    const stay = toStayDetails(
      unit({
        reservation_type: "request",
        price: { price: "200", type: "day", hour_price: null },
        images: [],
        "main-image": null,
        rating_details: { total_reviewers: 0 },
        reviews: [],
        house_rules: null,
        exceptions: [],
        current_offer: null,
        deposit: "0",
        entry_method: null,
        property: {
          location: { lat: "", lng: "x" },
          user: {
            id: HOST,
            username: "سارة",
            response_rate: null,
            response_time: null,
            terms_conditions_user: {
              insurance: 0,
              insurance_value: 500,
              conditions: "",
              cancellation_policy: null,
              number_cancellation_days: 0,
              number_cancellation_days_value: 3,
            },
          },
        },
      }),
      "rtl",
    )!;
    expect(stay).toMatchObject({
      instant: false,
      nightPrice: 200,
      hourPrice: null,
      photos: [],
      video: null,
      rating: null,
      reviews: [],
      houseRules: null,
      exceptions: [],
      offer: null,
      deposit: 0,
      entryMethod: null,
      location: null,
      host: { responseRate: null, responseTime: null },
      terms: {
        conditions: null,
        insurance: null,
        cancellationPolicy: null,
        freeCancellationDays: null,
      },
    });
    expect(modesOf(stay)).toEqual(["day"]);
  });

  it("reads an hour-only unit and refuses what is not a unit", () => {
    const stay = toStayDetails(
      unit({ price: { price: "80", type: "hour", hour_price: null } }),
      "ltr",
    )!;
    expect([stay.nightPrice, stay.hourPrice]).toEqual([null, 80]);
    expect(modesOf(stay)).toEqual(["hour"]);
    expect(modesOf(toStayDetails(unit(), "ltr")!)).toEqual(["day", "hour"]);
    expect(toStayDetails(null, "rtl")).toBeNull();
    expect(toStayDetails({ title: "x" }, "rtl")).toBeNull();
  });
});

describe("calendar", () => {
  const calendar = toStayCalendar([
    { day: "2026-12-18", hours: [], is_blocked: true, reservation_ids: [] },
    { day: "2026-12-22", hours: [], is_blocked: false, reservation_ids: ["r1"] },
    {
      day: "2026-12-27",
      hours: [
        { hour: "16:00", reservation_ids: ["r2"] },
        { hour: "17:00", reservation_ids: ["r2"] },
      ],
      is_blocked: false,
      reservation_ids: ["r2"],
    },
    { day: "bad", hours: [], is_blocked: true },
  ]);

  it("splits closed days from days with taken hours", () => {
    expect(calendar).toEqual({
      taken: ["2026-12-18", "2026-12-22", "2026-12-27"],
      closed: ["2026-12-18", "2026-12-22"],
      hours: { "2026-12-27": ["16:00", "17:00"] },
    });
    expect([...takenHours(calendar, "2026-12-27")]).toEqual(["16:00", "17:00"]);
    expect(takenHours(calendar, "2026-12-18").size).toBe(24);
    expect(takenHours(calendar, "2026-12-19").size).toBe(0);
  });

  it("blocks check-ins on taken nights and check-outs after the next taken night", () => {
    const none = { start: null, end: null };
    expect(dayDisabled(calendar, "2026-12-18", none)).toBe(true);
    expect(dayDisabled(calendar, "2026-12-19", none)).toBe(false);
    const from19 = { start: "2026-12-19", end: null };
    // The taken night of the 22nd can be the check-out day, not later days.
    expect(dayDisabled(calendar, "2026-12-21", from19)).toBe(false);
    expect(dayDisabled(calendar, "2026-12-22", from19)).toBe(false);
    expect(dayDisabled(calendar, "2026-12-23", from19)).toBe(true);
    // Before the check-in: a new check-in, so only taken days are off.
    expect(dayDisabled(calendar, "2026-12-15", from19)).toBe(false);
  });

  it("offers end hours up to the first taken hour (24 = midnight)", () => {
    const taken = takenHours(calendar, "2026-12-27");
    expect(endHours(taken, 13)).toEqual([14, 15, 16]);
    expect(endHours(taken, 16)).toEqual([]);
    expect(endHours(new Set(), 22)).toEqual([23, 24]);
  });
});

describe("period and checkout link", () => {
  const base: BookingChoice = {
    mode: "day",
    from: "2026-12-24",
    to: "2026-12-27",
    startHour: null,
    endHour: null,
    adults: 2,
    children: 1,
    services: ["s2", "s3"],
  };

  it("sends days for day rent and date-times for hour rent", () => {
    expect(periodOf(base)).toEqual({ from: "2026-12-24", to: "2026-12-27" });
    expect(periodOf({ ...base, to: null })).toBeNull();
    expect(periodOf({ ...base, to: "2026-12-24" })).toBeNull();
    const hours = { ...base, mode: "hour" as const, to: null, startHour: 9, endHour: 14 };
    expect(periodOf(hours)).toEqual({ from: "2026-12-24 09:00:00", to: "2026-12-24 14:00:00" });
    expect(periodOf({ ...hours, startHour: 22, endHour: 24 })).toEqual({
      from: "2026-12-24 22:00:00",
      to: "2026-12-25 00:00:00",
    });
    expect(periodOf({ ...hours, endHour: null })).toBeNull();
  });

  it("builds the checkout URL with the choice", () => {
    expect(checkoutHref("ar", ID, base)).toBe(
      `/ar/stays/${ID}/checkout?mode=day&from=2026-12-24&to=2026-12-27&adults=2&children=1&services=s2%2Cs3`,
    );
    const hours = {
      ...base,
      mode: "hour" as const,
      startHour: 16,
      endHour: 21,
      services: [],
    };
    expect(checkoutHref("en", ID, hours)).toBe(
      `/en/stays/${ID}/checkout?mode=hour&from=2026-12-24+16%3A00%3A00&to=2026-12-24+21%3A00%3A00&adults=2&children=1`,
    );
    expect(checkoutHref("ar", ID, { ...base, to: null })).toBeNull();
  });
});

describe("toStayQuote", () => {
  it("lists the night groups, services, discount, fee, VAT, total and deposit", () => {
    const quote = toStayQuote({
      final_price: 1548.36,
      tenant_commission: 2,
      tenant_commission_amount: 26.4,
      state_tax: 15,
      state_tax_amount: 201.96,
      partial_amount: 491.45,
      balance: 1056.91,
      details_unit_prices: [
        {
          days: {
            saturday: { beforePrice: 350, count: 1, total_price_before: 350 },
            other_days: { beforePrice: 350, count: 2, total_price_before: 700 },
            thursday: { beforePrice: 400, count: 1, total_price_before: 400 },
            "2026-12-30": { beforePrice: 500, count: 1, total_price_before: 500 },
          },
          services: [{ name: "تقديم وجبات", price: 300 }],
          discount_amount: 180,
        },
      ],
    });
    expect(quote).toEqual({
      lines: [
        { kind: "nights", group: "thursday", count: 1, price: 400, amount: 400 },
        { kind: "nights", group: "saturday", count: 1, price: 350, amount: 350 },
        { kind: "nights", group: "other_days", count: 2, price: 350, amount: 700 },
        { kind: "nights", group: "2026-12-30", count: 1, price: 500, amount: 500 },
        { kind: "service", name: "تقديم وجبات", amount: 300 },
      ],
      discount: 180,
      fee: 26.4,
      feePercent: 2,
      vat: 201.96,
      vatPercent: 15,
      total: 1548.36,
      now: 491.45,
      later: 1056.91,
    });
  });

  it("reads hour quotes and refuses other bodies", () => {
    const quote = toStayQuote({
      final_price: 117.3,
      details_unit_prices: [
        {
          num_hours: 3,
          hours: { beforePrice: 40, afterPrice: 34 },
          total_unit_price_before: 120,
          services: [],
          discount_amount: 18,
        },
      ],
    });
    expect(quote?.lines).toEqual([{ kind: "hours", count: 3, price: 40, amount: 120 }]);
    expect(quote?.discount).toBe(18);
    expect(toStayQuote({ final_price: 1 })).toBeNull();
    expect(toStayQuote("x")).toBeNull();
  });
});
