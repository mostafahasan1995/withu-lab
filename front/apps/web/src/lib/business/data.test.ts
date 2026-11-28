import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBooking, getBookings, getOverview, getWorkspaceName } from "./data";
import { noFilters } from "./query";

/** Fake backend: `path?query` -> the envelope's `data`, or an HTTP status for an error. */
const backend = vi.hoisted(() => {
  const state = { routes: {} as Record<string, unknown>, calls: [] as string[] };
  const client = {
    GET: async (path: string, init: { querySerializer: () => string }) => {
      const query = init.querySerializer();
      const key = query ? `${path}?${query}` : path;
      state.calls.push(key);
      const hit = state.routes[key];
      if (hit === undefined || typeof hit === "number") {
        const status = typeof hit === "number" ? hit : 500;
        return { data: { success: false }, response: { ok: false, status } };
      }
      return { data: { success: true, message: "ok", data: hit }, response: { ok: true } };
    },
  };
  return { state, client, session: { current: null as null | { actor: string } } };
});

// The real modules need a Next.js request (cookies, env).
vi.mock("@withu/auth", () => ({
  readSession: async () =>
    backend.session.current && { ...backend.session.current, accessToken: "t" },
}));
vi.mock("@/lib/auth", () => ({ api: () => backend.client, sessionConfig: () => ({}) }));

const R = "/api/v1/business/reservation";
const UUID = "0b6c1c9e-0000-4000-8000-000000000001";
const row = (id: string, status: string, from: string, price: string) => ({
  id,
  unique_id: `BN-${id.slice(-3)}`,
  status,
  from: `${from} 16:00:00`,
  to: `${from} 23:00:00`,
  final_price: price,
  user_ordinary: { username: "Sarah" },
  units: [{ title: "Chalet" }],
});
const page = (data: unknown[], total = data.length, lastPage = 1) => ({
  current_page: 1,
  data,
  last_page: lastPage,
  per_page: 10,
  total,
});

beforeEach(() => {
  backend.state.routes = {};
  backend.state.calls = [];
  backend.session.current = { actor: "business" };
});

describe("without a business session", () => {
  it("never calls the backend and shows the error state", async () => {
    backend.session.current = { actor: "ordinary" };
    expect(await getOverview("ar", "2026-11-28")).toEqual({ state: "error" });
    expect(await getBookings("ar", noFilters)).toEqual({ state: "error" });
    expect(await getWorkspaceName("ar")).toBeNull();
    expect(backend.state.calls).toEqual([]);
  });
});

describe("an owner without any reservation", () => {
  beforeEach(() => {
    backend.state.routes[`${R}?per_page=1`] = page([], 0);
  });

  it("shows the mock overview, every number marked as mock", async () => {
    const data = await getOverview("en", "2026-11-28");
    expect(data.state).toBe("ok");
    if (data.state !== "ok") return;
    expect(data.stats.totalBookings).toBe(12);
    expect(new Set(Object.values(data.sources))).toEqual(new Set(["mock"]));
  });

  it("lists, filters and opens the mock bookings", async () => {
    const list = await getBookings("en", { ...noFilters, status: "accept" });
    expect(list).toMatchObject({ state: "ok", source: "mock", total: 8 });
    expect(await getBooking("en", "mock-booking-WU-2011")).toMatchObject({
      state: "ok",
      source: "mock",
      booking: { code: "WU-2011" },
    });
    expect(await getBooking("en", "nope")).toEqual({ state: "not_found" });
  });
});

describe("an owner with reservations", () => {
  beforeEach(() => {
    const r = backend.state.routes;
    r[`${R}?per_page=1`] = page([row("a1", "accept", "2026-12-01", "100")], 3);
    r[`${R}?per_page=5`] = page([
      row("a1", "accept", "2026-12-01", "100"),
      row("a2", "pending", "2026-12-02", "50"),
      row("a3", "accept", "2026-11-01", "20.5"),
    ]);
    r[`${R}?per_page=1&status=accept&from_date=2026-11-28`] = page([], 1);
    r["/api/v1/business/unit?per_page=1"] = page([], 2);
    r[`${R}?status=accept&page=1&per_page=100`] = page(
      [row("a1", "accept", "2026-12-01", "100")],
      2,
      2,
    );
    r[`${R}?status=accept&page=2&per_page=100`] = page([row("a3", "accept", "2026-11-01", "20.5")]);
  });

  it("builds the overview from the real routes", async () => {
    const data = await getOverview("en", "2026-11-28");
    expect(data).toMatchObject({
      state: "ok",
      stats: { totalBookings: 3, upcoming: 1, revenue: 120.5, activeUnits: 2 },
      sources: { totalBookings: "api", upcoming: "api", revenue: "api", activeUnits: "api" },
    });
    if (data.state !== "ok") return;
    expect(data.recent.map((b) => [b.code, b.status])).toEqual([
      ["BN-a1", "accept"],
      ["BN-a2", "pending"],
      ["BN-a3", "accept"],
    ]);
  });

  it("shows the error state when one of the numbers cannot be read", async () => {
    backend.state.routes["/api/v1/business/unit?per_page=1"] = 503;
    expect(await getOverview("en", "2026-11-28")).toEqual({ state: "error" });
  });

  it("forwards the filters and reads the page numbers", async () => {
    backend.state.routes[`${R}?page=2&per_page=10&status=accept&from_date=2026-12-01`] = {
      ...page([row("a1", "accept", "2026-12-01", "100")], 11, 2),
      current_page: 2,
    };
    const list = await getBookings("en", {
      ...noFilters,
      status: "accept",
      from: "2026-12-01",
      page: 2,
    });
    expect(list).toMatchObject({ state: "ok", source: "api", total: 11, page: 2, lastPage: 2 });
  });

  it("opens one booking, 404 is not found, a bad id never reaches the backend", async () => {
    backend.state.routes[`${R}/${UUID}`] = { ...row(UUID, "accept", "2026-12-01", "100") };
    expect(await getBooking("en", UUID)).toMatchObject({
      state: "ok",
      source: "api",
      booking: { id: UUID, amount: 100 },
    });
    backend.state.routes[`${R}/${UUID}`] = 404;
    expect(await getBooking("en", UUID)).toEqual({ state: "not_found" });
    backend.state.routes[`${R}/${UUID}`] = 500;
    expect(await getBooking("en", UUID)).toEqual({ state: "error" });
    backend.state.calls = [];
    expect(await getBooking("en", "../x")).toEqual({ state: "not_found" });
    expect(backend.state.calls).not.toContain(`${R}/../x`);
  });

  it("names reception guests from the owner's customer list", async () => {
    backend.state.routes[`${R}?page=1&per_page=10`] = page([
      { ...row("a9", "accept", "2026-12-01", "100"), user_ordinary_id: "o1", user_ordinary: {} },
    ]);
    backend.state.routes["/api/v1/business/CustomerList/FiltersAndSearch?per_page=100"] = page([
      { user_ordinary_id: "o1", username: "سارة القحطاني" },
    ]);
    const list = await getBookings("ar", noFilters);
    expect(list.state === "ok" && list.rows[0]?.guest).toBe("سارة القحطاني");
  });

  it("reads the workspace name from the profile", async () => {
    backend.state.routes["/api/v1/business/profile"] = { user: { company_name: "Areej Co" } };
    expect(await getWorkspaceName("en")).toBe("Areej Co");
  });
});
