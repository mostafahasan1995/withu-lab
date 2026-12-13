import type { UnitPhoto } from "@/lib/media";
import { isUuid, type SearchParams } from "./query";
import { businessRoutes } from "./routes";

/**
 * View models and URLs of "My properties & units" (business area). Real backend data only:
 * the owner manages real rows here, so there is no sample data.
 */

/** `units.status` of the backend. New units are `wait` until an admin accepts them (`active`). */
export const UNIT_STATUSES = ["active", "wait", "inactive", "refuse"] as const;
export type UnitStatus = (typeof UNIT_STATUSES)[number];
/** What the owner sees: the status, or `draft` for a unit not finished in the app's wizard. */
export type UnitState = UnitStatus | "draft";

export function isUnitStatus(value: unknown): value is UnitStatus {
  return typeof value === "string" && (UNIT_STATUSES as readonly string[]).includes(value);
}

export type RentType = "day" | "hour";
export type ReservationType = "auto" | "request";

/** Filters of the properties list, read from the URL (`?search=&status=&page=`). */
export type PropertyFilters = {
  /** Part of the property name. */
  search: string | null;
  /** Only units with this status are listed under each property. */
  status: UnitStatus | null;
  /** 1-based page. */
  page: number;
};

/** One unit under a property in the list. */
export type UnitRow = {
  id: string;
  code: string | null;
  /** The owner's own unit number (`num_unit`), shown next to the system code. */
  unitNumber: string | null;
  title: string;
  category: string | null;
  unitType: string | null;
  guests: number | null;
  price: number | null;
  rent: RentType | null;
  state: UnitState;
  /** `/media/...` URL of the cover photo (src/lib/media.ts), or null. */
  cover: string | null;
};

/** One property card of the list. */
export type PropertyRow = {
  id: string;
  code: string | null;
  name: string;
  city: string | null;
  neighborhood: string | null;
  units: UnitRow[];
  /** The first unit photo (properties have no photos of their own), or null. */
  cover: string | null;
};

export type PropertiesList = {
  rows: PropertyRow[];
  total: number;
  page: number;
  lastPage: number;
  perPage: number;
};

export type PropertiesResult = ({ state: "ok" } & PropertiesList) | { state: "error" };

export type PropertyLocation = {
  city: string | null;
  neighborhood: string | null;
  street: string | null;
  building: string | null;
  zipCode: string | null;
  lat: string | null;
  lng: string | null;
};

/** A unit on the property page (`GET /business/property/show/:id` has no prices). */
export type UnitSummary = {
  id: string;
  code: string | null;
  unitNumber: string | null;
  title: string;
  category: string | null;
  hosting: string | null;
  guests: number | null;
  amenities: number;
  state: UnitState;
  cover: string | null;
};

export type PropertyDetails = {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
  location: PropertyLocation;
  units: UnitSummary[];
  /** The values as saved (not machine translated), for the edit form. */
  raw: { name: string; description: string; location: PropertyLocation };
};

export type PropertyResult =
  { state: "ok"; property: PropertyDetails } | { state: "not_found" } | { state: "error" };

export type FeatureGroup = "feature" | "exceptional_feature" | "safety_element";

export type Amenity = { id: string; name: string; group: FeatureGroup };
export type RoomCount = { id: string; name: string; count: number };

/** Everything the unit drawer and the unit edit form need (`GET /business/unit/show/:id`). */
export type UnitDetails = {
  id: string;
  code: string | null;
  unitNumber: string | null;
  propertyId: string | null;
  propertyName: string | null;
  title: string;
  description: string | null;
  state: UnitState;
  /** Note of the admin who accepted or refused the unit. */
  adminMessage: string | null;
  categoryId: string | null;
  category: string | null;
  unitTypeId: string | null;
  unitType: string | null;
  hostingId: string | null;
  hosting: string | null;
  entryMethodId: string | null;
  reservationType: ReservationType | null;
  guests: number | null;
  price: number | null;
  rent: RentType | null;
  deposit: number | null;
  /** `HH:MM` */
  checkIn: string | null;
  checkOut: string | null;
  houseRules: string | null;
  amenities: Amenity[];
  rooms: RoomCount[];
  /** `/media/...` URL of the saved cover (`main-image`), or null. */
  cover: string | null;
  /** Gallery photos (`images`), oldest first. */
  photos: UnitPhoto[];
  raw: { title: string; description: string; houseRules: string };
};

export type UnitResult =
  { state: "ok"; unit: UnitDetails } | { state: "not_found" } | { state: "error" };

export type Option = { id: string; name: string };

/** Choices of the unit form (`GET /business/allFeatures`). */
export type UnitLookups = {
  categories: Option[];
  unitTypes: Option[];
  hostings: Option[];
  entryMethods: Option[];
  amenities: Amenity[];
  /** Room counters (bedrooms, bathrooms, ...): main infos of the unit types. */
  rooms: Option[];
  /** The first unit type that has every room counter: saved with room counts of a unit that has no type. */
  roomsTypeId: string | null;
};

/** Notice shown on the list after a form was saved (`?saved=`). */
export const SAVED_KINDS = [
  "property_created",
  "property_updated",
  "unit_created",
  "unit_updated",
] as const;
export type SavedKind = (typeof SAVED_KINDS)[number];

/** Prefix of the room counter inputs of the unit form: `room.<unit main info id>`. */
export const ROOM_PREFIX = "room.";

/** Properties per page of the list. */
export const PROPERTIES_PER_PAGE = 10;
const MAX_PAGE = 100_000;
const MAX_SEARCH = 100;

export const noPropertyFilters: PropertyFilters = { search: null, status: null, page: 1 };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parsePropertyFilters(params: SearchParams): PropertyFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const status = first(params.status);
  const page = Number.parseInt(first(params.page), 10);
  return {
    search: search || null,
    status: isUnitStatus(status) ? status : null,
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const hasPropertyFilters = (f: PropertyFilters) => Boolean(f.search || f.status);

export function parseSaved(params: SearchParams): SavedKind | null {
  const saved = first(params.saved);
  return (SAVED_KINDS as readonly string[]).includes(saved) ? (saved as SavedKind) : null;
}

/** Unit id of the open drawer on the property page (`?unit=`), or null. */
export function parseUnitParam(params: SearchParams): string | null {
  const id = first(params.unit).trim();
  return isUuid(id) ? id : null;
}

/**
 * Query string of `GET /business/property` (backend BusinessPropertiesController.list):
 * `page`, `per_page`, `search` (property name contains) and `status` (filters the units).
 */
export function propertiesBackendQuery(f: PropertyFilters, perPage = PROPERTIES_PER_PAGE): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  if (f.search) query.set("search", f.search);
  if (f.status) query.set("status", f.status);
  return query.toString();
}

/** Href of the list with these filters (and optionally a saved notice). */
export function propertiesHref(f: PropertyFilters, extra: { saved?: SavedKind } = {}): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.status) query.set("status", f.status);
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.saved) query.set("saved", extra.saved);
  const text = query.toString();
  return text ? `${businessRoutes.properties}?${text}` : businessRoutes.properties;
}

const base = businessRoutes.properties;

export const newPropertyHref = `${base}/new`;
/** The add wizard (full page, no sidebar); with a property it starts as "add a unit to it". */
export const addWizardPath = `${base}/add`;
export const addWizardHref = (propertyId?: string) =>
  propertyId ? `${addWizardPath}?property=${propertyId}` : addWizardPath;
/** The property page, optionally with a unit's drawer open. */
export const propertyHref = (id: string, extra: { unit?: string | null } = {}) =>
  extra.unit ? `${base}/${id}?unit=${extra.unit}` : `${base}/${id}`;
export const editPropertyHref = (id: string) => `${base}/${id}/edit`;
export const newUnitHref = (propertyId: string) => `${base}/${propertyId}/units/new`;
export const editUnitHref = (propertyId: string, unitId: string) =>
  `${base}/${propertyId}/units/${unitId}/edit`;
