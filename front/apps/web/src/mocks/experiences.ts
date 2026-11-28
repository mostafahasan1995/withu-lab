/**
 * TEMPORARY MOCK DATA for the experiences page (grid and map), from the Figma designs.
 *
 * Used by src/lib/catalog/experiences-data.ts because the backend has no public experiences route
 * yet. Photos are the crops of the design exports already in public/mock/.
 * Delete this file once the real route exists.
 */
import type { Locale } from "@withu/i18n";
import type { ExperienceListing } from "@/lib/catalog/types";
import type { MockExperienceFacts } from "@/lib/experiences/filters";

type Text = { ar: string; en: string };
const tx = (ar: string, en: string): Text => ({ ar, en });
const img = (name: string) => `/mock/${name}.webp`;

/** Same city name as the search bar's mock list (src/mocks/home.ts), so a city search matches. */
const city = tx("الرياض", "Riyadh");

const everyDay = [0, 1, 2, 3, 4, 5, 6];
const weekend = [4, 5, 6];

type MockExperience = {
  title: Text;
  image: string;
  hours: number;
  price: number;
  rating: number;
  reviews: number;
  lat: number;
  lng: number;
  maxGuests: number;
  weekdays: number[];
};

/** Spread around Riyadh, like the stays mock, so the map opens at city level as in the design. */
const experiences: MockExperience[] = [
  {
    title: tx("تجربة سفاري في الصحراء", "Desert safari experience"),
    image: img("experience-1"),
    hours: 2,
    price: 150,
    rating: 4.5,
    reviews: 1200,
    lat: 24.8105,
    lng: 46.5402,
    maxGuests: 6,
    weekdays: everyDay,
  },
  {
    title: tx("غروب الشمس في حافة العالم", "Sunset at the Edge of the World"),
    image: img("experience-2"),
    hours: 4,
    price: 220,
    rating: 4.8,
    reviews: 860,
    lat: 24.8812,
    lng: 46.5068,
    maxGuests: 8,
    weekdays: weekend,
  },
  {
    title: tx("نزهة وادي حنيفة", "Wadi Hanifah walk"),
    image: img("experience-3"),
    hours: 3,
    price: 120,
    rating: 4.7,
    reviews: 540,
    lat: 24.6331,
    lng: 46.6046,
    maxGuests: 10,
    weekdays: everyDay,
  },
  {
    title: tx("رحلة الطريق إلى طويق", "Road trip to the Tuwaiq cliffs"),
    image: img("experience-4"),
    hours: 12,
    price: 480,
    rating: 4.6,
    reviews: 310,
    lat: 24.6984,
    lng: 46.4932,
    maxGuests: 6,
    weekdays: weekend,
  },
  {
    title: tx("ليلة تحت النجوم", "A night under the stars"),
    image: img("experience-1"),
    hours: 6,
    price: 190,
    rating: 4.4,
    reviews: 720,
    lat: 24.8701,
    lng: 46.7513,
    maxGuests: 10,
    weekdays: everyDay,
  },
  {
    title: tx("جولة الدرعية التاريخية", "Historic Diriyah tour"),
    image: img("experience-2"),
    hours: 2,
    price: 120,
    rating: 4.3,
    reviews: 980,
    lat: 24.7337,
    lng: 46.5753,
    maxGuests: 12,
    weekdays: everyDay,
  },
  {
    title: tx("بيت الواحة الهادئ", "Quiet oasis house"),
    image: img("category-resort"),
    hours: 12,
    price: 260,
    rating: 3.8,
    reviews: 150,
    lat: 24.6612,
    lng: 46.7411,
    maxGuests: 4,
    weekdays: everyDay,
  },
  {
    title: tx("أمسية كوخ الغابة", "Forest cabin evening"),
    image: img("hero"),
    hours: 4,
    price: 180,
    rating: 4.1,
    reviews: 95,
    lat: 24.7703,
    lng: 46.8158,
    maxGuests: 6,
    weekdays: weekend,
  },
];

export type MockExperienceListing = ExperienceListing & { facts: MockExperienceFacts };

/**
 * `now` is passed in so every countdown starts from the same moment. The first one starts in
 * 1 day 11 h 17 min 37 s, as in the designs; the rest follow a few hours apart.
 */
export function mockExperienceListings(locale: Locale, now: number): MockExperienceListing[] {
  const first = ((35 * 60 + 17) * 60 + 37) * 1000;
  return experiences.map((e, i) => ({
    id: `mock-experience-${i + 1}`,
    title: e.title[locale],
    image: e.image,
    durationHours: e.hours,
    rating: e.rating,
    reviewCount: e.reviews,
    currency: "SAR",
    pricePerPerson: e.price,
    startsAt: new Date(now + first + i * 5 * 3_600_000).toISOString(),
    city: city[locale],
    latitude: e.lat,
    longitude: e.lng,
    facts: { city: city[locale], maxGuests: e.maxGuests, weekdays: e.weekdays },
  }));
}
