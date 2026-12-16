import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Row } from "@/lib/catalog/home-data";
import { defaultGuests } from "@/lib/search/guests";
import type { SearchState } from "@/lib/search/query";
import { defaultFilters, type StayFilters } from "@/lib/stays/filters";
import {
  getStayCities,
  getStayFilterOptions,
  searchStays,
  stayPageOf,
  storedCityName,
  toListing,
  unitCountOf,
} from "./stays-data";

type Answer = { status?: number; body?: unknown } | Error;

/** A fake backend: every GET is logged as "path?query" and answered by `route`. */
const backend = vi.hoisted(() => ({
  calls: [] as string[],
  route: (() => ({ status: 500 })) as (path: string, query: string) => Answer,
}));

// The real client needs the env and a running backend; these tests only drive the GET answers.
vi.mock("@/lib/auth", () => ({
  api: () => ({
    GET: async (path: string, init: { querySerializer?: () => string } = {}) => {
      const query = init.querySerializer?.() ?? "";
      backend.calls.push(query ? `${path}?${decodeURIComponent(query)}` : path);
      const answer = backend.route(path, query);
      if (answer instanceof Error) throw answer;
      const status = answer.status ?? 200;
      const ok = status < 300;
      return {
        data: ok ? answer.body : undefined,
        error: ok ? undefined : answer.body,
        response: { ok, status },
      };
    },
  }),
}));
// Outside a React server render there is no request cache: every call reaches the fake backend.
vi.mock("react", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  cache: <T>(fn: T) => fn,
}));

const UNITS = "/api/v1/displayActiveUnits";
const CONFIG = "/api/v1/translatedConfig";
const CITIES = "/api/v1/public/cities";

const noSearch: SearchState = {
  city: "",
  dates: { start: null, end: null },
  guests: defaultGuests,
};
const withFilters = (patch: Partial<StayFilters>): StayFilters => ({ ...defaultFilters, ...patch });

/** A unit as GET /displayActiveUnits returns it (only the fields the page reads). */
const unit = (id: string, patch: Row = {}): Row => ({
  id,
  title: "فيلا النخيل",
  translated_data: { title: "Nakheel Villa" },
  rating_details: { current_overall_rating: 4.5, total_reviewers: 2 },
  price: { price: "1200", type: "day" },
  discount_price: { price_after_discount: 1100, total: 1290.5 },
  category: { name: "Villa" },
  images: [],
  property: {
    name: "منتجع أريج",
    location: {
      lat: "24.8136",
      lng: "46.6353",
      city: "الرياض",
      neighborhood: "الملقا",
      translated_data: { city: "Riyadh", neighborhood: "Al Malqa" },
    },
  },
  ...patch,
});

const pager = (data: Row[], patch: Row = {}) => ({
  success: true,
  data: { current_page: 1, last_page: 1, per_page: 12, total: data.length, data, ...patch },
});
const count = (n: number): Answer => ({ body: { success: true, data: { count: n } } });
const config = (patch: Row = {}): Answer => ({
  body: {
    success: true,
    data: {
      categories: [
        { id: "cat-villa", name: "Villa" },
        { id: "cat-chalet", name: "Chalet", image: "images/PropertySection/UnitCategory/c.png" },
      ],
      features: [{ id: "wifi", name: "Wi-Fi", type: "feature" }],
      main_info: [{ id: "bed-id", name: "Bedrooms" }],
      cities: [],
      ...patch,
    },
  },
});
const isCount = (query: string) => query === "get_count=1";

beforeEach(() => {
  backend.calls.length = 0;
  backend.route = () => ({ status: 500 });
});

describe("displayActiveUnits rows -> stays", () => {
  it("maps a unit to a card, a map pin and a list row", () => {
    expect(toListing(unit("u1"), "en")).toEqual({
      id: "u1",
      title: "Nakheel Villa",
      location: "Riyadh, Al Malqa",
      // No photo uploaded: the placeholder.
      image: "/mock/stay-2.webp",
      rating: 4.5,
      reviewCount: 2,
      currency: "SAR",
      pricePerNight: 1100,
      totalPrice: 1290.5,
      furnishing: null,
      city: "Riyadh",
      district: "Al Malqa",
      typeLabel: "Villa",
      latitude: 24.8136,
      longitude: 46.6353,
    });
  });

  it("reads furnished or unfurnished from the unit, unknown when it is not set", () => {
    expect(toListing(unit("u1", { furnished: true }), "en")?.furnishing).toBe("furnished");
    expect(toListing(unit("u1", { furnished: false }), "en")?.furnishing).toBe("unfurnished");
    expect(toListing(unit("u1", { furnished: null }), "en")?.furnishing).toBeNull();
  });

  it("shows the unit's cover, else its first photo, through the same-origin /media route", () => {
    const cover = "images/PropertySection/Unit/cover_20261128120000_a1b2c3.jpg";
    const pool = "images/PropertySection/Unit/pool_20261128120001_d4e5f6.png";
    const images = [{ id: "i1", url: pool, video: null }];
    expect(toListing(unit("u1", { "main-image": cover, images }), "ar")?.image).toBe(
      `/media/${cover}`,
    );
    expect(toListing(unit("u1", { "main-image": null, images }), "ar")?.image).toBe(
      `/media/${pool}`,
    );
    // Only stored paths of the photo folders: anything else keeps the placeholder.
    const outside = unit("u1", { "main-image": "https://evil.example/a.jpg", images: [] });
    expect(toListing(outside, "ar")?.image).toBe("/mock/stay-2.webp");
  });

  it("falls back to the stored texts and drops impossible coordinates", () => {
    const row = unit("u2", {
      translated_data: null,
      discount_price: null,
      rating_details: null,
      property: { location: { lat: "abc", lng: "46.6", city: "جدة", neighborhood: "الشاطئ" } },
    });
    expect(toListing(row, "ar")).toMatchObject({
      title: "فيلا النخيل",
      location: "جدة، الشاطئ",
      pricePerNight: 1200,
      totalPrice: 1200,
      rating: 0,
      latitude: null,
      longitude: null,
    });
    const far = unit("u3", { property: { location: { lat: "95", lng: "46.6" } } });
    expect(toListing(far, "ar")?.latitude).toBeNull();
    expect(toListing({ title: "no id" }, "ar")).toBeNull();
  });

  it("reads the count and the pager", () => {
    expect(unitCountOf({ data: { count: 3 } })).toBe(3);
    expect(unitCountOf({ data: null })).toBeNull();
    expect(unitCountOf("Bad gateway")).toBeNull();

    const page = stayPageOf(
      pager([unit("u1"), unit("u2")], { current_page: 2, last_page: 4, total: 40 }),
      "ar",
      2,
      12,
    );
    expect(page).toMatchObject({ total: 40, page: 2, pageCount: 4, source: "api" });
    expect(page?.stays.map((s) => s.id)).toEqual(["u1", "u2"]);
    expect(stayPageOf({ data: { count: 3 } }, "ar", 1, 12)).toBeNull();
    expect(stayPageOf(null, "ar", 1, 12)).toBeNull();
  });

  it("sends a picked city under its stored name", () => {
    const shown = [{ id: "c1", name: "Jeddah", image: null }];
    const stored = [{ id: "c1", name: "جدة", image: null }];
    expect(storedCityName(" jeddah ", shown, stored)).toBe("جدة");
    expect(storedCityName("Abha", shown, stored)).toBe("Abha");
    expect(storedCityName("Jeddah", shown, [])).toBe("Jeddah");
    expect(storedCityName("", shown, stored)).toBe("");
  });
});

describe("stays page source", () => {
  it("shows real units with the backend's paging when it has active units", async () => {
    backend.route = (path, query) =>
      path === CONFIG
        ? config()
        : isCount(query)
          ? count(14)
          : {
              body: pager([unit("u13"), unit("u14")], { current_page: 2, last_page: 2, total: 14 }),
            };

    const page = await searchStays("ar", withFilters({ page: 2, type: "cat-villa" }), noSearch);
    expect(page).toMatchObject({ source: "api", total: 14, page: 2, pageCount: 2 });
    expect(page.stays.map((s) => s.title)).toEqual(["Nakheel Villa", "Nakheel Villa"]);
    expect(backend.calls).toContain(`${UNITS}?page=2&per_page=12&category_id=cat-villa`);
    // The types of the filters and the categories row, with the category's own icon if it has one.
    expect((await getStayFilterOptions("ar")).types).toEqual([
      { id: "cat-villa", label: "Villa", icon: null },
      {
        id: "cat-chalet",
        label: "Chalet",
        icon: "/media/images/PropertySection/UnitCategory/c.png",
      },
    ]);
  });

  it("uses the mock only when the backend has no active units", async () => {
    backend.route = (path, query) => (path === CONFIG ? config() : isCount(query) ? count(0) : {});

    const page = await searchStays("ar", defaultFilters, noSearch);
    expect(page.source).toBe("mock");
    expect(page.stays).toHaveLength(12);
    expect(page.stays.every((s) => s.id.startsWith("mock-stay-"))).toBe(true);
    expect(backend.calls.filter((c) => c.startsWith(`${UNITS}?page`))).toEqual([]);
    expect((await getStayCities("ar")).map((c) => c.id)).toContain("mock-city-1");
  });

  it("shows an error, not the mock, when the backend fails", async () => {
    const failed = { stays: [], total: 0, page: 1, pageCount: 1, source: "error" };

    backend.route = () => new Error("connect ECONNREFUSED");
    expect(await searchStays("ar", defaultFilters, noSearch)).toEqual(failed);
    expect(await getStayFilterOptions("ar")).toMatchObject({ types: [], amenities: [] });

    backend.route = () => ({ status: 502, body: "Bad gateway" });
    expect(await searchStays("ar", defaultFilters, noSearch)).toEqual(failed);

    backend.route = (path, query) =>
      path === CONFIG ? config() : isCount(query) ? count(3) : { status: 500, body: {} };
    expect(await searchStays("en", withFilters({ view: "map" }), noSearch)).toEqual(failed);
    expect(backend.calls).toContain(`${UNITS}?page=1&per_page=50`);
  });

  it("shows the last page for a page past the end", async () => {
    backend.route = (path, query) => {
      if (path === CONFIG) return config();
      if (isCount(query)) return count(3);
      const page = Number(new URLSearchParams(query).get("page"));
      return {
        body: pager(page === 1 ? [unit("u1"), unit("u2"), unit("u3")] : [], {
          current_page: page,
          last_page: 1,
          total: 3,
        }),
      };
    };

    const page = await searchStays("ar", withFilters({ page: 5 }), noSearch);
    expect(page).toMatchObject({ source: "api", page: 1, pageCount: 1, total: 3 });
    expect(page.stays).toHaveLength(3);
    expect(backend.calls.filter((c) => c.startsWith(`${UNITS}?page`))).toEqual([
      `${UNITS}?page=5&per_page=12`,
      `${UNITS}?page=1&per_page=12`,
    ]);
  });

  it("offers the backend's cities and searches a picked one by its stored name", async () => {
    backend.route = (path, query) => {
      if (path === CONFIG) return config({ cities: [{ id: "c1", name: "Jeddah" }] });
      if (path === CITIES) return { body: { success: true, data: [{ id: "c1", name: "جدة" }] } };
      return isCount(query) ? count(3) : { body: pager([unit("u1")]) };
    };

    expect(await getStayCities("en")).toEqual([{ id: "c1", name: "Jeddah", image: null }]);
    const page = await searchStays("en", defaultFilters, { ...noSearch, city: "Jeddah" });
    expect(page.source).toBe("api");
    expect(backend.calls).toContain(`${CITIES}?per_page=0`);
    expect(backend.calls).toContain(`${UNITS}?page=1&per_page=12&city=جدة`);
  });

  it("does not show mock cities next to real units", async () => {
    backend.route = (path, query) => (path === CONFIG ? config() : isCount(query) ? count(3) : {});
    expect(await getStayCities("ar")).toEqual([]);
  });
});
