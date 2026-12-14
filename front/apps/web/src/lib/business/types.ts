/** View models of the business (property owner) area. Real (backend) and mock data both produce these. */

/** Reservation statuses of the backend (`reservations.status`, reservation-queries.service.ts). */
export const BOOKING_STATUSES = ["accept", "pending", "payment_pending", "cancel"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export function isBookingStatus(value: unknown): value is BookingStatus {
  return typeof value === "string" && (BOOKING_STATUSES as readonly string[]).includes(value);
}

/** Where a block of data came from. "mock" blocks show the "sample data" badge. */
export type Source = "api" | "mock";

/** Order of the bookings list (by creation): newest first (the default) or oldest first. */
export const BOOKING_SORTS = ["latest", "oldest"] as const;
export type BookingSort = (typeof BOOKING_SORTS)[number];

/** Filters of the bookings list, read from the URL (`?q=&sort=&status=&from=&to=&page=`). */
export type BookingFilters = {
  /** Part of the booking number or of the guest's name. */
  search?: string | null;
  sort?: BookingSort;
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
  /** When the booking was made (ISO timestamp). */
  createdAt: string | null;
  /** Amount received so far in SAR (what a cancel can pay back). */
  received?: number | null;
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

/** One line of the rent table: a group of nights (or the hours) of one unit, or a service. */
export type RentLine = {
  /** `deal`, `thursday`…`wednesday`, `other_days`, `hours` or `service`. */
  kind: string;
  /** Unit title, or the service name. */
  title: string | null;
  count: number;
  price: number | null;
  total: number | null;
};

/** A payment of the booking: the desk method (`Cash`, `Bank`, …) or the online provider. */
export type PaymentLine = { name: string; amount: number | null };

/** A person on the booking page (the lessor or the guest). */
export type Party = {
  name: string | null;
  phone: string | null;
  address: string | null;
  identity: string | null;
  nationality: string | null;
  commercialRegister: string | null;
  taxNumber: string | null;
};

/** Everything the expanded card and the booking page show (GET /business/reservation/:id). */
export type BookingFull = BookingDetails & {
  rentType: "day" | "hour" | null;
  guestInfo: Party;
  lessor: Party;
  unitNumber: string | null;
  address: string | null;
  location: {
    street: string | null;
    building: string | null;
    zipCode: string | null;
    lat: number | null;
    lng: number | null;
  };
  features: string[];
  rentLines: RentLine[];
  payments: PaymentLine[];
  /** Percent of the VAT, when the booking has VAT. */
  taxRate: number | null;
  /** Clean HTML (./rich-html.ts), shown formatted. */
  terms: { conditions: string | null; cancellationPolicy: string | null };
  /** Clean HTML of the booking's contract (./rich-html.ts). */
  contract: string | null;
  /** Notes of the owner (the edit dialog changes the first one). */
  notes: string[];
};

export type BookingFullResult =
  { state: "ok"; booking: BookingFull } | { state: "not_found" } | { state: "error" };
