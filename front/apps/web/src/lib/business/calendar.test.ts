import { describe, expect, it } from "vitest";
import {
  calendarHref,
  daysBetween,
  isEditable,
  monthGrid,
  nextSelection,
  nightsProblem,
  parseCalendarParams,
  percentProblem,
  priceProblem,
  shiftMonth,
  summarize,
  toCalendarMonth,
  toCalendarUnits,
  unitLabel,
  westernDigits,
  windowProblem,
  type CalendarDay,
} from "./calendar";
import { nightKindOf, rentLinesOf } from "./map";

const UNIT = "1b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a01";
const DISCOUNT = "3b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a03";
const BOOKING = "4b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a04";

/** A `GET business/calendar/:unit` answer for November 2026 (today the 20th). */
const answer = (patch: Record<string, unknown> = {}) => ({
  unit: {
    id: UNIT,
    title: "الوحدة 1",
    property_id: "p",
    property_name: "561",
    rent_type: "day",
    base_price: 120,
    hour_price: null,
    less_time_reservation: 2,
    more_time_reservation: 0,
    availability_window: "3",
    discounts: [
      { id: DISCOUNT, key: "k", name: "خصم 180 يوم", num_day: 180, enabled: true, percent: 10 },
      { id: "x", key: "y", name: "خصم شهري", num_day: 30, enabled: false, percent: null },
    ],
    enabled_discounts: 1,
  },
  month: "2026-11",
  today: "2026-11-20",
  days: Array.from({ length: 30 }, (_, i) => {
    const date = `2026-11-${String(i + 1).padStart(2, "0")}`;
    return {
      date,
      price: date === "2026-11-25" ? 100 : 120,
      source: date === "2026-11-25" ? "day" : "base",
      day_price: date === "2026-11-25" ? 100 : null,
      blocked: date === "2026-11-26",
      blocked_hours: [],
      past: date < "2026-11-20",
      booking:
        date === "2026-11-27" || date === "2026-11-28"
          ? { id: BOOKING, unique_id: "BN000123", guest: "سالم" }
          : null,
    };
  }),
  ...patch,
});

const month = () => {
  const view = toCalendarMonth(answer());
  if (!view) throw new Error("no calendar");
  return view;
};

describe("calendar params and links", () => {
  it("keeps a real unit id and month only", () => {
    expect(parseCalendarParams({ unit: UNIT, month: "2026-11" })).toEqual({
      unit: UNIT,
      month: "2026-11",
    });
    expect(parseCalendarParams({ unit: "abc", month: "2026-13" })).toEqual({
      unit: null,
      month: null,
    });
    expect(calendarHref(UNIT, "2026-12")).toBe(`/business/calendar?unit=${UNIT}&month=2026-12`);
    expect(calendarHref(UNIT)).toBe(`/business/calendar?unit=${UNIT}`);
    expect(calendarHref(null)).toBe("/business/calendar");
  });

  it("moves months across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-11", 0)).toBe("2026-11");
  });
});

describe("month grid", () => {
  it("fills whole weeks from Sunday, with the days around the month", () => {
    // 1 November 2026 is a Sunday; the 30th a Monday: 5 weeks, 5 days of December.
    const cells = monthGrid("2026-11");
    expect(cells).toHaveLength(35);
    expect(cells[0]).toEqual({ date: "2026-11-01", inMonth: true });
    expect(cells[29]).toEqual({ date: "2026-11-30", inMonth: true });
    expect(cells.slice(30).map((c) => c.date)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
    // 1 December 2026 is a Tuesday: two days of November first.
    const december = monthGrid("2026-12");
    expect(december.slice(0, 3)).toEqual([
      { date: "2026-11-29", inMonth: false },
      { date: "2026-11-30", inMonth: false },
      { date: "2026-12-01", inMonth: true },
    ]);
    expect(december.length % 7).toBe(0);
  });

  it("lists a range both ways", () => {
    expect(daysBetween("2026-11-03", "2026-11-01")).toEqual([
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
    ]);
  });
});

describe("backend answers", () => {
  it("reads the units for the picker", () => {
    const units = toCalendarUnits([
      { id: UNIT, title: "الوحدة 1", property_name: "561", rent_type: "hour" },
      { title: "no id" },
    ]);
    expect(units).toEqual([{ id: UNIT, title: "الوحدة 1", propertyName: "561", rentType: "hour" }]);
    expect(unitLabel(units[0]!)).toBe("561 · الوحدة 1");
    expect(unitLabel({ title: "وحدة", propertyName: null })).toBe("وحدة");
  });

  it("reads the month: settings, discounts and days", () => {
    const view = month();
    expect(view.unit).toMatchObject({
      basePrice: 120,
      minNights: 2,
      maxNights: 0,
      windowMonths: 3,
      enabledDiscounts: 1,
    });
    expect(view.unit.discounts[0]).toEqual({
      id: DISCOUNT,
      name: "خصم 180 يوم",
      enabled: true,
      percent: 10,
    });
    expect(view.days).toHaveLength(30);
    expect(view.days[24]).toMatchObject({ date: "2026-11-25", price: 100, source: "day" });
    expect(view.days[26]?.booking).toEqual({ id: BOOKING, code: "BN000123", guest: "سالم" });
    expect(toCalendarMonth({ month: "2026-11" })).toBeNull();
    expect(toCalendarMonth(answer({ month: "2026-13" }))).toBeNull();
  });
});

describe("picking days", () => {
  const day = (date: string) => month().days.find((d) => d.date === date) as CalendarDay;

  it("lets only today and later days without a booking change", () => {
    expect(isEditable(day("2026-11-19"))).toBe(false);
    expect(isEditable(day("2026-11-20"))).toBe(true);
    expect(isEditable(day("2026-11-27"))).toBe(false);
    expect(isEditable(undefined)).toBe(false);
  });

  it("makes a range from a first and a last day; shift+click ranges too", () => {
    let s = nextSelection(null, "2026-11-22", false);
    expect(s).toEqual({ anchor: "2026-11-22", end: "2026-11-22" });
    s = nextSelection(s, "2026-11-24", false);
    expect(s).toEqual({ anchor: "2026-11-22", end: "2026-11-24" });
    // A click after a range starts again; on the only picked day it clears.
    s = nextSelection(s, "2026-11-29", false);
    expect(s).toEqual({ anchor: "2026-11-29", end: "2026-11-29" });
    expect(nextSelection(s, "2026-11-29", false)).toBeNull();
    expect(nextSelection({ anchor: "2026-11-22", end: "2026-11-24" }, "2026-11-25", true)).toEqual({
      anchor: "2026-11-22",
      end: "2026-11-25",
    });
  });

  it("sums up a range: booked days skipped, shared status and price", () => {
    const days = month().days;
    const range = summarize({ anchor: "2026-11-29", end: "2026-11-25" }, days);
    expect(range.days).toHaveLength(5);
    expect(range.booked).toBe(2);
    expect(range.editable.map((d) => d.date)).toEqual(["2026-11-25", "2026-11-26", "2026-11-29"]);
    // One blocked, two free; 100 and 120.
    expect(range.status).toBeNull();
    expect(range.price).toBeNull();
    const one = summarize({ anchor: "2026-11-26", end: "2026-11-26" }, days);
    expect(one).toMatchObject({ status: "blocked", price: 120, booked: 0 });
    const free = summarize({ anchor: "2026-11-21", end: "2026-11-23" }, days);
    expect(free).toMatchObject({ status: "available", price: 120 });
  });
});

describe("values of the edit boxes", () => {
  it("checks prices (2 decimals at most, 1 or more) and Arabic digits", () => {
    expect(priceProblem("100")).toBeNull();
    expect(priceProblem("99.5")).toBeNull();
    expect(priceProblem("١٠٠")).toBeNull();
    expect(westernDigits("١٢٫٥")).toBe("12.5");
    expect(priceProblem("")).toBe("required");
    expect(priceProblem("1.234")).toBe("number");
    expect(priceProblem("abc")).toBe("number");
    expect(priceProblem("0")).toBe("min");
  });

  it("checks whole percents 1-100 and months ahead", () => {
    expect(percentProblem("10")).toBeNull();
    expect(percentProblem("0")).toBe("min");
    expect(percentProblem("101")).toBe("max");
    expect(percentProblem("7.5")).toBe("integer");
    expect(windowProblem("6")).toBeNull();
    expect(windowProblem("0")).toBe("min");
  });

  it("allows no limit (0) and wants the maximum above the minimum when both are set", () => {
    expect(nightsProblem("min", "0", 5)).toBeNull();
    expect(nightsProblem("min", "3", 0)).toBeNull();
    expect(nightsProblem("max", "10", 3)).toBeNull();
    expect(nightsProblem("max", "3", 3)).toBe("maxAfterMin");
    expect(nightsProblem("min", "6", 5)).toBe("maxAfterMin");
    expect(nightsProblem("max", "-1", 0)).toBe("integer");
  });
});

describe("quotes with a day price", () => {
  it("shows a night priced by its date as its weekday, after the weekday groups' order", () => {
    // 2027-01-06 is a Wednesday.
    expect(nightKindOf("2027-01-06")).toBe("wednesday");
    expect(nightKindOf("other_days")).toBe("other_days");
    const lines = rentLinesOf(
      {
        details_unit_prices: [
          {
            title: "الوحدة 1",
            days: {
              other_days: { count: 3, afterPrice: 102, total_price_after: 306 },
              "2027-01-06": { count: 1, afterPrice: 85, total_price_after: 85 },
              thursday: { count: 1, afterPrice: 127.5, total_price_after: 127.5 },
            },
          },
        ],
      },
      "ar",
    );
    expect(lines.map((l) => [l.kind, l.count, l.price])).toEqual([
      ["wednesday", 1, 85],
      ["thursday", 1, 127.5],
      ["other_days", 3, 102],
    ]);
  });
});
