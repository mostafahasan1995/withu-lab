import { describe, expect, it } from "vitest";
import {
  editPricesHref,
  noPriceFilters,
  parsePriceFilters,
  parsePriceForm,
  priceFormErrors,
  pricesBackendQuery,
  pricesHref,
  toPriceList,
  toUnitPrices,
  updatePricesBody,
  type PriceForm,
} from "./prices";

const UNIT = "1b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a01";
const PROPERTY = "2b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a02";
const WEEK = "3b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a03";
const NEW_HOME = "4b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a04";
const MONTH = "5b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a05";

const lookups = [
  { id: NEW_HOME, name: "العرض الترويجي للمسكن الجديد", description: null },
  { id: WEEK, name: "سعر لكل 7 أيام", description: "إقامة 7 ليالٍ أو أكثر" },
  { id: MONTH, name: "خصم شهري" },
];

/** A `showUnitPrice` answer. */
const shown = (patch: Record<string, unknown> = {}) => ({
  title: "شقة سكنية كسوة ديلوكس",
  type: "day",
  unit_price: "300",
  hour_price: null,
  deposit: "10",
  long_time_prices: [{ id: WEEK, name: "Weekly", type: "day", num_day: 7, price: 12 }],
  last_week_price: [],
  less_time_reservation: 0,
  more_time_reservation: 0,
  ...patch,
});

const formOf = (data: unknown) => {
  const prices = toUnitPrices(UNIT, data, lookups);
  if (!prices) throw new Error("no prices");
  return prices;
};

describe("price list filters", () => {
  it("reads the URL and drops what is invalid", () => {
    expect(parsePriceFilters({ q: "  شقق ", sort: "oldest", page: "3" })).toEqual({
      search: "شقق",
      sort: "oldest",
      page: 3,
    });
    expect(parsePriceFilters({ sort: "cheap", page: "-1" })).toEqual(noPriceFilters);
  });

  it("builds the backend query and the page href", () => {
    const f = { search: "Villa", sort: "oldest" as const, page: 2 };
    expect(pricesBackendQuery(f)).toBe("page=2&per_page=10&search=Villa&sort=oldest");
    expect(pricesBackendQuery(noPriceFilters)).toBe("page=1&per_page=10");
    expect(pricesHref(f)).toBe("/business/pricing/prices?q=Villa&sort=oldest&page=2");
    expect(pricesHref(noPriceFilters)).toBe("/business/pricing/prices");
    expect(editPricesHref(UNIT)).toBe(`/business/pricing/prices/${UNIT}/edit`);
  });
});

describe("price list rows", () => {
  const page = {
    current_page: 1,
    last_page: 2,
    per_page: 10,
    total: 11,
    data: [
      {
        id: PROPERTY,
        name: "شقق مميزة",
        units: [
          {
            id: UNIT,
            title: "شقة سكنية",
            status: "wait",
            deposit: "10",
            price: { price: "300", type: "day", hour_price: "40" },
            long_time_prices: [
              { id: MONTH, num_day: 30, price: 20 },
              { id: WEEK, num_day: 7, price: 12 },
            ],
          },
          {
            id: "6b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a06",
            title: "استوديو",
            status: "active",
            deposit: "0",
            price: { price: "90", type: "hour", hour_price: null },
            long_time_prices: [],
          },
        ],
      },
      { id: "x-no-units", name: "عقار فارغ", units: [] },
      { name: "no id" },
    ],
  };

  it("maps properties, units, the 7-day promotion and the shown state", () => {
    const list = toPriceList(page, "ar", noPriceFilters);
    expect(list.state).toBe("ok");
    if (list.state !== "ok") return;
    expect(list).toMatchObject({ total: 11, page: 1, lastPage: 2, perPage: 10 });
    expect(list.rows).toHaveLength(2);
    const [first, empty] = list.rows;
    expect(first).toMatchObject({ name: "شقق مميزة", displayed: true });
    expect(first?.units[0]).toEqual({
      id: UNIT,
      title: "شقة سكنية",
      displayed: false,
      dayPrice: 300,
      hourPrice: 40,
      weekPercent: 12,
      deposit: 10,
    });
    // An hour-only unit: its price is the hour price.
    expect(first?.units[1]).toMatchObject({ dayPrice: null, hourPrice: 90, weekPercent: null });
    expect(empty).toMatchObject({ units: [], displayed: false });
  });

  it("is an error for an answer that is not a page", () => {
    expect(toPriceList(null, "ar", noPriceFilters)).toEqual({ state: "error" });
  });
});

describe("edit form from the backend", () => {
  it("day price, a promotion on, deposit on, no weekend and no limits", () => {
    const { form, promos, title } = formOf(shown());
    expect(title).toBe("شقة سكنية كسوة ديلوكس");
    expect(promos.map((p) => p.id)).toEqual([NEW_HOME, WEEK, MONTH]);
    expect(form).toMatchObject({
      dailyOn: true,
      dailyPrice: "300",
      hourlyOn: false,
      weekendOn: false,
      weekendMode: "same",
      depositOn: true,
      depositPercent: "10",
      limitOn: false,
    });
    expect(form.promos[WEEK]).toEqual({ on: true, percent: "12" });
    expect(form.promos[NEW_HOME]).toEqual({ on: false, percent: "" });
  });

  it("hour-only units, the hour price next to the day price, and limits", () => {
    expect(formOf(shown({ type: "hour", unit_price: "50" })).form).toMatchObject({
      dailyOn: false,
      hourlyOn: true,
      hourlyPrice: "50",
    });
    expect(
      formOf(shown({ hour_price: "45", less_time_reservation: 2, more_time_reservation: 9 })).form,
    ).toMatchObject({
      dailyOn: true,
      hourlyOn: true,
      hourlyPrice: "45",
      limitOn: true,
      minBooking: "2",
      maxBooking: "9",
    });
  });

  it("three equal weekend days are one price; others are per day", () => {
    const three = (a: number, b: number, c: number) => [
      { day: "thursday", price: String(a) },
      { day: "friday", price: String(b) },
      { day: "saturday", price: String(c) },
    ];
    expect(formOf(shown({ last_week_price: three(9, 9, 9) })).form).toMatchObject({
      weekendOn: true,
      weekendMode: "same",
      weekendPrice: "9",
    });
    const perDay = formOf(
      shown({
        last_week_price: [
          { day: "friday", price: "350" },
          { day: "thursday", price: "320" },
        ],
      }),
    ).form;
    expect(perDay.weekendMode).toBe("perDay");
    expect(perDay.weekendDays).toEqual({
      thursday: { on: true, price: "320" },
      friday: { on: true, price: "350" },
      saturday: { on: false, price: "" },
    });
  });

  it("keeps a promotion of the unit that the lookups miss", () => {
    const extra = "7b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a07";
    const { promos, form } = formOf(
      shown({ long_time_prices: [{ id: extra, name: "خصم 180 يوم", num_day: 180, price: 5 }] }),
    );
    expect(promos.at(-1)).toEqual({ id: extra, name: "خصم 180 يوم", description: null });
    expect(form.promos[extra]).toEqual({ on: true, percent: "5" });
  });

  it("is null for an answer that is not a unit's prices", () => {
    expect(toUnitPrices(UNIT, [], lookups)).toBeNull();
  });
});

const base = (): PriceForm => formOf(shown()).form;

describe("edit form checks", () => {
  it("passes the saved values", () => {
    expect(priceFormErrors(base())).toEqual({});
  });

  it("needs a day or an hour price, valid amounts and percents of 1-100", () => {
    expect(priceFormErrors({ ...base(), dailyOn: false })).toEqual({ dailyPrice: "required" });
    expect(priceFormErrors({ ...base(), dailyPrice: "12.345" })).toEqual({ dailyPrice: "number" });
    expect(priceFormErrors({ ...base(), hourlyOn: true, hourlyPrice: "0" })).toEqual({
      hourlyPrice: "min",
    });
    const f = base();
    expect(
      priceFormErrors({ ...f, promos: { ...f.promos, [MONTH]: { on: true, percent: "120" } } }),
    ).toEqual({ [`promo.${MONTH}`]: "max" });
    expect(priceFormErrors({ ...f, depositPercent: "" })).toEqual({ depositPercent: "required" });
  });

  it("checks the weekend price of the chosen mode only", () => {
    const f = { ...base(), weekendOn: true };
    expect(priceFormErrors({ ...f, weekendPrice: "" })).toEqual({ weekendPrice: "required" });
    const perDay = {
      ...f,
      weekendMode: "perDay" as const,
      weekendDays: {
        thursday: { on: true, price: "abc" },
        friday: { on: false, price: "" },
        saturday: { on: true, price: "10" },
      },
    };
    expect(priceFormErrors(perDay)).toEqual({ "weekend.thursday": "number" });
  });

  it("needs the longest booking above the shortest", () => {
    const f = { ...base(), limitOn: true, minBooking: "3", maxBooking: "3" };
    expect(priceFormErrors(f)).toEqual({ maxBooking: "after" });
    expect(priceFormErrors({ ...f, maxBooking: "4" })).toEqual({});
    expect(priceFormErrors({ ...f, minBooking: "1.5" })).toEqual({ minBooking: "integer" });
  });
});

describe("update body", () => {
  const ids = [NEW_HOME, WEEK, MONTH];

  it("sends day + hour prices, every promotion, deposit and no limits as 0 and 0", () => {
    const f = { ...base(), hourlyOn: true, hourlyPrice: "40" };
    expect(updatePricesBody(f, ids)).toEqual({
      type: "day",
      price: 300,
      hour_price: 40,
      long_time_prices: [
        { id: NEW_HOME, status: 0 },
        { id: WEEK, price: 12, status: 1 },
        { id: MONTH, status: 0 },
      ],
      last_week_price: [],
      deposit: 10,
      less_time_reservation: 0,
      more_time_reservation: 0,
    });
  });

  it("an hour-only unit clears the hour price; deposit off is 0; limits are sent", () => {
    const f = {
      ...base(),
      dailyOn: false,
      hourlyOn: true,
      hourlyPrice: "55.5",
      depositOn: false,
      limitOn: true,
      minBooking: "1",
      maxBooking: "6",
    };
    expect(updatePricesBody(f, [])).toMatchObject({
      type: "hour",
      price: 55.5,
      hour_price: null,
      deposit: 0,
      less_time_reservation: 1,
      more_time_reservation: 6,
    });
  });

  it("sends the three days for one price, or the ticked days", () => {
    const f = { ...base(), weekendOn: true, weekendPrice: "350" };
    expect(updatePricesBody(f, []).last_week_price).toEqual([
      { day: "thursday", price: 350 },
      { day: "friday", price: 350 },
      { day: "saturday", price: 350 },
    ]);
    const perDay = {
      ...f,
      weekendMode: "perDay" as const,
      weekendDays: {
        thursday: { on: true, price: "10" },
        friday: { on: true, price: "10" },
        saturday: { on: false, price: "99" },
      },
    };
    expect(updatePricesBody(perDay, []).last_week_price).toEqual([
      { day: "thursday", price: 10 },
      { day: "friday", price: 10 },
    ]);
    expect(updatePricesBody({ ...perDay, weekendOn: false }, []).last_week_price).toEqual([]);
  });
});

describe("form JSON from the browser", () => {
  it("reads a form back and refuses anything else", () => {
    const f = base();
    expect(parsePriceForm(JSON.stringify(f))).toEqual(f);
    expect(parsePriceForm(null)).toBeNull();
    expect(parsePriceForm("{")).toBeNull();
    expect(parsePriceForm(JSON.stringify({ ...f, dailyOn: "yes" }))).toBeNull();
    expect(parsePriceForm(JSON.stringify({ ...f, weekendMode: "all" }))).toBeNull();
    expect(
      parsePriceForm(JSON.stringify({ ...f, promos: { "not-an-id": { on: true, percent: "1" } } })),
    ).toBeNull();
  });
});
