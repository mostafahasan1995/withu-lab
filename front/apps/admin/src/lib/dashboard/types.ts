/** View models of the admin dashboard. Real (backend) and mock data both produce these. */

/** Reservation statuses of the backend (`reservations.status`). */
export const BOOKING_STATUSES = ["accept", "pending", "payment_pending", "cancel"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export function isBookingStatus(value: unknown): value is BookingStatus {
  return typeof value === "string" && (BOOKING_STATUSES as readonly string[]).includes(value);
}

/** Change against the previous period: a percentage or an absolute count. */
export type Trend = { value: number; unit: "percent" | "count" };

export type Stat = {
  value: number;
  /** null when the backend has no previous-period figure (the chip is hidden). */
  trend: Trend | null;
};

export type StatKey = "totalBookings" | "revenue" | "pending" | "activeUnits";

/** One x-axis step of the performance chart. */
export type SeriesPoint = { label: string; current: number; previous: number };

export type Metric = "revenue" | "bookings";

export type Performance = Record<Metric, { points: SeriesPoint[]; total: number }>;

/** Shares in percent (0-100). */
export type Occupancy = { rate: number; confirmed: number; awaiting: number; cancelled: number };

export type DashboardBooking = {
  id: string;
  /** Readable booking number (backend `unique_id`, e.g. BN000123). */
  code: string;
  guest: string;
  unit: string;
  /** Arrival day, `YYYY-MM-DD`. */
  arrival: string | null;
  /** Final price in SAR. */
  amount: number | null;
  status: BookingStatus;
};

export type FollowUps = { bookingRequests: number; payments: number; units: number };

export type DashboardSection = "stats" | "performance" | "occupancy" | "latest" | "followUps";

export type DashboardData = {
  stats: Record<StatKey, Stat>;
  performance: Performance;
  occupancy: Occupancy;
  latestBookings: DashboardBooking[];
  followUps: FollowUps;
  /** Where each section came from; for logs and tests, not shown to users. */
  sources: Record<DashboardSection, "api" | "mock">;
};
