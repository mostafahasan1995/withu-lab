import { describe, expect, it } from "vitest";
import { defaultGuests } from "@/lib/search/guests";
import type { SearchState } from "@/lib/search/query";
import { mockExperienceListings } from "@/mocks/experiences";
import {
  defaultExperienceFilters,
  experienceFiltersToParams,
  filterMockExperiences,
  parseExperienceFilters,
} from "./filters";

const fromQuery = (query: string) => {
  const params = new URLSearchParams(query);
  return parseExperienceFilters((k) => params.get(k));
};
const noSearch: SearchState = {
  city: "",
  dates: { start: null, end: null },
  guests: defaultGuests,
};
const NOW = Date.UTC(2026, 10, 25, 12);

describe("experiences filters <-> URL", () => {
  it("gives the defaults for an empty or junk query", () => {
    expect(fromQuery("")).toEqual(defaultExperienceFilters);
    expect(fromQuery("view=list&page=-2")).toEqual(defaultExperienceFilters);
    expect(fromQuery("page=0")).toEqual(defaultExperienceFilters);
  });

  it("reads the map view and a page, capping huge pages", () => {
    expect(fromQuery("view=map&page=3")).toEqual({ view: "map", page: 3 });
    expect(fromQuery("page=999999999").page).toBe(10_000);
  });

  it("writes nothing for the defaults and keeps the search params", () => {
    expect(experienceFiltersToParams(defaultExperienceFilters).toString()).toBe("");
    const base = new URLSearchParams("city=Riyadh&adults=2&page=4&view=map");
    expect(experienceFiltersToParams(defaultExperienceFilters, base).toString()).toBe(
      "city=Riyadh&adults=2",
    );
    expect(experienceFiltersToParams({ view: "map", page: 2 }, base).toString()).toBe(
      "city=Riyadh&adults=2&view=map&page=2",
    );
  });

  it("round-trips", () => {
    const filters = { view: "map", page: 5 } as const;
    const params = experienceFiltersToParams(filters);
    expect(parseExperienceFilters((k) => params.get(k))).toEqual(filters);
  });
});

describe("experiences mock search", () => {
  const all = mockExperienceListings("en", NOW);
  const search = (patch: Partial<SearchState>) =>
    filterMockExperiences(all, (e) => e.facts, { ...noSearch, ...patch });

  it("has unique ids, located pins and countdowns in the future", () => {
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
    for (const e of all) {
      expect(e.latitude).not.toBeNull();
      expect(e.longitude).not.toBeNull();
      expect(Date.parse(e.startsAt)).toBeGreaterThan(NOW);
    }
    // The first countdown matches the design: 1 day 11 h 17 min 37 s.
    expect(Date.parse(all[0]!.startsAt) - NOW).toBe(((35 * 60 + 17) * 60 + 37) * 1000);
  });

  it("returns everything without search choices", () => {
    expect(search({})).toHaveLength(all.length);
  });

  it("matches the city by name, ignoring case and spaces", () => {
    expect(search({ city: " riyadh " })).toHaveLength(all.length);
    expect(search({ city: "Jeddah" })).toEqual([]);
  });

  it("keeps experiences that run on the chosen weekday", () => {
    // 2026-11-23 is a Monday: weekend-only experiences drop out.
    const monday = search({ dates: { start: "2026-11-23", end: null } });
    expect(monday.length).toBeGreaterThan(0);
    expect(monday.length).toBeLessThan(all.length);
    expect(monday.every((e) => e.facts.weekdays.includes(1))).toBe(true);
  });

  it("keeps experiences that take the guests (adults + children)", () => {
    const group = search({ guests: { ...defaultGuests, adults: 6, children: 3 } });
    expect(group.length).toBeGreaterThan(0);
    expect(group.every((e) => e.facts.maxGuests >= 9)).toBe(true);
    expect(search({ guests: { ...defaultGuests, adults: 16 } })).toEqual([]);
  });

  it("uses the Arabic names in Arabic, as the search bar sends them", () => {
    const ar = mockExperienceListings("ar", NOW);
    const riyadh = filterMockExperiences(ar, (e) => e.facts, { ...noSearch, city: "الرياض" });
    expect(riyadh.length).toBeGreaterThan(0);
    expect(riyadh.every((e) => e.city === "الرياض")).toBe(true);
  });
});
