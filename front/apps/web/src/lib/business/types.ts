/** View models of the business (property owner) area. Real (backend) and mock data both produce these. */

/** Reservation statuses of the backend (`reservations.status`, reservation-queries.service.ts). */
export const BOOKING_STATUSES = ["accept", "pending", "payment_pending", "cancel"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export function isBookingStatus(value: unknown): value is BookingStatus {
  return typeof value === "string" && (BOOKING_STATUSES as readonly string[]).includes(value);
}

/** Where a block of data came from. "mock" blocks show the "sample data" badge. */
export type Source = "api" | "mock";

/** Filters of the bookings list, read from the URL (`?status=&from=&to=&page=`). */
export type BookingFilters = {
  status: BookingStatus | null;
  /** Check-in on or after this day, `YYYY-MM-DD`. */
  from: string | null;
  /** Check-out on or before this day, `YYYY-MM-DD`. */
  to: string | null;
  /** 1-based page. */
  page: number;
};

/** How long the stay is: nights for daily rent, hours for hourly rent. */
export type Duration = { unit: "nights" | "hours"; count: number };

export type BookingSource = "with_u" | "reception";

/** One booking in the lists (overview and bookings table). */
export type BookingRow = {
  id: string;
  /** Readable booking number (backend `unique_id`, e.g. BN000123). */
  code: string;
  guest: string;
  phone: string | null;
  unit: string;
  property: string | null;
  /** Check-in / check-out, `YYYY-MM-DD HH:MM:SS` in app time (Asia/Riyadh). */
  checkIn: string | null;
  checkOut: string | null;
  duration: Duration | null;
  /** Final price in SAR. */
  amount: number | null;
  status: BookingStatus;
  source: BookingSource | null;
};

/** Everything the details drawer shows. */
export type BookingDetails = BookingRow & {
  guestEmail: string | null;
  /** Adults / children travelling with the guest. */
  escorts: number;
  escortsChild: number;
  city: string | null;
  units: string[];
  price: {
    total: number | null;
    discount: number | null;
    tax: number | null;
    insurance: number | null;
    final: number | null;
    received: number | null;
    remaining: number | null;
  };
  /** ISO timestamp. */
  createdAt: string | null;
};

export type BookingsList = {
  rows: BookingRow[];
  total: number;
  page: number;
  lastPage: number;
  perPage: number;
};

export type BookingsResult = ({ state: "ok"; source: Source } & BookingsList) | { state: "error" };

export type BookingResult =
  | { state: "ok"; source: Source; booking: BookingDetails }
  | { state: "not_found" }
  | { state: "error" };

export type StatKey = "totalBookings" | "upcoming" | "revenue" | "activeUnits";

export type OverviewData =
  | {
      state: "ok";
      stats: Record<StatKey, number>;
      /** Latest bookings, newest first. */
      recent: BookingRow[];
      /** Where each number came from (see src/lib/business/data.ts). */
      sources: Record<StatKey | "recent", Source>;
    }
  | { state: "error" };
