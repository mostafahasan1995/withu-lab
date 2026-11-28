import type { City } from '../../generated/prisma/client';
import { isoDate } from '../http/resource-format';

/** Old `City` model as JSON (snake_case, `deleted_at` hidden). */
export function toCityResource(city: City) {
  return {
    id: city.id,
    unique_id: city.uniqueId,
    name: city.name,
    name_en: city.nameEn,
    image: city.image,
    center_latitude: city.centerLatitude,
    center_longitude: city.centerLongitude,
    southwest_latitude: city.southwestLatitude,
    northeast_latitude: city.northeastLatitude,
    southwest_longitude: city.southwestLongitude,
    northeast_longitude: city.northeastLongitude,
    sort_number: city.sortNumber,
    created_at: isoDate(city.createdAt),
    updated_at: isoDate(city.updatedAt),
  };
}

export type CityResource = ReturnType<typeof toCityResource>;
