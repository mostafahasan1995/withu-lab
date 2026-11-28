import type { Prisma } from '../../generated/prisma/client';

export type LocationData = Omit<
  Prisma.PropertyLocationUncheckedCreateInput,
  'propertyId'
>;

const text = (value: unknown): string | undefined =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : undefined;

/** The fillable columns of the old `PropertyLocation` model read from `location`. */
export function toLocationData(location: unknown): LocationData {
  const source =
    location && typeof location === 'object'
      ? (location as Record<string, unknown>)
      : {};
  const data: LocationData = {
    lat: text(source.lat),
    lng: text(source.lng),
    building: text(source.building),
    city: text(source.city),
    street: text(source.street),
    neighborhood: text(source.neighborhood),
    zipCode: text(source.zip_code),
  };
  return Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined),
  );
}
