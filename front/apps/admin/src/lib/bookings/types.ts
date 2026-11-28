/** View models of the admin bookings page. Real (backend) and mock data both produce these. */
import type { BookingStatus } from "@/lib/dashboard/types";

export type { BookingStatus };

/** Filters of the list, read from the URL (`?q=&status=&from=&to=&page=`). */
export type BookingFilters = {
  /** Free text; a reservation id (uuid) is sent to the backend `id` filter. */
  q: string;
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

/** One row of the bookings table. */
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
  guestType: "individual" | "company" | null;
  /** Adults / children travelling with the guest. */
  escorts: number;
  escortsChild: number;
  city: string | null;
  address: string | null;
  lessor: string | null;
  lessorPhone: string | null;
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
  /**
   * The backend has no text search: a text query is matched here against the latest
   * `SEARCH_WINDOW` bookings that pass the other filters. True when that window was full.
   */
  searchLimited: boolean;
};

export type BookingsResult =
  ({ state: "ok"; source: "api" | "mock" } & BookingsList) | { state: "error" };

export type BookingResult =
  | { state: "ok"; source: "api" | "mock"; booking: BookingDetails }
  | { state: "not_found" }
  | { state: "error" };
