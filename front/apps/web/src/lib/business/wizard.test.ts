import { describe, expect, it } from "vitest";
import {
  CATEGORY_ID,
  ENTRY_ID,
  HOSTING_ID,
  PROPERTY_ID,
  SMOKE_ID,
  WIFI_ID,
} from "@/test/business-properties";
import {
  canProceed,
  draftKey,
  emptyDraft,
  firstInvalidStep,
  isSkipped,
  LAST_STEP,
  nextStep,
  parseDraft,
  prevStep,
  sentPrice,
  stepErrors,
  stepOfBackendField,
  toggled,
  WIZARD_STEPS,
  wizardBody,
  type WizardContext,
  type WizardDraft,
  type WizardLookups,
} from "./wizard";
import { findPlace, placeKey, toWizardLookups, wizardCitiesOf } from "./wizard-lookups";
import { videoProblem } from "./wizard-media";

const MAIN_ID = "1e4c8b2a-6f2d-4c55-9a0e-7f00a0000001";
const EXCEPTION_ID = "1e4c8b2a-6f2d-4c55-9a0e-7f00a0000002";
const LONG_ID = "1e4c8b2a-6f2d-4c55-9a0e-7f00a0000003";
const SERVICE_ID = "1e4c8b2a-6f2d-4c55-9a0e-7f00a0000004";
const SPECIAL_ID = "1e4c8b2a-6f2d-4c55-9a0e-7f00a0000005";

const lookups: WizardLookups = toWizardLookups({
  property: [{ id: PROPERTY_ID, name: "منتجع أريج" }],
  category: [{ id: CATEGORY_ID, name: "شقة", description: "وحدة سكنية مستقلة" }],
  features: [{ id: WIFI_ID, name: "واي فاي", type: "feature" }],
  safety_element: [{ id: SMOKE_ID, name: "كاشف دخان", type: "safety_element" }],
  exceptional: [{ id: SPECIAL_ID, name: "جاكوزي", type: "exceptional_feature" }],
  main_description: [{ id: MAIN_ID, name: "هادئ" }],
  exceptions: [{ id: EXCEPTION_ID, title: "No smoking" }],
  long_price: [{ id: LONG_ID, name: "خصم 7 أيام", description: "أسبوع", type: "day" }],
  hosting_type: [{ id: HOSTING_ID, name: "فرد" }],
  entryMethods: [{ id: ENTRY_ID, name: "استقبال" }],
  services: [{ id: SERVICE_ID, name: "تنظيف", ide: 4, price: 100, required: 0 }],
});

const photos = { cover: true, gallery: 5 };
const ctx: WizardContext = { lookups, photos };
const stepOf = (name: (typeof WIZARD_STEPS)[number]) => WIZARD_STEPS.indexOf(name) + 1;

/** A draft that passes every step (a new property). */
function complete(): WizardDraft {
  return {
    ...emptyDraft(),
    mode: "property",
    furnishing: "furnished",
    unitNumber: "A-12",
    categoryId: CATEGORY_ID,
    guests: 4,
    features: [WIFI_ID, SMOKE_ID, SPECIAL_ID],
    title: "شقة سكنية مفروشة",
    description: "وصف قصير",
    lat: "24.7136",
    lng: "46.6753",
    street: "طريق الملك فهد",
    building: "12",
    city: "الرياض",
    neighborhood: "العليا",
    zipCode: "12211",
    mainItems: [MAIN_ID],
    exceptions: [EXCEPTION_ID],
    reservationType: "request",
    dailyOn: true,
    dailyPrice: "150",
    limitBooking: true,
    minBooking: "1",
    maxBooking: "30",
    weekendOn: true,
    weekendPrice: "180",
    depositOn: true,
    depositPercent: "20",
    services: [SERVICE_ID],
    newServices: [{ name: "تقديم وجبات", price: "200" }],
    discounts: { [LONG_ID]: "10" },
    entryMethodId: ENTRY_ID,
    hostingId: HOSTING_ID,
    checkIn: "16:00",
    checkOut: "12:00",
    houseRules: "ممنوع التدخين",
  };
}

describe("wizard steps", () => {
  it("has 18 steps; a unit of an existing property skips the address steps", () => {
    expect(LAST_STEP).toBe(18);
    const unit = { mode: "unit" as const };
    expect(isSkipped(stepOf("location"), unit)).toBe(true);
    expect(isSkipped(stepOf("address"), unit)).toBe(true);
    expect(isSkipped(stepOf("location"), { mode: "property" })).toBe(false);
    expect(nextStep(stepOf("title"), unit)).toBe(stepOf("vibe"));
    expect(prevStep(stepOf("vibe"), unit)).toBe(stepOf("title"));
    expect(nextStep(stepOf("title"), { mode: "property" })).toBe(stepOf("location"));
    expect(nextStep(LAST_STEP, unit)).toBe(LAST_STEP);
    expect(prevStep(1, unit)).toBe(0);
  });

  it("needs the mode, and a property of the owner for a unit", () => {
    const d = emptyDraft();
    expect(stepErrors(1, d, ctx)).toEqual({ mode: "required" });
    expect(stepErrors(1, { ...d, mode: "unit" }, ctx)).toEqual({ propertyId: "required" });
    expect(stepErrors(1, { ...d, mode: "unit", propertyId: SERVICE_ID }, ctx)).toEqual({
      propertyId: "invalid",
    });
    expect(canProceed(1, { ...d, mode: "unit", propertyId: PROPERTY_ID }, ctx)).toBe(true);
    expect(canProceed(1, { ...d, mode: "property" }, ctx)).toBe(true);
    // No property yet: a unit cannot be added.
    const none = { lookups: { ...lookups, properties: [] }, photos };
    expect(canProceed(1, { ...d, mode: "unit" }, none)).toBe(false);
  });

  it("requires choices only when the backend has options", () => {
    const d = complete();
    expect(stepErrors(stepOf("stayType"), { ...d, categoryId: "" }, ctx)).toEqual({
      categoryId: "required",
    });
    const empty = { lookups: { ...lookups, categories: [], entryMethods: [] }, photos };
    expect(canProceed(stepOf("stayType"), { ...d, categoryId: "" }, empty)).toBe(true);
    expect(canProceed(stepOf("entry"), { ...d, entryMethodId: "" }, empty)).toBe(true);
    // On the server (no lookups) only the id shape is checked.
    const server = { lookups: null, photos };
    expect(canProceed(stepOf("stayType"), { ...d, categoryId: "" }, server)).toBe(true);
    expect(stepErrors(stepOf("stayType"), { ...d, categoryId: "x" }, server)).toEqual({
      categoryId: "invalid",
    });
  });

  it("checks guests, photos, title and description lengths", () => {
    const d = complete();
    expect(stepErrors(stepOf("guests"), { ...d, guests: 0 }, ctx)).toEqual({ guests: "min" });
    expect(stepErrors(stepOf("guests"), { ...d, guests: 101 }, ctx)).toEqual({ guests: "max" });
    expect(
      stepErrors(stepOf("photos"), d, { lookups, photos: { cover: false, gallery: 4 } }),
    ).toEqual({ cover: "required", gallery: "photos_min" });
    expect(canProceed(stepOf("photos"), d, ctx)).toBe(true);
    expect(stepErrors(stepOf("title"), { ...d, title: " " }, ctx)).toEqual({ title: "required" });
    expect(stepErrors(stepOf("title"), { ...d, title: "x".repeat(31) }, ctx)).toEqual({
      title: "too_long",
    });
    expect(stepErrors(stepOf("title"), { ...d, description: "x".repeat(2501) }, ctx)).toEqual({
      description: "too_long",
    });
  });

  it("checks the map point and the city", () => {
    const d = complete();
    expect(stepErrors(stepOf("location"), { ...d, lat: "", lng: "" }, ctx)).toEqual({});
    expect(stepErrors(stepOf("location"), { ...d, lat: "91" }, ctx)).toEqual({ lat: "invalid" });
    expect(stepErrors(stepOf("location"), { ...d, lng: "" }, ctx)).toEqual({ lat: "invalid" });
    expect(stepErrors(stepOf("address"), { ...d, city: "" }, ctx)).toEqual({ city: "required" });
  });

  it("checks prices, booking limits, weekend prices and the deposit", () => {
    const d = complete();
    const prices = stepOf("prices");
    expect(stepErrors(prices, { ...d, dailyOn: false, hourlyOn: false }, ctx)).toEqual({
      dailyPrice: "required",
    });
    expect(stepErrors(prices, { ...d, dailyPrice: "12.5" }, ctx)).toEqual({
      dailyPrice: "integer",
    });
    expect(stepErrors(prices, { ...d, dailyPrice: "0" }, ctx)).toEqual({ dailyPrice: "min" });
    expect(stepErrors(prices, { ...d, hourlyOn: true }, ctx)).toEqual({ hourlyPrice: "required" });
    expect(stepErrors(prices, { ...d, minBooking: "5", maxBooking: "2" }, ctx)).toEqual({
      maxBooking: "order",
    });
    expect(canProceed(prices, { ...d, limitBooking: false, minBooking: "x" }, ctx)).toBe(true);
    const weekend = stepOf("weekend");
    expect(stepErrors(weekend, { ...d, weekendPrice: "abc" }, ctx)).toEqual({
      weekendPrice: "number",
    });
    expect(
      stepErrors(
        weekend,
        { ...d, weekendMode: "perDay", weekendDays: { thursday: "1", friday: "", saturday: "2" } },
        ctx,
      ),
    ).toEqual({ "weekend.friday": "required" });
    expect(stepErrors(weekend, { ...d, depositPercent: "101" }, ctx)).toEqual({
      depositPercent: "max",
    });
  });

  it("checks new services, discounts and times", () => {
    const d = complete();
    expect(
      stepErrors(stepOf("services"), { ...d, newServices: [{ name: "", price: "x" }] }, ctx),
    ).toEqual({ "newServices.0.name": "required", "newServices.0.price": "number" });
    expect(stepErrors(stepOf("discounts"), { ...d, discounts: { [LONG_ID]: "" } }, ctx)).toEqual({
      [`discount.${LONG_ID}`]: "required",
    });
    expect(stepErrors(stepOf("discounts"), { ...d, discounts: { [LONG_ID]: "0" } }, ctx)).toEqual({
      [`discount.${LONG_ID}`]: "min",
    });
    expect(stepErrors(stepOf("host"), { ...d, checkIn: "25:00" }, ctx)).toEqual({
      checkIn: "time",
    });
  });

  it("needs the unit number, check-in and check-out, and letters in names (QA B1, B4, B5)", () => {
    const d = complete();
    expect(stepErrors(stepOf("classification"), { ...d, unitNumber: " " }, ctx)).toEqual({
      unitNumber: "required",
    });
    expect(stepErrors(stepOf("classification"), { ...d, unitNumber: "101" }, ctx)).toEqual({});
    expect(stepErrors(stepOf("host"), { ...d, checkIn: "", checkOut: "" }, ctx)).toEqual({
      checkIn: "required",
      checkOut: "required",
    });
    expect(canProceed(stepOf("host"), { ...d, checkOut: "" }, ctx)).toBe(false);
    expect(stepErrors(stepOf("title"), { ...d, title: ".." }, ctx)).toEqual({ title: "letters" });
    expect(stepErrors(stepOf("title"), { ...d, title: "Villa 7" }, ctx)).toEqual({});
    expect(stepErrors(stepOf("address"), { ...d, city: "..", street: "12" }, ctx)).toEqual({
      city: "letters",
      street: "letters",
    });
    expect(stepErrors(stepOf("address"), { ...d, street: "" }, ctx)).toEqual({});
    expect(stepErrors(stepOf("address"), { ...d, street: "شارع 15" }, ctx)).toEqual({});
  });

  it("finds the first step with a problem, skipping the address of a unit", () => {
    expect(firstInvalidStep(complete(), ctx)).toBeNull();
    expect(firstInvalidStep({ ...complete(), title: "" }, ctx)).toBe(stepOf("title"));
    const unit = { ...complete(), mode: "unit" as const, propertyId: PROPERTY_ID, city: "" };
    expect(firstInvalidStep(unit, ctx)).toBeNull();
    expect(firstInvalidStep(complete(), { lookups, photos: { cover: true, gallery: 2 } })).toBe(
      stepOf("photos"),
    );
  });
});

describe("wizard body (POST /business/property/add)", () => {
  it("sends a new property with its first unit and every field the backend has", () => {
    expect(wizardBody(complete(), lookups.services)).toEqual({
      num_step: 1,
      is_complete_unit: 1,
      nameUnit: "شقة سكنية مفروشة",
      descriptionUnit: "وصف قصير",
      furnished: 1,
      num_unit: "A-12",
      unit_category_id: CATEGORY_ID,
      num_person_guest: 4,
      features: [WIFI_ID, SMOKE_ID, SPECIAL_ID],
      main_items: [MAIN_ID],
      exception: [EXCEPTION_ID],
      reservation_type: "request",
      price: 150,
      type: "day",
      deposit: 20,
      less_time_reservation: 1,
      more_time_reservation: 30,
      last_week_price: [
        { day: "thursday", price: "180" },
        { day: "friday", price: "180" },
        { day: "saturday", price: "180" },
      ],
      long_time_prices: [{ id: LONG_ID, price: 10 }],
      selected_services: [SERVICE_ID],
      // Numbers continue after the owner's highest saved service (4).
      services: [{ name: "تقديم وجبات", ide: 5, price: "200", required: 0 }],
      entry_method_id: ENTRY_ID,
      type_hosting_id: HOSTING_ID,
      access_time: "16:00",
      leaving_time: "12:00",
      house_rules: "ممنوع التدخين",
      nameProperty: "شقة سكنية مفروشة",
      descriptionProperty: "وصف قصير",
      is_complete_property: 1,
      location: {
        city: "الرياض",
        neighborhood: "العليا",
        street: "طريق الملك فهد",
        building: "12",
        zip_code: "12211",
        lat: "24.7136",
        lng: "46.6753",
      },
    });
  });

  it("sends a unit of an existing property without a property or a location", () => {
    const body = wizardBody({ ...complete(), mode: "unit", propertyId: PROPERTY_ID });
    expect(body.property_id).toBe(PROPERTY_ID);
    expect(body).not.toHaveProperty("nameProperty");
    expect(body).not.toHaveProperty("location");
    expect(body).not.toHaveProperty("is_complete_property");
  });

  it("leaves out what is off or empty", () => {
    const d: WizardDraft = {
      ...complete(),
      unitNumber: "",
      depositOn: false,
      features: [],
      limitBooking: false,
      weekendOn: false,
      discounts: {},
      services: [],
      newServices: [],
      checkIn: "",
      houseRules: "  ",
    };
    const body = wizardBody(d);
    for (const key of [
      "num_unit",
      "features",
      "less_time_reservation",
      "more_time_reservation",
      "last_week_price",
      "long_time_prices",
      "selected_services",
      "services",
      "access_time",
      "house_rules",
      "deposit",
      "hour_price",
    ]) {
      expect(body, key).not.toHaveProperty(key);
    }
  });

  it("sends furnished as 1 or 0, and the deposit as a percent only when it is on", () => {
    expect(wizardBody({ ...complete(), furnishing: "unfurnished" }).furnished).toBe(0);
    expect(wizardBody({ ...complete(), furnishing: null })).not.toHaveProperty("furnished");
    expect(wizardBody({ ...complete(), depositPercent: "35" }).deposit).toBe(35);
    expect(
      wizardBody({ ...complete(), depositOn: false, depositPercent: "35" }),
    ).not.toHaveProperty("deposit");
  });

  it("sends the day price, the hour price, or the day price with hour_price when both are on", () => {
    const d = complete();
    expect(sentPrice(d)).toEqual({ price: 150, type: "day" });
    expect(sentPrice({ ...d, hourlyOn: true, hourlyPrice: "40" })).toEqual({
      price: 150,
      type: "day",
      hourPrice: 40,
    });
    expect(sentPrice({ ...d, dailyOn: false, hourlyOn: true, hourlyPrice: "40" })).toEqual({
      price: 40,
      type: "hour",
    });
    const both = wizardBody({ ...d, hourlyOn: true, hourlyPrice: "40" });
    expect(both).toMatchObject({ price: 150, type: "day", hour_price: 40 });
    const hourOnly = wizardBody({ ...d, dailyOn: false, hourlyOn: true, hourlyPrice: "40" });
    expect(hourOnly).toMatchObject({ price: 40, type: "hour" });
    expect(hourOnly).not.toHaveProperty("hour_price");
    expect(
      wizardBody({
        ...d,
        weekendMode: "perDay",
        weekendDays: { thursday: "100", friday: "120", saturday: "130" },
      }).last_week_price,
    ).toEqual([
      { day: "thursday", price: "100" },
      { day: "friday", price: "120" },
      { day: "saturday", price: "130" },
    ]);
  });

  it("maps backend error keys to their step", () => {
    expect(stepOfBackendField("features.2")).toBe(stepOf("amenities"));
    expect(stepOfBackendField("location.city")).toBe(stepOf("address"));
    expect(stepOfBackendField("price")).toBe(stepOf("prices"));
    expect(stepOfBackendField("hour_price")).toBe(stepOf("prices"));
    expect(stepOfBackendField("furnished")).toBe(stepOf("classification"));
    expect(stepOfBackendField("deposit")).toBe(stepOf("weekend"));
    expect(stepOfBackendField("unknown")).toBeNull();
  });
});

describe("wizard draft", () => {
  it("is kept per account and read back as it was saved", () => {
    expect(draftKey("42")).toBe("withu.business.add-wizard.42");
    const d = { ...complete(), step: 7 };
    expect(parseDraft(JSON.stringify(d))).toEqual(d);
  });

  it("drops broken drafts and fixes broken fields", () => {
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft("{")).toBeNull();
    expect(parseDraft(JSON.stringify({ ...complete(), v: 2 }))).toBeNull();
    const parsed = parseDraft(
      JSON.stringify({
        v: 1,
        step: 99,
        mode: "other",
        guests: -3,
        title: 5,
        features: ["a", 1],
        dailyOn: "yes",
        discounts: { x: "5", y: 3 },
        newServices: [{ name: "a", price: "1" }, { name: 2 }],
      }),
    );
    expect(parsed).toMatchObject({
      step: 0,
      mode: null,
      guests: 1,
      title: "",
      features: ["a"],
      dailyOn: true,
      discounts: { x: "5" },
      newServices: [{ name: "a", price: "1" }],
    });
  });

  it("toggles ids in a list", () => {
    expect(toggled(["a"], "b")).toEqual(["a", "b"]);
    expect(toggled(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("wizard lookups", () => {
  it("maps every list of GET /business/allFeatures", () => {
    expect(lookups.categories).toEqual([
      { id: CATEGORY_ID, name: "شقة", description: "وحدة سكنية مستقلة" },
    ]);
    expect(lookups.exceptions).toEqual([{ id: EXCEPTION_ID, name: "No smoking" }]);
    expect(lookups.exceptional).toEqual([{ id: SPECIAL_ID, name: "جاكوزي" }]);
    expect(lookups.mainItems).toEqual([{ id: MAIN_ID, name: "هادئ" }]);
    expect(lookups.longPrices[0]).toMatchObject({ id: LONG_ID, name: "خصم 7 أيام" });
    expect(lookups.services).toEqual([{ id: SERVICE_ID, name: "تنظيف", ide: 4, price: 100 }]);
    expect(toWizardLookups(null).categories).toEqual([]);
  });

  it("finds a city or typed coordinates for the map", () => {
    const cities = wizardCitiesOf({
      cities: [
        { name: "الرياض", center_latitude: "24.7136", center_longitude: "46.6753" },
        { name: "Jeddah", center_latitude: "21.5", center_longitude: "39.17" },
        { name: "بلا مركز", center_latitude: null, center_longitude: null },
      ],
    });
    expect(cities.map((c) => c.name)).toEqual(["الرياض", "Jeddah"]);
    expect(findPlace("الرياض", cities)).toEqual({ name: "الرياض", lat: 24.7136, lng: 46.6753 });
    expect(findPlace("jed", cities)?.name).toBe("Jeddah");
    expect(findPlace("24.1, 46.2", cities)).toEqual({ name: "24.1, 46.2", lat: 24.1, lng: 46.2 });
    expect(findPlace("95, 46", cities)).toBeNull();
    expect(findPlace("مكة", cities)).toBeNull();
  });

  it("finds an Arabic city without its article and with letter variants (QA B2)", () => {
    const cities = [
      { name: "الرياض", lat: 24.7, lng: 46.7 },
      { name: "مكة المكرمة", lat: 21.4, lng: 39.8 },
      { name: "الأحساء", lat: 25.4, lng: 49.6 },
    ];
    expect(findPlace("رياض", cities)?.name).toBe("الرياض");
    expect(findPlace("الرياض", cities)?.name).toBe("الرياض");
    expect(findPlace("مكه", cities)?.name).toBe("مكة المكرمة");
    expect(findPlace("المكرمه", cities)?.name).toBe("مكة المكرمة");
    expect(findPlace("الاحساء", cities)?.name).toBe("الأحساء");
    expect(findPlace("احساء", cities)?.name).toBe("الأحساء");
    expect(findPlace("جدة", cities)).toBeNull();
    expect(placeKey("الرِّياض")).toBe("رياض");
  });

  it("keeps the video to common types under the action limit", () => {
    expect(videoProblem({ type: "video/mp4", size: 1000 })).toBeNull();
    expect(videoProblem({ type: "image/png", size: 1000 })).toBe("video_type");
    expect(videoProblem({ type: "video/webm", size: 26 * 1024 * 1024 })).toBe("video_size");
  });
});
