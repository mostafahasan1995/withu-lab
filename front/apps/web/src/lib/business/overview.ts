import type { Locale } from "@withu/i18n";
import { mockActiveUnits, mockBusinessBookings } from "@/mocks/business";
import type { BookingRow, OverviewData } from "./types";

/** Bookings shown in "Recent bookings" on the overview. */
export const RECENT_COUNT = 5;

/** Confirmed bookings that start today or later (`today` is `YYYY-MM-DD` in app time). */
export const isUpcoming = (row: BookingRow, today: string) =>
  row.status === "accept" && row.checkIn !== null && row.checkIn.slice(0, 10) >= today;

/** Sum of the final prices of the confirmed bookings, rounded to halalas. */
export function confirmedRevenue(rows: BookingRow[]): number {
  const sum = rows.reduce((acc, row) => acc + (row.status === "accept" ? (row.amount ?? 0) : 0), 0);
  return Math.round(sum * 100) / 100;
}

/** The overview of the mock owner (src/mocks/business.ts), computed like the real one. */
export function mockOverview(locale: Locale, today: string): OverviewData {
  const rows = mockBusinessBookings(locale);
  return {
    state: "ok",
    stats: {
      totalBookings: rows.length,
      upcoming: rows.filter((row) => isUpcoming(row, today)).length,
      revenue: confirmedRevenue(rows),
      activeUnits: mockActiveUnits,
    },
    recent: rows.slice(0, RECENT_COUNT),
    sources: {
      totalBookings: "mock",
      upcoming: "mock",
      revenue: "mock",
      activeUnits: "mock",
      recent: "mock",
    },
  };
}
