/**
 * TEMPORARY MOCK DATA for the admin dashboard, copied from the design.
 *
 * Used by src/lib/dashboard/data.ts:
 * - always for the performance chart, the occupancy rate and the stat trends: the backend has
 *   no statistics or previous-period route yet;
 * - for everything else only while the backend has no reservations (staging today), or when it
 *   cannot be reached.
 * Delete the parts that real routes replace.
 */
import type { Locale } from "@withu/i18n";
import type {
  DashboardBooking,
  FollowUps,
  Occupancy,
  Performance,
  Stat,
  StatKey,
} from "@/lib/dashboard/types";

export const mockStats: Record<StatKey, Stat> = {
  totalBookings: { value: 248, trend: { value: 12.8, unit: "percent" } },
  revenue: { value: 186420, trend: { value: 8.2, unit: "percent" } },
  pending: { value: 12, trend: { value: 3, unit: "count" } },
  activeUnits: { value: 18, trend: { value: 2, unit: "count" } },
};

const days = ["01", "05", "09", "13", "17", "21", "25", "29"];
const revenueNow = [14200, 20100, 16300, 30400, 25600, 37800, 32500, 47300];
const revenueBefore = [13100, 17200, 15100, 23600, 20400, 29700, 25300, 35200];
const bookingsNow = [19, 27, 22, 41, 34, 50, 44, 63];
const bookingsBefore = [17, 23, 20, 32, 27, 40, 34, 47];

export const mockPerformance: Performance = {
  revenue: {
    points: days.map((label, i) => ({
      label,
      current: revenueNow[i] ?? 0,
      previous: revenueBefore[i] ?? 0,
    })),
    total: mockStats.revenue.value,
  },
  bookings: {
    points: days.map((label, i) => ({
      label,
      current: bookingsNow[i] ?? 0,
      previous: bookingsBefore[i] ?? 0,
    })),
    total: mockStats.totalBookings.value,
  },
};

export const mockOccupancy: Occupancy = { rate: 100, confirmed: 68, awaiting: 24, cancelled: 8 };

export const mockFollowUps: FollowUps = { bookingRequests: 3, payments: 2, units: 1 };

const guests: Record<Locale, string[]> = {
  ar: ["عبدالله العتيبي", "سارة القحطاني", "فهد الدوسري", "نورة الشهري", "خالد المطيري"],
  en: [
    "Abdullah Alotaibi",
    "Sarah Alqahtani",
    "Fahad Aldosari",
    "Noura Alshehri",
    "Khalid Almutairi",
  ],
};
const units: Record<Locale, string[]> = {
  ar: ["شاليه أريج", "شقة الياسمين", "فيلا النخيل", "شاليه أريج", "استراحة الورود"],
  en: ["Areej Chalet", "Jasmine Apartment", "Palm Villa", "Areej Chalet", "Roses Rest House"],
};
const rows = [
  { code: "WU-1042", arrival: "2026-12-03", amount: 1450, status: "accept" },
  { code: "WU-1041", arrival: "2026-12-05", amount: 980, status: "pending" },
  { code: "WU-1040", arrival: "2026-12-06", amount: 2300, status: "accept" },
  { code: "WU-1039", arrival: "2026-12-08", amount: 1450, status: "payment_pending" },
  { code: "WU-1038", arrival: "2026-12-10", amount: 760, status: "cancel" },
] as const;

export function mockLatestBookings(locale: Locale): DashboardBooking[] {
  return rows.map((row, i) => ({
    id: `mock-booking-${row.code}`,
    code: row.code,
    guest: guests[locale][i] ?? "",
    unit: units[locale][i] ?? "",
    arrival: row.arrival,
    amount: row.amount,
    status: row.status,
  }));
}
