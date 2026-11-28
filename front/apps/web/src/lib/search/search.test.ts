import { describe, expect, it } from "vitest";
import {
  addMonths,
  dayState,
  emptyRange,
  isIsoDate,
  monthCells,
  nightsBetween,
  selectDay,
  todayIso,
} from "./calendar";
import {
  bookingGuests,
  canChange,
  changeGuests,
  defaultGuests,
  guestLimits,
  parseGuests,
} from "./guests";
import { searchHref, searchParamsOf } from "./query";

describe("calendar range", () => {
  it("starts a range on the first click and closes it on a later day", () => {
    const first = selectDay(emptyRange, "2026-11-23");
    expect(first).toEqual({ start: "2026-11-23", end: null });
    expect(selectDay(first, "2026-12-21")).toEqual({ start: "2026-11-23", end: "2026-12-21" });
  });

  it("restarts when the second click is on or before the start", () => {
    const start = { start: "2026-11-23", end: null };
    expect(selectDay(start, "2026-11-20")).toEqual({ start: "2026-11-20", end: null });
    expect(selectDay(start, "2026-11-23")).toEqual({ start: "2026-11-23", end: null });
  });

  it("starts over after a full range", () => {
    const full = { start: "2026-11-23", end: "2026-12-21" };
    expect(selectDay(full, "2026-12-01")).toEqual({ start: "2026-12-01", end: null });
  });

  it("marks start, end and the days between", () => {
    const range = { start: "2026-11-28", end: "2026-12-02" };
    expect(dayState(range, "2026-11-28")).toBe("start");
    expect(dayState(range, "2026-11-30")).toBe("inRange");
    expect(dayState(range, "2026-12-01")).toBe("inRange");
    expect(dayState(range, "2026-12-02")).toBe("end");
    expect(dayState(range, "2026-12-03")).toBe("none");
    expect(dayState({ start: "2026-11-28", end: null }, "2026-11-29")).toBe("none");
  });

  it("counts nights across a month end", () => {
    expect(nightsBetween({ start: "2026-11-23", end: "2026-12-21" })).toBe(28);
    expect(nightsBetween({ start: "2026-11-23", end: null })).toBe(0);
  });

  it("lays out a month with Sunday first", () => {
    // 1 November 2026 is a Sunday; 1 December 2026 is a Tuesday.
    const nov = monthCells({ year: 2026, month: 10 });
    expect(nov[0]).toBe("2026-11-01");
    expect(nov).toHaveLength(30);
    const dec = monthCells({ year: 2026, month: 11 });
    expect(dec.slice(0, 3)).toEqual([null, null, "2026-12-01"]);
    expect(dec.at(-1)).toBe("2026-12-31");
    expect(monthCells({ year: 2028, month: 1 }).filter(Boolean)).toHaveLength(29);
  });

  it("moves between months and years", () => {
    expect(addMonths({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(addMonths({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
  });

  it("validates ISO dates and formats today", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-2-3")).toBe(false);
    expect(todayIso(new Date(2026, 10, 3))).toBe("2026-11-03");
  });
});

describe("guests counter", () => {
  it("keeps at least one adult and caps every kind", () => {
    expect(changeGuests(defaultGuests, "adults", -1).adults).toBe(1);
    expect(canChange(defaultGuests, "adults", -1)).toBe(false);
    expect(canChange(defaultGuests, "adults", 1)).toBe(true);
    const full = { ...defaultGuests, pets: guestLimits.pets.max };
    expect(changeGuests(full, "pets", 1).pets).toBe(guestLimits.pets.max);
    expect(canChange(full, "pets", 1)).toBe(false);
  });

  it("changes one kind only", () => {
    const next = changeGuests(defaultGuests, "children", 1);
    expect(next).toEqual({ adults: 1, children: 1, infants: 0, pets: 0 });
    expect(defaultGuests.children).toBe(0);
  });

  it("counts adults and children as booking guests", () => {
    expect(bookingGuests({ adults: 2, children: 1, infants: 1, pets: 1 })).toBe(3);
  });

  it("parses URL params with clamping", () => {
    const params = new URLSearchParams("adults=0&children=3&infants=x&pets=99");
    expect(parseGuests((k) => params.get(k))).toEqual({
      adults: 1,
      children: 3,
      infants: 0,
      pets: guestLimits.pets.max,
    });
  });
});

describe("search query", () => {
  it("builds the stays URL with backend parameter names", () => {
    const href = searchHref("/stays", {
      city: " الرياض ",
      dates: { start: "2026-11-23", end: "2026-12-21" },
      guests: { adults: 2, children: 1, infants: 0, pets: 0 },
    });
    expect(href).toBe(
      "/stays?city=%D8%A7%D9%84%D8%B1%D9%8A%D8%A7%D8%B6&startDate=2026-11-23&endDate=2026-12-21&adults=2&children=1",
    );
  });

  it("leaves out empty values and a half range end", () => {
    const params = searchParamsOf({
      city: "",
      dates: { start: "2026-11-23", end: null },
      guests: defaultGuests,
    });
    expect(params.toString()).toBe("startDate=2026-11-23");
    expect(searchHref("/stays", { city: "", dates: emptyRange, guests: defaultGuests })).toBe(
      "/stays",
    );
  });
});
