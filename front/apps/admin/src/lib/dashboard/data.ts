import "server-only";
import { readSession } from "@withu/auth";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { api, sessionConfig } from "@/lib/auth";
import {
  mockFollowUps,
  mockLatestBookings,
  mockOccupancy,
  mockPerformance,
  mockStats,
} from "@/mocks/dashboard";
import { isBookingStatus, type DashboardBooking, type DashboardData } from "./types";

/**
 * Data of the admin dashboard, read with the signed-in admin's token.
 *
 * Real routes (backend withunew-back, `admin/*` need an admin token):
 * - GET /admin/reservation?per_page=…&status=…  totals by status and the latest bookings
 * - GET /admin/unit/notAccepted                  units waiting for review (total)
 * - GET /admin/accountStatements/all             revenue (`sums.final_price`)
 * - GET /displayActiveUnits?get_count=1          active units
 * There is no statistics route: the chart, the occupancy rate and the stat trends are mocks.
 * While the backend has no reservation at all (staging today) or cannot be reached, the whole
 * dashboard uses the mocks of src/mocks/dashboard.ts. A backend error never breaks the page.
 */

const TIMEOUT_MS = 4000;
const signal = () => AbortSignal.timeout(TIMEOUT_MS);

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

type Client = ReturnType<typeof api>;

/** Session client for this request, or null without a usable admin session. */
export const adminClient = cache(async (locale: Locale): Promise<Client | null> => {
  const session = await readSession(sessionConfig());
  return session?.actor === "admin" ? api(locale, session.accessToken) : null;
});

/** `data` of the envelope (`{ success, message, data }`), or null on any error. */
async function getData(client: Client, path: string, query: string): Promise<unknown> {
  try {
    // Swagger has no query params or response schema for these routes.
    const { data, response } = await client.GET(path as "/api/v1/admin/reservation", {
      params: { query: {} as never },
      querySerializer: () => query,
      signal: signal(),
    });
    const body: unknown = data;
    return response.ok && isRow(body) ? body.data : null;
  } catch {
    return null;
  }
}

/** `total` of a Laravel-style page (`{ data: [...], total }`). */
const totalOf = (data: unknown) => (isRow(data) ? num(data.total) : null);

const reservations = (client: Client, query: string) =>
  getData(client, "/api/v1/admin/reservation", query);

/** Reservation counts by status; also feeds the sidebar badge. Cached per request. */
export const reservationCounts = cache(async (locale: Locale) => {
  const client = await adminClient(locale);
  if (!client) return null;
  const [all, pending, paymentPending, cancelled, accepted] = await Promise.all([
    reservations(client, "per_page=1"),
    reservations(client, "per_page=1&status=pending"),
    reservations(client, "per_page=1&status=payment_pending"),
    reservations(client, "per_page=1&status=cancel"),
    reservations(client, "per_page=1&status=accept"),
  ]);
  const total = totalOf(all);
  if (total === null) return null;
  return {
    total,
    pending: totalOf(pending) ?? 0,
    paymentPending: totalOf(paymentPending) ?? 0,
    cancelled: totalOf(cancelled) ?? 0,
    accepted: totalOf(accepted) ?? 0,
  };
});

/** Badge of "Bookings" in the sidebar: booking requests waiting for approval. */
export async function getNavBadges(locale: Locale): Promise<{ bookings?: number }> {
  const counts = await reservationCounts(locale);
  if (!counts || counts.total === 0) return { bookings: mockFollowUps.bookingRequests };
  return counts.pending > 0 ? { bookings: counts.pending } : {};
}

/** A text that may be translated (`{ ar, en }`) or plain. */
function textOf(value: unknown, locale: Locale): string | null {
  if (isRow(value)) return str(value[locale]) ?? str(value.ar) ?? str(value.en);
  return str(value);
}

export function toBooking(row: Row, locale: Locale): DashboardBooking | null {
  const id = str(row.id);
  const status = row.status;
  if (!id || !isBookingStatus(status)) return null;
  const tenant = isRow(row.user_ordinary) ? row.user_ordinary : {};
  const units = Array.isArray(row.units) ? row.units.filter(isRow) : [];
  const property = isRow(row.property) ? row.property : {};
  return {
    id,
    code: str(row.unique_id) ?? id.slice(0, 8),
    guest: str(tenant.username) ?? str(tenant.company_name) ?? "-",
    unit: textOf(units[0]?.title, locale) ?? textOf(property.name, locale) ?? "-",
    arrival: str(row.from)?.slice(0, 10) ?? null,
    amount: num(row.final_price),
    status,
  };
}

export async function getDashboard(locale: Locale): Promise<DashboardData> {
  const mock: DashboardData = {
    stats: mockStats,
    performance: mockPerformance,
    occupancy: mockOccupancy,
    latestBookings: mockLatestBookings(locale),
    followUps: mockFollowUps,
    sources: {
      stats: "mock",
      performance: "mock",
      occupancy: "mock",
      latest: "mock",
      followUps: "mock",
    },
  };

  const client = await adminClient(locale);
  const counts = await reservationCounts(locale);
  if (!client || !counts || counts.total === 0) return mock;

  const [latest, waitingUnits, statements, active] = await Promise.all([
    reservations(client, "per_page=5"),
    getData(client, "/api/v1/admin/unit/notAccepted", "per_page=1"),
    getData(client, "/api/v1/admin/accountStatements/all", ""),
    getData(client, "/api/v1/displayActiveUnits", "get_count=1"),
  ]);
  const latestRows = isRow(latest) && Array.isArray(latest.data) ? latest.data.filter(isRow) : [];
  const revenue = isRow(statements) && isRow(statements.sums) ? statements.sums.final_price : null;
  const share = (n: number) => Math.round((n / counts.total) * 100);

  return {
    stats: {
      totalBookings: { value: counts.total, trend: null },
      revenue: { value: num(revenue) ?? 0, trend: null },
      pending: { value: counts.pending + counts.paymentPending, trend: null },
      activeUnits: { value: (isRow(active) ? num(active.count) : null) ?? 0, trend: null },
    },
    performance: mockPerformance,
    occupancy: {
      rate: mockOccupancy.rate,
      confirmed: share(counts.accepted),
      awaiting: share(counts.pending + counts.paymentPending),
      cancelled: share(counts.cancelled),
    },
    latestBookings: latestRows
      .map((row) => toBooking(row, locale))
      .filter((b): b is DashboardBooking => b !== null),
    followUps: {
      bookingRequests: counts.pending,
      payments: counts.paymentPending,
      units: totalOf(waitingUnits) ?? 0,
    },
    sources: {
      stats: "api",
      performance: "mock",
      occupancy: "api",
      latest: "api",
      followUps: "api",
    },
  };
}
