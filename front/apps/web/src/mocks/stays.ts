/**
 * TEMPORARY MOCK DATA for the stays page (grid, map and filters), from the Figma designs.
 *
 * Used by src/lib/catalog/stays-data.ts only while the backend has no active units
 * (GET /displayActiveUnits?get_count=1 returns 0 on staging). In that case the filter choices are
 * mocked too, so the mock stays can be filtered by them. Coordinates are spread over Riyadh.
 * Photos are crops of the design exports in public/mock/. Delete this file once real data exists.
 */
import type { Locale } from "@withu/i18n";
import type { FilterOption, StayFilterOptions, StayListing } from "@/lib/catalog/types";
import type { MockStayFacts } from "@/lib/stays/api-query";
import { roomKinds, type RoomKind } from "@/lib/stays/filters";

type Text = { ar: string; en: string };
const tx = (ar: string, en: string): Text => ({ ar, en });

/** Property types of the panel ("نوع المسكن"), in the design's order. */
const types: Array<{ id: string; label: Text }> = [
  { id: "mock-type-apartment", label: tx("شقة", "Apartment") },
  { id: "mock-type-studio", label: tx("استديو", "Studio") },
  { id: "mock-type-villa", label: tx("فيلا", "Villa") },
  { id: "mock-type-duplex", label: tx("دوبلكس", "Duplex") },
  { id: "mock-type-townhouse", label: tx("تاون هاوس", "Townhouse") },
  { id: "mock-type-cabin", label: tx("كنة", "Cabin") },
  { id: "mock-type-roof", label: tx("سطح", "Rooftop") },
  { id: "mock-type-chalet", label: tx("شاليه", "Chalet") },
  { id: "mock-type-resort", label: tx("منتجع", "Resort") },
];

const amenities: Array<{ id: string; label: Text }> = [
  { id: "mock-am-kitchen", label: tx("مطبخ حديث", "Modern kitchen") },
  { id: "mock-am-living", label: tx("غرفة معيشة واسعة", "Spacious living room") },
  { id: "mock-am-ac", label: tx("تكييف هواء", "Air conditioning") },
  { id: "mock-am-washer", label: tx("غسالة ملابس", "Washing machine") },
  { id: "mock-am-wifi", label: tx("جاهزية الإنترنت عالي السرعة", "High-speed internet") },
];

const features: Array<{ id: string; label: Text }> = [
  { id: "mock-ft-terrace", label: tx("تراس بانورامي", "Panoramic terrace") },
  { id: "mock-ft-jacuzzi", label: tx("جاكوزي", "Jacuzzi") },
  { id: "mock-ft-pool", label: tx("مسبح خاص", "Private pool") },
  { id: "mock-ft-garden", label: tx("حديقة خاصة", "Private garden") },
  { id: "mock-ft-smart", label: tx("نظام منزل ذكي", "Smart home") },
  { id: "mock-ft-roof", label: tx("الوصول إلى السطح", "Roof access") },
  { id: "mock-ft-sea", label: tx("واجهة بحرية", "Sea front") },
  { id: "mock-ft-cinema", label: tx("سينما منزلية", "Home cinema") },
  { id: "mock-ft-lift", label: tx("مصعد خاص", "Private lift") },
  { id: "mock-ft-finish", label: tx("تشطيبات فاخرة", "Luxury finishes") },
];

const safety: Array<{ id: string; label: Text }> = [
  { id: "mock-sf-cctv", label: tx("كميرات مراقبة", "Security cameras") },
  { id: "mock-sf-quake", label: tx("مبنى مقاوم للزلازل", "Earthquake-resistant building") },
  { id: "mock-sf-extinguisher", label: tx("طفايات حريق", "Fire extinguishers") },
  { id: "mock-sf-alarm", label: tx("إنذار حريق", "Smoke alarm") },
  { id: "mock-sf-firstaid", label: tx("حقيبة إسعافات أولية", "First aid kit") },
];

const pick = (list: Array<{ id: string; label: Text }>, locale: Locale): FilterOption[] =>
  list.map(({ id, label }) => ({ id, label: label[locale] }));

export function mockStayFilterOptions(locale: Locale): StayFilterOptions {
  return {
    types: pick(types, locale),
    amenities: pick(amenities, locale),
    features: pick(features, locale),
    safety: pick(safety, locale),
    // The mock filters every counter itself, so no backend main_info ids are needed.
    mainInfo: {},
  };
}

type MockStay = {
  title: Text;
  district: Text;
  type: string;
  image: string;
  price: number;
  rating: number;
  lat: number;
  lng: number;
  furnished: boolean;
  rooms: Partial<Record<RoomKind, number>>;
  facilities: string[];
  reservation: "auto" | "request";
  priceType: "day" | "hour";
  maxGuests: number;
};

const city = tx("الرياض", "Riyadh");
const img = (name: string) => `/mock/${name}.webp`;

const stays: MockStay[] = [
  {
    title: tx("جناح السحاب الجبلي", "Cloud Mountain Suite"),
    district: tx("حي السفارات", "Diplomatic Quarter"),
    type: "mock-type-resort",
    image: img("experience-1"),
    price: 150,
    rating: 3.8,
    lat: 24.6829,
    lng: 46.6215,
    furnished: true,
    rooms: { bedrooms: 2, bathrooms: 2, livingRooms: 1, kitchens: 1, balconies: 1, parking: 1 },
    facilities: ["mock-am-ac", "mock-am-wifi", "mock-ft-terrace", "mock-sf-cctv"],
    reservation: "auto",
    priceType: "day",
    maxGuests: 4,
  },
  {
    title: tx("شاليه بلو بالمسبح", "Blue Pool Chalet"),
    district: tx("حي العليا", "Al Olaya"),
    type: "mock-type-chalet",
    image: img("category-chalet"),
    price: 420,
    rating: 4.6,
    lat: 24.6948,
    lng: 46.6853,
    furnished: true,
    rooms: { bedrooms: 3, bathrooms: 2, livingRooms: 2, kitchens: 1, parking: 2, floors: 1 },
    facilities: ["mock-ft-pool", "mock-ft-garden", "mock-am-ac", "mock-sf-extinguisher"],
    reservation: "request",
    priceType: "day",
    maxGuests: 8,
  },
  {
    title: tx("بيت الواحة الهادئ", "Quiet Oasis House"),
    district: tx("حي الملقا", "Al Malqa"),
    type: "mock-type-villa",
    image: img("experience-2"),
    price: 680,
    rating: 4.2,
    lat: 24.8105,
    lng: 46.6142,
    furnished: true,
    rooms: { bedrooms: 4, bathrooms: 3, livingRooms: 2, kitchens: 1, guestRooms: 1, floors: 2 },
    facilities: ["mock-ft-garden", "mock-ft-smart", "mock-am-kitchen", "mock-sf-alarm"],
    reservation: "auto",
    priceType: "day",
    maxGuests: 10,
  },
  {
    title: tx("منتجع شاطئ هافن", "Haven Beach Resort"),
    district: tx("حي حطين", "Hittin"),
    type: "mock-type-resort",
    image: img("category-resort"),
    price: 950,
    rating: 4.8,
    lat: 24.7638,
    lng: 46.5986,
    furnished: true,
    rooms: { bedrooms: 5, bathrooms: 4, livingRooms: 2, kitchens: 1, parking: 3, floors: 2 },
    facilities: ["mock-ft-pool", "mock-ft-jacuzzi", "mock-ft-cinema", "mock-sf-cctv"],
    reservation: "request",
    priceType: "day",
    maxGuests: 12,
  },
  {
    title: tx("استوديو النخيل", "Palm Studio"),
    district: tx("حي الياسمين", "Al Yasmin"),
    type: "mock-type-studio",
    image: img("stay-1"),
    price: 120,
    rating: 3.9,
    lat: 24.8241,
    lng: 46.6427,
    furnished: true,
    rooms: { bedrooms: 1, bathrooms: 1, kitchens: 1 },
    facilities: ["mock-am-wifi", "mock-am-ac"],
    reservation: "auto",
    priceType: "hour",
    maxGuests: 2,
  },
  {
    title: tx("شقة شرق البسيطة", "East Al Basita Flat"),
    district: tx("حي الروضة", "Ar Rawdah"),
    type: "mock-type-apartment",
    image: img("stay-2"),
    price: 150,
    rating: 3.8,
    lat: 24.7352,
    lng: 46.7731,
    furnished: false,
    rooms: { bedrooms: 2, bathrooms: 1, livingRooms: 1, kitchens: 1, balconies: 1 },
    facilities: ["mock-am-kitchen", "mock-sf-extinguisher"],
    reservation: "request",
    priceType: "day",
    maxGuests: 4,
  },
  {
    title: tx("شقة سكنية مفروشة", "Furnished apartment"),
    district: tx("حي العليا", "Al Olaya"),
    type: "mock-type-apartment",
    image: img("stay-2"),
    price: 150,
    rating: 3.8,
    lat: 24.7051,
    lng: 46.6741,
    furnished: true,
    rooms: { bedrooms: 2, bathrooms: 2, livingRooms: 1, kitchens: 1, balconies: 1, parking: 1 },
    facilities: ["mock-am-ac", "mock-am-wifi", "mock-am-living"],
    reservation: "auto",
    priceType: "day",
    maxGuests: 4,
  },
  {
    title: tx("عقار دوبليكس", "Duplex home"),
    district: tx("حي النرجس", "An Narjis"),
    type: "mock-type-duplex",
    image: img("stay-3"),
    price: 380,
    rating: 4.4,
    lat: 24.8462,
    lng: 46.6618,
    furnished: false,
    rooms: { bedrooms: 4, bathrooms: 3, livingRooms: 2, kitchens: 1, floors: 2, parking: 2 },
    facilities: ["mock-ft-roof", "mock-ft-lift", "mock-sf-quake"],
    reservation: "request",
    priceType: "day",
    maxGuests: 8,
  },
  {
    title: tx("شقة مفروشة", "Furnished flat"),
    district: tx("حي الصحافة", "As Sahafah"),
    type: "mock-type-apartment",
    image: img("stay-1"),
    price: 175,
    rating: 4.1,
    lat: 24.7998,
    lng: 46.6359,
    furnished: true,
    rooms: { bedrooms: 1, bathrooms: 1, livingRooms: 1, kitchens: 1 },
    facilities: ["mock-am-wifi", "mock-am-washer"],
    reservation: "auto",
    priceType: "day",
    maxGuests: 3,
  },
  {
    title: tx("فيلا الياسمين الفاخرة", "Al Yasmin Luxury Villa"),
    district: tx("حي الياسمين", "Al Yasmin"),
    type: "mock-type-villa",
    image: img("category-villa"),
    price: 1200,
    rating: 4.9,
    lat: 24.8312,
    lng: 46.6611,
    furnished: true,
    rooms: {
      bedrooms: 6,
      bathrooms: 5,
      livingRooms: 3,
      kitchens: 2,
      guestRooms: 2,
      floors: 3,
      parking: 4,
      balconies: 2,
    },
    facilities: [
      "mock-ft-pool",
      "mock-ft-finish",
      "mock-ft-cinema",
      "mock-ft-lift",
      "mock-sf-cctv",
    ],
    reservation: "request",
    priceType: "day",
    maxGuests: 14,
  },
  {
    title: tx("تاون هاوس الربيع", "Ar Rabi Townhouse"),
    district: tx("حي الربيع", "Ar Rabi"),
    type: "mock-type-townhouse",
    image: img("category-apartment"),
    price: 290,
    rating: 4.0,
    lat: 24.7926,
    lng: 46.6589,
    furnished: false,
    rooms: { bedrooms: 3, bathrooms: 2, livingRooms: 1, kitchens: 1, floors: 2, parking: 1 },
    facilities: ["mock-am-kitchen", "mock-ft-garden", "mock-sf-alarm"],
    reservation: "auto",
    priceType: "day",
    maxGuests: 6,
  },
  {
    title: tx("كوخ الغابة", "Forest Cabin"),
    district: tx("حي الملز", "Al Malaz"),
    type: "mock-type-cabin",
    image: img("stay-3"),
    price: 260,
    rating: 4.5,
    lat: 24.6662,
    lng: 46.7301,
    furnished: true,
    rooms: { bedrooms: 2, bathrooms: 1, livingRooms: 1, kitchens: 1 },
    facilities: ["mock-ft-terrace", "mock-am-ac", "mock-sf-firstaid"],
    reservation: "auto",
    priceType: "hour",
    maxGuests: 4,
  },
];

export type MockStayListing = StayListing & { facts: MockStayFacts };

const noRooms = Object.fromEntries(roomKinds.map((k) => [k, 0])) as Record<RoomKind, number>;

export function mockStayListings(locale: Locale): MockStayListing[] {
  const typeLabel = new Map(types.map((t) => [t.id, t.label[locale]]));
  const sep = locale === "ar" ? "، " : ", ";
  return stays.map((s, i) => ({
    id: `mock-stay-${i + 1}`,
    title: s.title[locale],
    location: `${city[locale]}${sep}${s.district[locale]}`,
    city: city[locale],
    district: s.district[locale],
    typeLabel: typeLabel.get(s.type) ?? "",
    image: s.image,
    rating: s.rating,
    reviewCount: 24,
    currency: "SAR",
    pricePerNight: s.price,
    totalPrice: s.price,
    furnishing: s.furnished ? "furnished" : "unfurnished",
    latitude: s.lat,
    longitude: s.lng,
    facts: {
      typeId: s.type,
      rooms: { ...noRooms, ...s.rooms },
      facilityIds: s.facilities,
      booking: { reservation: s.reservation, priceType: s.priceType },
      maxGuests: s.maxGuests,
      city: city[locale],
    },
  }));
}
