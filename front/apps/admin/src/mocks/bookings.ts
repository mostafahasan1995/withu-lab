/**
 * TEMPORARY MOCK DATA for the admin bookings page.
 *
 * Used by src/lib/bookings/data.ts only while the backend has no reservation at all (staging
 * today). Filters, search and pages work on it the way the backend does, so the page can be
 * reviewed. Delete this file once staging has real bookings.
 */
import type { Locale } from "@withu/i18n";
import type { BookingDetails, BookingStatus } from "@/lib/bookings/types";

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
    "محمد الحربي",
  ],
  en: [
    "Abdullah Alotaibi",
    "Sarah Alqahtani",
    "Fahad Aldosari",
    "Noura Alshehri",
    "Khalid Almutairi",
    "Reem Alzahrani",
    "Mohammed Alharbi",
  ],
};
const phones = [
  "+966501234567",
  "+966552345678",
  "+966533456789",
  "+966544567890",
  "+966565678901",
  "+966576789012",
  "+966587890123",
];
const units: Record<Locale, { unit: string; property: string; city: string }[]> = {
  ar: [
    { unit: "شاليه أريج", property: "منتجع أريج", city: "الرياض" },
    { unit: "شقة الياسمين", property: "أبراج الياسمين", city: "جدة" },
    { unit: "فيلا النخيل", property: "واحة النخيل", city: "الخبر" },
    { unit: "استراحة الورود", property: "استراحات الورود", city: "الرياض" },
  ],
  en: [
    { unit: "Areej Chalet", property: "Areej Resort", city: "Riyadh" },
    { unit: "Jasmine Apartment", property: "Jasmine Towers", city: "Jeddah" },
    { unit: "Palm Villa", property: "Palm Oasis", city: "Khobar" },
    { unit: "Roses Rest House", property: "Roses Rest Houses", city: "Riyadh" },
  ],
};

const seeds: Seed[] = [
  {
    code: "WU-1042",
    status: "accept",
    checkIn: "2026-12-03",
    nights: 2,
    amount: 1450,
    guest: 0,
    unit: 0,
    source: "with_u",
  },
  {
    code: "WU-1041",
    status: "pending",
    checkIn: "2026-12-05",
    nights: 1,
    amount: 980,
    guest: 1,
    unit: 1,
    source: "with_u",
  },
  {
    code: "WU-1040",
    status: "accept",
    checkIn: "2026-12-06",
    nights: 3,
    amount: 2300,
    guest: 2,
    unit: 2,
    source: "reception",
  },
  {
    code: "WU-1039",
    status: "payment_pending",
    checkIn: "2026-12-08",
    nights: 2,
    amount: 1450,
    guest: 3,
    unit: 0,
    source: "with_u",
  },
  {
    code: "WU-1038",
    status: "cancel",
    checkIn: "2026-12-10",
    nights: 1,
    amount: 760,
    guest: 4,
    unit: 3,
    source: "with_u",
  },
  {
    code: "WU-1037",
    status: "accept",
    checkIn: "2026-12-11",
    nights: 4,
    amount: 3120,
    guest: 5,
    unit: 2,
    source: "with_u",
  },
  {
    code: "WU-1036",
    status: "pending",
    checkIn: "2026-12-12",
    nights: 2,
    amount: 1960,
    guest: 6,
    unit: 1,
    source: "reception",
  },
  {
    code: "WU-1035",
    status: "accept",
    checkIn: "2026-12-14",
    nights: 1,
    amount: 725,
    guest: 0,
    unit: 3,
    source: "with_u",
  },
  {
    code: "WU-1034",
    status: "payment_pending",
    checkIn: "2026-12-15",
    nights: 5,
    amount: 4100,
    guest: 1,
    unit: 2,
    source: "with_u",
  },
  {
    code: "WU-1033",
    status: "accept",
    checkIn: "2026-12-17",
    nights: 2,
    amount: 1450,
    guest: 2,
    unit: 0,
    source: "with_u",
  },
  {
    code: "WU-1032",
    status: "cancel",
    checkIn: "2026-12-18",
    nights: 3,
    amount: 2940,
    guest: 3,
    unit: 1,
    source: "with_u",
  },
  {
    code: "WU-1031",
    status: "accept",
    checkIn: "2026-12-20",
    nights: 2,
    amount: 1520,
    guest: 4,
    unit: 3,
    source: "reception",
  },
  {
    code: "WU-1030",
    status: "pending",
    checkIn: "2026-12-22",
    nights: 1,
    amount: 980,
    guest: 5,
    unit: 1,
    source: "with_u",
  },
  {
    code: "WU-1029",
    status: "accept",
    checkIn: "2026-12-24",
    nights: 3,
    amount: 2175,
    guest: 6,
    unit: 0,
    source: "with_u",
  },
];

const addDays = (day: string, n: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
};

/** Mock bookings, newest first (as the backend orders them). */
export function mockBookings(locale: Locale): BookingDetails[] {
  return seeds.map((seed, i) => {
    const place = units[locale][seed.unit] ?? { unit: "", property: "", city: "" };
    const tax = Math.round((seed.amount / 1.15) * 0.15);
    const received = seed.status === "accept" ? seed.amount : 0;
    return {
      id: `mock-booking-${seed.code}`,
      code: seed.code,
      guest: guests[locale][seed.guest] ?? "",
      phone: phones[seed.guest] ?? null,
      unit: place.unit,
      property: place.property,
      checkIn: `${seed.checkIn} 16:00:00`,
      checkOut: `${addDays(seed.checkIn, seed.nights)} 12:00:00`,
      duration: { unit: "nights", count: seed.nights },
      amount: seed.amount,
      status: seed.status,
      source: seed.source,
      guestEmail: null,
      guestType: "individual",
      escorts: (i % 3) + 1,
      escortsChild: i % 2,
      city: place.city,
      address: null,
      lessor: locale === "ar" ? "مؤسسة أريج للضيافة" : "Areej Hospitality",
      lessorPhone: "+966500000001",
      units: [place.unit],
      price: {
        total: seed.amount - tax,
        discount: 0,
        tax,
        insurance: 0,
        final: seed.amount,
        received,
        remaining: seed.amount - received,
      },
      createdAt: `${addDays(seed.checkIn, -10)}T09:30:00.000000Z`,
    };
  });
}
