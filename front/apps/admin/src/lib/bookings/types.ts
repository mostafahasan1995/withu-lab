/** View models of the admin bookings pages (the list of cards and the printable booking page). */
import type { BookingStatus } from "@/lib/dashboard/types";

export type { BookingStatus };

/** Order of the list (by creation): newest first (the default) or oldest first. */
export const BOOKING_SORTS = ["latest", "oldest"] as const;
export type BookingSort = (typeof BOOKING_SORTS)[number];

/** Filters of the list, read from the URL (`?q=&sort=&page=`). */
export type BookingFilters = {
  /** Part of the booking number or of the guest's name (backend `search`). */
  q: string;
  sort: BookingSort;
  /** 1-based page. */
  page: number;
};

/** How long the stay is: days for daily rent, hours for hourly rent. */
export type Duration = { unit: "days" | "hours"; count: number };

export type BookingSource = "with_u" | "reception";

/** One booking card of the list. */
export type BookingRow = {
  id: string;
  /** Readable booking number (backend `unique_id`, e.g. BN000123). */
  code: string;
  guest: string;
  phone: string | null;
  /** Title of the (first) booked unit. */
  unit: string;
  /** Category of the booked unit (apartment, chalet…), else the unit title. */
  kind: string;
  property: string | null;
  /** Check-in / check-out, `YYYY-MM-DD HH:MM:SS` in app time (Asia/Riyadh). */
  checkIn: string | null;
  checkOut: string | null;
  duration: Duration | null;
  /** Final price in SAR; null when the booking has none (0 or missing: shown as "not shown"). */
  amount: number | null;
  status: BookingStatus;
  source: BookingSource | null;
  /** When the booking was made (ISO timestamp). */
  createdAt: string | null;
};

export type BookingsList = {
  rows: BookingRow[];
  total: number;
  page: number;
  lastPage: number;
  perPage: number;
};

export type BookingsResult = ({ state: "ok" } & BookingsList) | { state: "error" };

/** One line of the rent table: a group of days (or the hours) of one unit, or a service. */
export type RentLine = {
  /** `deal`, `saturday`…`friday`, `other_days`, `hours` or `service`. */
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

/** Everything the expanded card and the booking page show (`GET /admin/reservation/:id`). */
export type BookingFull = BookingRow & {
  rentType: "day" | "hour" | null;
  guestInfo: Party;
  lessor: Party;
  unitNumber: string | null;
  /** City, street and neighbourhood of the property. */
  address: string | null;
  location: {
    building: string | null;
    zipCode: string | null;
    lat: number | null;
    lng: number | null;
  };
  features: string[];
  rentLines: RentLine[];
  payments: PaymentLine[];
  price: {
    total: number | null;
    discount: number | null;
    tax: number | null;
    insurance: number | null;
    final: number | null;
    received: number | null;
    remaining: number | null;
  };
  /** Percent of the VAT, when the booking has VAT. */
  taxRate: number | null;
  /** Clean HTML of the lessor's terms (./rich-html.ts). */
  terms: { conditions: string | null; cancellationPolicy: string | null };
};

export type BookingFullResult =
  { state: "ok"; booking: BookingFull } | { state: "not_found" } | { state: "error" };

/** Names of the lookups in the request language, by id (`GET /translatedConfig`). */
export type Lookups = {
  categories: ReadonlyMap<string, string>;
  features: ReadonlyMap<string, string>;
};
