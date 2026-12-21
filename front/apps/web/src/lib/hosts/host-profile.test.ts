import { describe, expect, it } from "vitest";
import {
  HOST_SEARCH_MAX,
  HOST_UNITS_PER_PAGE,
  hostPageHref,
  hostPageState,
  hostUnitsQuery,
  toHostProfile,
} from "./host-profile";

const HOST = "0b9d7f0e-7f3e-4d54-8c1e-6a9f1b2c3d4e";
const STAY = "5c1f2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f";

/** GET /profile/:id `data` as the backend sends it (public: private fields null, no phone). */
const profile = (user: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({
  user: {
    id: HOST,
    username: "محمد أحمد",
    company_name: null,
    image: "images/Business/Profile/photo_1.jpg",
    logo: null,
    about: "نستقبلكم منذ 2015.",
    email: null,
    response_rate: 100,
    response_time: "within_hour",
    reviews: [
      {
        id: "r2",
        rating: "4.5",
        reason: "تعامل راقٍ.",
        created_at: "2026-12-08T10:00:00.000000Z",
        user_ordinary: { id: "u2", username: "محمد علي", company_name: null, image: null },
      },
      {
        id: "r1",
        rating: "3.0",
        reason: "جيد.",
        created_at: "2026-11-30T22:30:00.000Z",
        user_ordinary: { id: "u1", username: null, company_name: "شركة", image: null },
      },
    ],
    ...user,
  },
  review_count: 2,
  average_rating: 3.75,
  ...extra,
});

describe("toHostProfile", () => {
  it("maps the host, the one rating, the response time and the reviews in the API order", () => {
    expect(toHostProfile(profile())).toEqual({
      id: HOST,
      name: "محمد أحمد",
      photo: "/media/images/Business/Profile/photo_1.jpg",
      about: "نستقبلكم منذ 2015.",
      rating: 3.75,
      reviewCount: 2,
      responseTime: "within_hour",
      reviews: [
        { id: "r2", name: "محمد علي", date: "2026-12-08", rating: 4.5, text: "تعامل راقٍ." },
        // 22:30 UTC is the next day in Riyadh (app time).
        { id: "r1", name: "شركة", date: "2026-12-01", rating: 3, text: "جيد." },
      ],
    });
  });

  it("prefers the company name, falls back to the logo, and hides an unknown response time", () => {
    const host = toHostProfile(
      profile({
        company_name: "شركة الضيافة",
        image: null,
        logo: "images/Business/Logo/logo.png",
        response_time: null,
        about: "  ",
      }),
    );
    expect(host).toMatchObject({
      name: "شركة الضيافة",
      photo: "/media/images/Business/Logo/logo.png",
      responseTime: null,
      about: null,
    });
  });

  it("no reviews: rating 0 and count 0, whatever the average says", () => {
    const host = toHostProfile(profile({ reviews: [] }, { review_count: 0, average_rating: 0 }));
    expect(host).toMatchObject({ rating: 0, reviewCount: 0, reviews: [] });
  });

  it("refuses a photo outside the allowed folders and an unknown bucket", () => {
    const host = toHostProfile(
      profile({ image: "https://evil.example/x.jpg", response_time: "soon" }),
    );
    expect(host).toMatchObject({ photo: null, responseTime: null });
  });

  it("is null for an unknown host (`user: null`) or a body that is not a profile", () => {
    expect(toHostProfile({ user: null })).toBeNull();
    expect(toHostProfile(null)).toBeNull();
    expect(toHostProfile({ user: { username: "x" } })).toBeNull();
  });
});

describe("host page URL state", () => {
  const read = (query: string) => {
    const params = new URLSearchParams(query);
    return (key: string) => params.get(key);
  };

  it("reads q, page and the stay back link", () => {
    expect(hostPageState(read(`q=%20فيلا%20&page=3&stay=${STAY}`))).toEqual({
      search: "فيلا",
      page: 3,
      stay: STAY,
    });
  });

  it("defaults bad values: page 1, no stay, a capped search", () => {
    expect(hostPageState(read("page=-2&stay=x"))).toEqual({ search: "", page: 1, stay: null });
    expect(hostPageState(read("page=1.5")).page).toBe(1);
    expect(hostPageState(read(`q=${"a".repeat(300)}`)).search).toHaveLength(HOST_SEARCH_MAX);
  });

  it("builds the page links, leaving out the defaults", () => {
    const path = `/hosts/${HOST}`;
    expect(hostPageHref(path, { search: "", page: 1, stay: null })).toBe(path);
    expect(hostPageHref(path, { search: "شقة بحر", page: 2, stay: STAY })).toBe(
      `${path}?stay=${STAY}&q=%D8%B4%D9%82%D8%A9+%D8%A8%D8%AD%D8%B1&page=2`,
    );
  });

  it("asks the backend for one page of the host's units, with the search when given", () => {
    expect(hostUnitsQuery(HOST, "", 1)).toBe(
      `owner_id=${HOST}&page=1&per_page=${HOST_UNITS_PER_PAGE}`,
    );
    expect(new URLSearchParams(hostUnitsQuery(HOST, "Sea", 2)).get("search")).toBe("Sea");
  });
});
