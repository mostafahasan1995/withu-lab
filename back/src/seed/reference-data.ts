/**
 * Reference rows a fresh database needs before a lessor can create and publish a unit.
 * `name` is stored (English); `ar` is the Arabic name the seed puts into the Arabic
 * translations the API answers with for `lang: ar` (temp_data `<Key>.ar`).
 */

export const UNIT_CATEGORIES = [
  { name: 'Chalet', ar: 'شاليه', address: false },
  { name: 'Apartment', ar: 'شقة', address: true },
  { name: 'Villa', ar: 'فيلا', address: true },
  { name: 'Resort', ar: 'منتجع', address: false },
] as const;

export const UNIT_TYPES = [
  { name: 'Whole unit', ar: 'وحدة كاملة' },
  { name: 'Room', ar: 'غرفة' },
  { name: 'Studio', ar: 'استوديو' },
] as const;

/** Countable parts of a unit (the rooms of the unit form); every unit type allows all of them. */
export const UNIT_MAIN_INFOS = [
  { name: 'Bedrooms', ar: 'غرف النوم' },
  { name: 'Bathrooms', ar: 'دورات المياه' },
  { name: 'Beds', ar: 'الأسرّة' },
] as const;

export const FEATURES = [
  { name: 'Wi-Fi', ar: 'واي فاي', type: 'feature' },
  { name: 'Swimming pool', ar: 'مسبح', type: 'feature' },
  { name: 'Parking', ar: 'موقف سيارات', type: 'feature' },
  { name: 'Barbecue area', ar: 'منطقة شواء', type: 'exceptional_feature' },
  { name: 'Smoke detector', ar: 'كاشف دخان', type: 'safety_element' },
  { name: 'Fire extinguisher', ar: 'طفاية حريق', type: 'safety_element' },
] as const;

export const EXCEPTIONS = ['No smoking', 'No parties', 'No pets'] as const;
export const TYPE_HOSTINGS = [
  { name: 'Entire place', ar: 'المكان بالكامل' },
  { name: 'Private room', ar: 'غرفة خاصة' },
] as const;
export const RESERVATION_TYPES = ['Instant booking', 'On request'] as const;
export const ENTRY_METHODS = [
  { name: 'Reception', ar: 'الاستقبال' },
  { name: 'Key box', ar: 'صندوق المفاتيح' },
  { name: 'Smart lock', ar: 'قفل ذكي' },
] as const;
export const PAYMENT_METHODS = ['Cash', 'Bank transfer', 'Card'] as const;

export const LANGUAGES = [
  { name: 'Arabic', code: 'ar' },
  { name: 'English', code: 'en' },
] as const;

/**
 * English names of common Saudi cities, by the Arabic name a city is stored under.
 * Machine translation gets these proper nouns wrong (جدة "grandmother", الخبر "the news").
 */
export const CITY_NAMES = [
  { ar: 'الرياض', en: 'Riyadh' },
  { ar: 'جدة', en: 'Jeddah' },
  { ar: 'مكة المكرمة', en: 'Makkah' },
  { ar: 'مكة', en: 'Makkah' },
  { ar: 'المدينة المنورة', en: 'Madinah' },
  { ar: 'الدمام', en: 'Dammam' },
  { ar: 'الخبر', en: 'Khobar' },
  { ar: 'الظهران', en: 'Dhahran' },
  { ar: 'الجبيل', en: 'Jubail' },
  { ar: 'القطيف', en: 'Qatif' },
  { ar: 'الأحساء', en: 'Al Ahsa' },
  { ar: 'الطائف', en: 'Taif' },
  { ar: 'أبها', en: 'Abha' },
  { ar: 'خميس مشيط', en: 'Khamis Mushait' },
  { ar: 'الباحة', en: 'Al Baha' },
  { ar: 'جازان', en: 'Jazan' },
  { ar: 'نجران', en: 'Najran' },
  { ar: 'تبوك', en: 'Tabuk' },
  { ar: 'العلا', en: 'AlUla' },
  { ar: 'ينبع', en: 'Yanbu' },
  { ar: 'أملج', en: 'Umluj' },
  { ar: 'حائل', en: 'Hail' },
  { ar: 'بريدة', en: 'Buraydah' },
  { ar: 'عنيزة', en: 'Unaizah' },
  { ar: 'سكاكا', en: 'Sakaka' },
  { ar: 'عرعر', en: 'Arar' },
  { ar: 'حفر الباطن', en: 'Hafar Al Batin' },
] as const;
