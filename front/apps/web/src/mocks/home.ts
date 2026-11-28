/**
 * TEMPORARY MOCK DATA for the home page, copied from the Figma designs.
 *
 * Used by src/lib/catalog/home-data.ts only when the backend has nothing to show:
 * - stays:       GET /displayActiveUnits exists but staging has no active units yet;
 * - cities:      GET /translatedConfig `cities` is empty on staging;
 * - experiences: the backend has no public experiences route yet.
 * Photos are crops of the design export in public/mock/. Delete this file once real data exists.
 */
import type { Locale } from "@withu/i18n";
import type { ExperienceSummary, SearchCity, StaySummary } from "@/lib/catalog/types";

const img = (name: string) => `/mock/${name}.webp`;

const cityNames: Record<Locale, string[]> = {
  ar: ["الرياض", "جدة", "العلا", "الطائف"],
  en: ["Riyadh", "Jeddah", "AlUla", "Taif"],
};

export function mockCities(locale: Locale): SearchCity[] {
  return cityNames[locale].map((name, i) => ({
    id: `mock-city-${i + 1}`,
    name,
    image: img("city"),
  }));
}

const stayTexts: Record<Locale, { furnished: string; duplex: string; flat: string; area: string }> =
  {
    ar: {
      furnished: "شقة سكنية مفروشة",
      duplex: "عقار دوبليكس",
      flat: "شقة مفروشة",
      area: "الرياض، العليا",
    },
    en: {
      furnished: "Furnished apartment",
      duplex: "Duplex home",
      flat: "Furnished flat",
      area: "Riyadh, Al Olaya",
    },
  };

export function mockStays(locale: Locale): StaySummary[] {
  const t = stayTexts[locale];
  const base = {
    location: t.area,
    rating: 3.8,
    reviewCount: 24,
    currency: "SAR",
    pricePerNight: 150,
    totalPrice: 150,
  };
  return [
    {
      ...base,
      id: "mock-stay-1",
      title: t.furnished,
      image: img("stay-2"),
      furnishing: "furnished",
    },
    {
      ...base,
      id: "mock-stay-2",
      title: t.duplex,
      image: img("stay-3"),
      furnishing: "unfurnished",
    },
    {
      ...base,
      id: "mock-stay-3",
      title: t.furnished,
      image: img("stay-2"),
      furnishing: "furnished",
    },
    { ...base, id: "mock-stay-4", title: t.flat, image: img("stay-1"), furnishing: "furnished" },
  ];
}

const experienceTitle: Record<Locale, string> = {
  ar: "تجربة سفاري في الصحراء",
  en: "Desert safari experience",
};

/** `now` is passed in so the countdowns start from the same moment on every card. */
export function mockExperiences(locale: Locale, now: number): ExperienceSummary[] {
  // 1 day 11 h 17 min 37 s ahead, as in the designs.
  const startsAt = new Date(now + ((35 * 60 + 17) * 60 + 37) * 1000).toISOString();
  return Array.from({ length: 8 }, (_, i) => ({
    id: `mock-experience-${i + 1}`,
    title: experienceTitle[locale],
    image: img(`experience-${(i % 4) + 1}`),
    durationHours: 2,
    rating: 4.5,
    reviewCount: 1200,
    currency: "SAR",
    pricePerPerson: 150,
    startsAt,
  }));
}
