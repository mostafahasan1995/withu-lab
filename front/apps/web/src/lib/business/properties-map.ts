import type { Locale } from "@withu/i18n";
import { firstCoverOf, mediaSrc, unitCoverOf, unitPhotosOf } from "@/lib/media";
import { isRow, localized, num, obj, str, type Row } from "./map";
import { unitNumberText } from "./unit-number";
import {
  isUnitStatus,
  type Amenity,
  type FeatureGroup,
  type Option,
  type PropertyDetails,
  type PropertyLocation,
  type PropertyRow,
  type RentType,
  type ReservationType,
  type RoomCount,
  type UnitDetails,
  type UnitLookups,
  type UnitRow,
  type UnitState,
  type UnitSummary,
} from "./properties";

/**
 * Backend properties and units (withunew-back `UnitPresenter.property` / `.unit`) -> view models.
 * - list:      GET /business/property                    (complete properties, complete units)
 * - property:  GET /business/property/show/:id           (location + every unit, no prices)
 * - unit:      GET /business/unit/show/:id               (prices, rooms, features, relations)
 * - lookups:   GET /business/allFeatures                 (choices of the unit form)
 * Display texts use the machine translation of the request language when there is one;
 * the `raw` values are what the owner typed, for the edit forms.
 */

const list = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);

/** `is_complete` 0 is a draft of the app's wizard; else the backend status (unknown -> `wait`). */
export function unitStateOf(row: Row): UnitState {
  if (row.is_complete === 0 || row.is_complete === false) return "draft";
  return isUnitStatus(row.status) ? row.status : "wait";
}

const rentOf = (v: unknown): RentType | null => (v === "day" || v === "hour" ? v : null);
const reservationOf = (v: unknown): ReservationType | null =>
  v === "auto" || v === "request" ? v : null;
const nameOf = (v: unknown) => str(obj(v).name);

/** `16:00:00` -> `16:00`. */
export function hhmm(value: unknown): string | null {
  const match = typeof value === "string" ? /^(\d{2}):(\d{2})/.exec(value) : null;
  return match ? `${match[1]}:${match[2]}` : null;
}

function locationOf(value: unknown, locale: Locale | null): PropertyLocation {
  const row = obj(value);
  const text = (field: string) => (locale ? localized(row, field, locale) : str(row[field]));
  return {
    city: text("city"),
    neighborhood: text("neighborhood"),
    street: text("street"),
    building: str(row.building),
    zipCode: str(row.zip_code),
    lat: str(row.lat) ?? (typeof row.lat === "number" ? String(row.lat) : null),
    lng: str(row.lng) ?? (typeof row.lng === "number" ? String(row.lng) : null),
  };
}

export function toUnitRow(row: Row, locale: Locale): UnitRow | null {
  const id = str(row.id);
  if (!id) return null;
  const price = obj(row.price);
  return {
    id,
    code: str(row.unique_id),
    unitNumber: unitNumberText(row.num_unit),
    title: localized(row, "title", locale) ?? "-",
    category: nameOf(row.category),
    unitType: nameOf(row.unit_type),
    guests: num(row.num_person_guest),
    price: num(price.price),
    rent: rentOf(price.type),
    state: unitStateOf(row),
    cover: unitCoverOf(row),
  };
}

export function toPropertyRow(row: Row, locale: Locale): PropertyRow | null {
  const id = str(row.id);
  if (!id) return null;
  const location = locationOf(row.location, locale);
  return {
    id,
    code: str(row.unique_id),
    name: localized(row, "name", locale) ?? "-",
    city: location.city,
    neighborhood: location.neighborhood,
    units: list(row.units)
      .map((unit) => toUnitRow(unit, locale))
      .filter((u): u is UnitRow => u !== null),
    cover: firstCoverOf(row.units),
  };
}

/** Rows of a Laravel-style page (`{ data: [...] }`) or a plain array; bad rows dropped. */
export function propertyRowsOf(page: unknown, locale: Locale): PropertyRow[] {
  const rows = Array.isArray(page) ? page : isRow(page) ? page.data : [];
  return list(rows)
    .map((row) => toPropertyRow(row, locale))
    .filter((p): p is PropertyRow => p !== null);
}

function toUnitSummary(row: Row, locale: Locale): UnitSummary | null {
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    code: str(row.unique_id),
    unitNumber: unitNumberText(row.num_unit),
    title: localized(row, "title", locale) ?? "-",
    category: nameOf(row.category),
    hosting: nameOf(row.type_hosting),
    guests: num(row.num_person_guest),
    amenities: list(row.features).length,
    state: unitStateOf(row),
    cover: unitCoverOf(row),
  };
}

export function toPropertyDetails(row: Row, locale: Locale): PropertyDetails | null {
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    code: str(row.unique_id),
    name: localized(row, "name", locale) ?? "-",
    description: localized(row, "description", locale),
    location: locationOf(row.location, locale),
    units: list(row.units)
      .map((unit) => toUnitSummary(unit, locale))
      .filter((u): u is UnitSummary => u !== null),
    raw: {
      name: str(row.name) ?? "",
      description: str(row.description) ?? "",
      location: locationOf(row.location, null),
    },
  };
}

const groupOf = (v: unknown): FeatureGroup =>
  v === "exceptional_feature" || v === "safety_element" ? v : "feature";

function amenitiesOf(rows: Row[], group?: FeatureGroup): Amenity[] {
  return rows.flatMap((row) => {
    const id = str(row.id);
    const name = str(row.name);
    return id && name ? [{ id, name, group: group ?? groupOf(row.type) }] : [];
  });
}

export function toUnitDetails(row: Row, locale: Locale): UnitDetails | null {
  const id = str(row.id);
  if (!id) return null;
  const property = obj(row.property);
  const price = obj(row.price);
  const rooms = list(row.get_main_infofor_unit).flatMap((item): RoomCount[] => {
    const roomId = str(item.id);
    const name = str(item.name);
    return roomId && name ? [{ id: roomId, name, count: num(item.count) ?? 0 }] : [];
  });
  return {
    id,
    code: str(row.unique_id),
    unitNumber: unitNumberText(row.num_unit),
    propertyId: str(row.property_id) ?? str(property.id),
    propertyName: isRow(row.property) ? localized(property, "name", locale) : null,
    title: localized(row, "title", locale) ?? "-",
    description: localized(row, "description", locale),
    state: unitStateOf(row),
    adminMessage: str(row.message_of_admin),
    categoryId: str(row.unit_category_id),
    category: nameOf(row.category),
    unitTypeId: str(row.unit_type_id),
    unitType: nameOf(row.unit_type),
    hostingId: str(row.type_hosting_id),
    hosting: nameOf(row.type_hosting),
    entryMethodId: str(row.entry_method_id),
    reservationType: reservationOf(row.reservation_type),
    guests: num(row.num_person_guest),
    price: num(price.price),
    rent: rentOf(price.type),
    deposit: num(row.deposit),
    checkIn: hhmm(row.access_time),
    checkOut: hhmm(row.leaving_time),
    houseRules: localized(row, "house_rules", locale),
    amenities: amenitiesOf(list(row.features)),
    rooms,
    cover: mediaSrc(row["main-image"]),
    photos: unitPhotosOf(row),
    raw: {
      title: str(row.title) ?? "",
      description: str(row.description) ?? "",
      houseRules: str(row.house_rules) ?? "",
    },
  };
}

function optionsOf(value: unknown): Option[] {
  return list(value).flatMap((row) => {
    const id = str(row.id);
    const name = str(row.name);
    return id && name ? [{ id, name }] : [];
  });
}

/** `GET /business/allFeatures` -> the choices of the unit form. */
export function toUnitLookups(data: unknown): UnitLookups {
  const d = obj(data);
  const types = list(d.unit_types);
  const rooms = new Map<string, Option>();
  for (const type of types) {
    for (const room of optionsOf(type.main_infos)) {
      if (!rooms.has(room.id)) rooms.set(room.id, room);
    }
  }
  const roomsType = types.find((type) => {
    const own = new Set(optionsOf(type.main_infos).map((room) => room.id));
    return [...rooms.keys()].every((id) => own.has(id));
  });
  return {
    categories: optionsOf(d.category),
    unitTypes: optionsOf(types),
    hostings: optionsOf(d.hosting_type),
    entryMethods: optionsOf(d.entryMethods),
    amenities: [
      ...amenitiesOf(list(d.features), "feature"),
      ...amenitiesOf(list(d.exceptional), "exceptional_feature"),
      ...amenitiesOf(list(d.safety_element), "safety_element"),
    ],
    rooms: [...rooms.values()],
    roomsTypeId: rooms.size > 0 && roomsType ? str(roomsType.id) : null,
  };
}

/** City names of `GET /business/translatedConfig` (suggestions of the city field). */
export function cityNamesOf(data: unknown): string[] {
  const names = list(obj(data).cities).flatMap((row) => {
    const name = str(row.name);
    return name ? [name] : [];
  });
  return [...new Set(names)];
}

/** `data` of the wizard's create answer: `{ property: { id } }` or `{ unit_id }`. */
export function createdIdsOf(data: unknown): { propertyId: string | null; unitId: string | null } {
  const d = obj(data);
  return { propertyId: str(obj(d.property).id), unitId: str(d.unit_id) };
}
