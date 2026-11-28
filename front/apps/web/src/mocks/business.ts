/**
 * TEMPORARY MOCK DATA for the business (property owner) area.
 *
 * Used by src/lib/business/data.ts only while the signed-in owner has no reservation at all
 * (new accounts, staging). The pages then show a "sample data" badge. Filters and pages work on
 * it the way the backend does, so the screens can be reviewed. Delete this file once owners
 * have real bookings everywhere it is used.
 */
import type { Locale } from "@withu/i18n";
import type { BookingDetails, BookingStatus } from "@/lib/business/types";

type Seed = {
  code: string;
  status: BookingStatus;
  checkIn: string;
  nights: number;
  amount: number;
  guest: number;
  unit: number;
  source: "with_u" | "reception";
};

const guests: Record<Locale, string[]> = {
  ar: [
    "عبدالله العتيبي",
    "سارة القحطاني",
    "فهد الدوسري",
    "نورة الشهري",
    "خالد المطيري",
    "ريم الزهراني",
  ],
  en: [
    "Abdullah Alotaibi",
    "Sarah Alqahtani",
    "Fahad Aldosari",
    "Noura Alshehri",
    "Khalid Almutairi",
    "Reem Alzahrani",
  ],
};
const phones = [
  "+966501234567",
  "+966552345678",
  "+966533456789",
  "+966544567890",
  "+966565678901",
  "+966576789012",
];
const units: Record<Locale, { unit: string; property: string; city: string }[]> = {
  ar: [
    { unit: "شاليه أريج ١", property: "منتجع أريج", city: "الرياض" },
    { unit: "شاليه أريج ٢", property: "منتجع أريج", city: "الرياض" },
    { unit: "فيلا النخيل", property: "واحة النخيل", city: "الخبر" },
  ],
  en: [
    { unit: "Areej Chalet 1", property: "Areej Resort", city: "Riyadh" },
    { unit: "Areej Chalet 2", property: "Areej Resort", city: "Riyadh" },
    { unit: "Palm Villa", property: "Palm Oasis", city: "Khobar" },
  ],
};

/** Units of the mock owner that are listed and open for booking. */
export const mockActiveUnits = 3;

const seeds: Seed[] = [
  {
    code: "WU-2012",
    status: "pending",
    checkIn: "2026-12-18",
    nights: 2,
    amount: 1380,
    guest: 0,
    unit: 0,
    source: "with_u",
  },
  {
    code: "WU-2011",
    status: "accept",
    checkIn: "2026-12-12",
    nights: 3,
    amount: 2650,
    guest: 1,
    unit: 2,
    source: "with_u",
  },
  {
    code: "WU-2010",
    status: "payment_pending",
    checkIn: "2026-12-10",
    nights: 1,
    amount: 690,
    guest: 2,
    unit: 1,
    source: "with_u",
  },
  {
    code: "WU-2009",
    status: "accept",
    checkIn: "2026-12-06",
    nights: 2,
    amount: 1380,
    guest: 3,
    unit: 0,
    source: "reception",
  },
  {
    code: "WU-2008",
    status: "accept",
    checkIn: "2026-12-03",
    nights: 4,
    amount: 3520,
    guest: 4,
    unit: 2,
    source: "with_u",
  },
  {
    code: "WU-2007",
    status: "cancel",
    checkIn: "2026-12-01",
    nights: 1,
    amount: 690,
    guest: 5,
    unit: 1,
    source: "with_u",
  },
  {
    code: "WU-2006",
    status: "accept",
    checkIn: "2026-11-29",
    nights: 2,
    amount: 1380,
    guest: 0,
    unit: 1,
    source: "with_u",
  },
  {
    code: "WU-2005",
    status: "accept",
    checkIn: "2026-11-24",
    nights: 3,
    amount: 2070,
    guest: 1,
    unit: 0,
    source: "reception",
  },
  {
    code: "WU-2004",
    status: "accept",
    checkIn: "2026-11-20",
    nights: 2,
    amount: 1760,
    guest: 2,
    unit: 2,
    source: "with_u",
  },
  {
    code: "WU-2003",
    status: "cancel",
    checkIn: "2026-11-15",
    nights: 1,
    amount: 690,
    guest: 3,
    unit: 0,
    source: "with_u",
  },
  {
    code: "WU-2002",
    status: "accept",
    checkIn: "2026-11-11",
    nights: 2,
    amount: 1380,
    guest: 4,
    unit: 1,
    source: "with_u",
  },
  {
    code: "WU-2001",
    status: "accept",
    checkIn: "2026-11-06",
    nights: 1,
    amount: 880,
    guest: 5,
    unit: 2,
    source: "with_u",
  },
];

const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** The mock bookings, newest first, in the shape the real ones are mapped to. */
export function mockBusinessBookings(locale: Locale): BookingDetails[] {
  return seeds.map((s) => {
    const place = units[locale][s.unit]!;
    const tax = Math.round((s.amount * 0.15) / 1.15);
    const created = addDays(s.checkIn, -6);
    return {
      id: `mock-booking-${s.code}`,
      code: s.code,
      guest: guests[locale][s.guest]!,
      phone: phones[s.guest]!,
      unit: place.unit,
      property: place.property,
      checkIn: `${s.checkIn} 16:00:00`,
      checkOut: `${addDays(s.checkIn, s.nights)} 12:00:00`,
      duration: { unit: "nights", count: s.nights },
      amount: s.amount,
      status: s.status,
      source: s.source,
      guestEmail: null,
      escorts: 1 + (s.guest % 3),
      escortsChild: s.guest % 2,
      city: place.city,
      units: [place.unit],
      price: {
        total: s.amount - tax,
        discount: 0,
        tax,
        insurance: 0,
        final: s.amount,
        received: s.status === "accept" ? s.amount : 0,
        remaining: s.status === "accept" ? 0 : s.amount,
      },
      createdAt: `${created}T09:30:00.000000Z`,
    };
  });
}
