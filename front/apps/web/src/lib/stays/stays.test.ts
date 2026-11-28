import { describe, expect, it } from "vitest";
import type { StayListing } from "@/lib/catalog/types";
import { parseTile } from "@/lib/map/tiles";
import { defaultGuests } from "@/lib/search/guests";
import { parseSearch, type SearchState } from "@/lib/search/query";
import { mockStayListings } from "@/mocks/stays";
import {
  apiQueryOf,
  applyClientFilters,
  clientOnlyFilters,
  filterMockStays,
  sortStays,
} from "./api-query";
import {
  activeFilterCount,
  clearPanel,
  defaultFilters,
  filtersToParams,
  parseFilters,
  type StayFilters,
} from "./filters";

const fromQuery = (query: string) => {
  const params = new URLSearchParams(query);
  return parseFilters((k) => params.get(k));
};
const noSearch: SearchState = {
  city: "",
  dates: { start: null, end: null },
  guests: defaultGuests,
};
const withFilters = (patch: Partial<StayFilters>): StayFilters => ({ ...defaultFilters, ...patch });

describe("stays filters <-> URL", () => {
  it("gives the defaults for an empty or junk query", () => {
    expect(fromQuery("")).toEqual(defaultFilters);
    expect(
      fromQuery("view=list&page=-2&sort=cheap&furnishing=yes&minPrice=abc&bedrooms=x&booking=,"),
    ).toEqual(defaultFilters);
  });

  it("writes nothing for the defaults and keeps other params", () => {
    expect(filtersToParams(defaultFilters).toString()).toBe("");
    const base = new URLSearchParams("city=Riyadh&adults=2&page=4&view=map");
    expect(filtersToParams(defaultFilters, base).toString()).toBe("city=Riyadh&adults=2");
  });

  it("round-trips every filter", () => {
    const filters: StayFilters = {
      view: "map",
      page: 3,
      sort: "priceAsc",
      furnishing: "unfurnished",
      type: "6ca4021a-6482-4503-b3b9-6d14079c2a23",
      minPrice: 100,
      maxPrice: 900,
      rooms: { ...defaultFilters.rooms, bedrooms: 2, parking: 1 },
      facilities: { amenities: ["a1", "a2"], features: ["f1"], safety: [] },
      booking: ["instant", "hourly"],
    };
    const query = filtersToParams(filters).toString();
    expect(query).toBe(
      "view=map&page=3&sort=priceAsc&furnishing=unfurnished&type=6ca4021a-6482-4503-b3b9-6d14079c2a23&minPrice=100&maxPrice=900&bedrooms=2&parking=1&amenities=a1%2Ca2&features=f1&booking=instant%2Chourly",
    );
    expect(fromQuery(query)).toEqual(filters);
  });

  it("clamps and cleans values", () => {
    const f = fromQuery("minPrice=800&maxPrice=200&bedrooms=99&amenities=a,a,<x>,b&booking=hourly");
    expect(f.minPrice).toBe(800);
    expect(f.maxPrice).toBeNull();
    expect(f.rooms.bedrooms).toBe(10);
    expect(f.facilities.amenities).toEqual(["a", "b"]);
    expect(f.booking).toEqual(["hourly"]);
  });

  it("counts the panel filters and clears them, keeping view and sort", () => {
    const f = fromQuery("view=map&sort=rating&page=2&furnishing=furnished&maxPrice=500&bedrooms=1");
    expect(activeFilterCount(f)).toBe(3);
    expect(clearPanel(f)).toEqual({ ...defaultFilters, view: "map", sort: "rating" });
  });

  it("reads the search bar's params back", () => {
    const p = new URLSearchParams(
      "city=%D8%A7%D9%84%D8%B1%D9%8A%D8%A7%D8%B6&startDate=2026-12-01&endDate=2026-12-04&adults=3&pets=1",
    );
    expect(parseSearch((k) => p.get(k))).toEqual({
      city: "الرياض",
      dates: { start: "2026-12-01", end: "2026-12-04" },
      guests: { ...defaultGuests, adults: 3, pets: 1 },
    });
    const bad = new URLSearchParams("startDate=2026-02-30&endDate=2026-01-01");
    expect(parseSearch((k) => bad.get(k)).dates).toEqual({ start: null, end: null });
  });
});

describe("stays filters -> displayActiveUnits params", () => {
  const mainInfo = { bedrooms: "bed-id", bathrooms: "bath-id" };
  const query = (f: Partial<StayFilters>, search: SearchState = noSearch) =>
    decodeURIComponent(apiQueryOf(withFilters(f), search, { mainInfo }).toString());

  it("sends only paging by default", () => {
    expect(query({})).toBe("page=1&per_page=12");
    expect(query({ view: "map", page: 2 })).toBe("page=2&per_page=50");
  });

  it("maps the search bar (dates only as a pair)", () => {
    const search: SearchState = {
      ...noSearch,
      city: " Riyadh ",
      dates: { start: "2026-12-01", end: "2026-12-03" },
    };
    expect(query({}, search)).toBe(
      "page=1&per_page=12&city=Riyadh&startDate=2026-12-01&endDate=2026-12-03",
    );
    expect(query({}, { ...noSearch, dates: { start: "2026-12-01", end: null } })).toBe(
      "page=1&per_page=12",
    );
  });

  it("sends the price range as a pair, never 0", () => {
    expect(query({ maxPrice: 300 })).toContain("min_price=0.01&max_price=300");
    expect(query({ minPrice: 200 })).toContain("min_price=200&max_price=5000000");
  });

  it("maps type, rooms with a backend id, and facilities", () => {
    const q = query({
      type: "cat-1",
      rooms: { ...defaultFilters.rooms, bedrooms: 2, bathrooms: 1, parking: 3 },
      facilities: { amenities: ["a"], features: ["f"], safety: ["s"] },
    });
    expect(q).toBe(
      "page=1&per_page=12&category_id=cat-1&main_info_id[]=bath-id&main_info_count[]=1&main_info_id[]=bed-id&main_info_count[]=2&feature_ids[]=a&feature_ids[]=f&feature_ids[]=s",
    );
  });

  it("maps the booking switches to type and reservation_type", () => {
    expect(query({ booking: ["instant", "request", "hourly"] })).toBe("page=1&per_page=12");
    expect(query({ booking: ["instant", "request"] })).toContain("type=day");
    expect(query({ booking: ["hourly"] })).toContain("type=hour");
    expect(query({ booking: ["instant"] })).toContain("type=day&reservation_type=auto");
    expect(query({ booking: ["request", "hourly"] })).toContain("reservation_type=request");
    expect(query({ booking: ["request", "hourly"] })).not.toMatch(/(^|&)type=/);
  });

  it("lists what only the browser side can filter", () => {
    const f = withFilters({
      furnishing: "furnished",
      sort: "priceDesc",
      rooms: { ...defaultFilters.rooms, bedrooms: 1, kitchens: 1 },
    });
    expect(clientOnlyFilters(f, { mainInfo })).toEqual(["furnishing", "kitchens", "sort"]);
  });
});

describe("mock stays filtering", () => {
  const all = mockStayListings("ar");
  const run = (f: Partial<StayFilters>, search: SearchState = noSearch) =>
    filterMockStays(all, (s) => s.facts, withFilters(f), search);

  it("has 12 located stays", () => {
    expect(all).toHaveLength(12);
    expect(all.every((s) => s.latitude !== null && s.longitude !== null)).toBe(true);
    expect(run({})).toHaveLength(12);
  });

  it("filters like the backend would", () => {
    expect(run({ furnishing: "unfurnished" }).every((s) => s.furnishing === "unfurnished")).toBe(
      true,
    );
    expect(run({ maxPrice: 200 }).every((s) => s.pricePerNight <= 200)).toBe(true);
    expect(run({ rooms: { ...defaultFilters.rooms, bedrooms: 5 } })).toHaveLength(2);
    expect(run({ booking: ["hourly"] })).toHaveLength(2);
    expect(run({}, { ...noSearch, city: "جدة" })).toHaveLength(0);
    expect(run({}, { ...noSearch, guests: { ...defaultGuests, adults: 10 } })).toHaveLength(3);
  });

  it("sorts by price and rating", () => {
    const prices = run({ sort: "priceAsc" }).map((s) => s.pricePerNight);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(run({ sort: "rating" })[0]?.rating).toBe(4.9);
  });

  it("keeps real units of unknown furnishing", () => {
    const stay = all[0] as StayListing;
    const unknown = { ...stay, id: "x", furnishing: null };
    const kept = applyClientFilters([stay, unknown], withFilters({ furnishing: "unfurnished" }));
    expect(kept.map((s) => s.id)).toEqual(["x"]);
    expect(sortStays([], "priceAsc")).toEqual([]);
  });
});

describe("map tile addresses", () => {
  it("accepts valid tiles only", () => {
    expect(parseTile("12", "2580", "1754.pbf")).toEqual({ z: 12, x: 2580, y: 1754 });
    expect(parseTile("15", "0", "0.pbf")).toBeNull();
    expect(parseTile("2", "4", "0.pbf")).toBeNull();
    expect(parseTile("2", "1", "1.png")).toBeNull();
    expect(parseTile("2", "..", "1.pbf")).toBeNull();
  });
});
