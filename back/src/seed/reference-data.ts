/** Reference rows a fresh database needs before a lessor can create and publish a unit. */

export const UNIT_CATEGORIES = [
  { name: 'Chalet', address: false },
  { name: 'Apartment', address: true },
  { name: 'Villa', address: true },
  { name: 'Resort', address: false },
] as const;

export const UNIT_TYPES = ['Whole unit', 'Room', 'Studio'] as const;

/** Countable parts of a unit; every unit type allows all of them. */
export const UNIT_MAIN_INFOS = ['Bedrooms', 'Bathrooms', 'Beds'] as const;

export const FEATURES = [
  { name: 'Wi-Fi', type: 'feature' },
  { name: 'Swimming pool', type: 'feature' },
  { name: 'Parking', type: 'feature' },
  { name: 'Barbecue area', type: 'exceptional_feature' },
  { name: 'Smoke detector', type: 'safety_element' },
  { name: 'Fire extinguisher', type: 'safety_element' },
] as const;

export const EXCEPTIONS = ['No smoking', 'No parties', 'No pets'] as const;
export const TYPE_HOSTINGS = ['Entire place', 'Private room'] as const;
export const RESERVATION_TYPES = ['Instant booking', 'On request'] as const;
export const ENTRY_METHODS = ['Reception', 'Key box', 'Smart lock'] as const;
export const PAYMENT_METHODS = ['Cash', 'Bank transfer', 'Card'] as const;

export const LANGUAGES = [
  { name: 'Arabic', code: 'ar' },
  { name: 'English', code: 'en' },
] as const;
