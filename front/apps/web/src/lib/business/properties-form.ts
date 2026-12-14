import { z } from "zod";
import { isRow, str } from "./map";
import {
  ROOM_PREFIX,
  type PropertyDetails,
  type ReservationType,
  type RentType,
  type UnitDetails,
} from "./properties";
import { isUuid } from "./query";
import { hasLetter } from "./wizard";

/**
 * Validation of the property and unit forms, and their backend bodies.
 *
 * The backend (withunew-back) validates with class-validator:
 * - `POST /business/property/add` (AddWizardDto): `num_step` 1..20 required; `price` integer;
 *   `type` day|hour; `reservation_type` auto|request; `access_time`/`leaving_time` `H:i`;
 *   lookups must exist; `unit_type_id` is needed with `mainInfo` (rooms).
 * - `PUT /business/property/update/:id` (PropertyUpdateDto): no rules.
 * - `PUT /business/property/updatePropertyUnit` (UpdateWizardDto): the same field rules as add,
 *   and `unit_type_id` required with `mainInfo.*.id`.
 * The forms check the same rules first, plus what the list needs to show a row (names, city,
 * price, guests). Backend errors come back as 400 `{ message }` (all fields in one text); a
 * 422 `{ errors: { field: [...] } }` is shown next to the matching fields.
 */

export const FIELD_ERRORS = [
  "required",
  "too_long",
  "number",
  "integer",
  "min",
  "max",
  "time",
  "invalid",
  "type_for_rooms",
  "photo_type",
  "photo_size",
  "photo_count",
  "photo_total",
  /** A name or address line without any letter (".."). */
  "letters",
  /** Another unit of the property has this unit number. */
  "unit_number_taken",
] as const;
export type FieldErrorCode = (typeof FIELD_ERRORS)[number];
/** A message key of the form, or a backend text shown as is. */
export type FieldError = { code: FieldErrorCode } | { text: string };

export type FormError =
  | "invalid"
  | "backend"
  | "not_found"
  | "unavailable"
  | "rate_limited"
  | "session"
  /** The unit's data was saved, its photos were not (src/lib/business/unit-photos.ts). */
  | "photos";

/** Raw form values, kept to fill the form again after an error. */
export type FormValues = Record<string, string | string[]>;

export type FormState = {
  error?: FormError;
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  fieldErrors?: Record<string, FieldError>;
  values?: FormValues;
  /** Changes on every answer, so the form is drawn again with the returned values. */
  seq?: number;
};

const TEXT_MAX = 255;
const LONG_TEXT_MAX = 5000;
const SHORT_MAX = 100;

const optionalText = (max: number) => z.string().trim().max(max, "too_long");
const requiredText = (max: number) => z.string().trim().min(1, "required").max(max, "too_long");
/** Names and address lines: when filled, at least one Arabic or Latin letter (QA B5). */
const namedText = (max: number, required: boolean) =>
  (required ? requiredText(max) : optionalText(max)).refine(
    (v) => v === "" || hasLetter(v),
    "letters",
  );
const optionalId = z
  .string()
  .trim()
  .refine((v) => v === "" || isUuid(v), "invalid");

/** A whole number typed as text (empty allowed unless `required`). */
const intText = (min: number, max: number, required: boolean) =>
  z
    .string()
    .trim()
    .refine((v) => !required || v !== "", "required")
    .refine((v) => v === "" || /^-?\d+$/.test(v), "integer")
    .refine((v) => v === "" || !/^-?\d+$/.test(v) || Number(v) >= min, "min")
    .refine((v) => v === "" || !/^-?\d+$/.test(v) || Number(v) <= max, "max");

/** A decimal number typed as text: `[-]digits[.digits]`, within a range. */
const decimalText = (min: number, max: number, decimals: number) => {
  const pattern = new RegExp(`^-?\\d+(\\.\\d{1,${decimals}})?$`);
  return z
    .string()
    .trim()
    .refine((v) => v === "" || pattern.test(v), "number")
    .refine((v) => v === "" || !pattern.test(v) || Number(v) >= min, "min")
    .refine((v) => v === "" || !pattern.test(v) || Number(v) <= max, "max");
};

/** `HH:MM` (the backend's `H:i`); a browser may add seconds, they are dropped. */
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
/** Check-in and check-out are required (owner-approved, QA B4). */
const timeText = z
  .string()
  .trim()
  .min(1, "required")
  .refine((v) => v === "" || TIME.test(v), "time")
  .transform((v) => v.slice(0, 5));

const propertySchema = z.object({
  name: namedText(TEXT_MAX, true),
  description: optionalText(LONG_TEXT_MAX),
  city: namedText(SHORT_MAX, true),
  neighborhood: optionalText(SHORT_MAX),
  street: namedText(TEXT_MAX, false),
  building: optionalText(SHORT_MAX),
  zipCode: optionalText(20),
  lat: decimalText(-90, 90, 8),
  lng: decimalText(-180, 180, 8),
});
export type PropertyInput = z.infer<typeof propertySchema>;

const unitSchema = z.object({
  title: namedText(TEXT_MAX, true),
  /** The owner's own number, unique within the property (QA B1 + B8). */
  unitNumber: requiredText(SHORT_MAX),
  description: optionalText(LONG_TEXT_MAX),
  categoryId: optionalId,
  unitTypeId: optionalId,
  hostingId: optionalId,
  entryMethodId: optionalId,
  reservationType: z.enum(["auto", "request"], "invalid"),
  guests: intText(1, 1000, true),
  price: intText(0, 10_000_000, true),
  rent: z.enum(["day", "hour"], "invalid"),
  deposit: decimalText(0, 10_000_000, 2),
  checkIn: timeText,
  checkOut: timeText,
  houseRules: optionalText(LONG_TEXT_MAX),
});

export type UnitInput = {
  title: string;
  unitNumber: string;
  description: string;
  categoryId: string;
  unitTypeId: string;
  hostingId: string;
  entryMethodId: string;
  reservationType: ReservationType;
  guests: number;
  price: number;
  rent: RentType;
  deposit: string;
  checkIn: string;
  checkOut: string;
  houseRules: string;
  features: string[];
  rooms: { id: string; count: number }[];
};

const PROPERTY_FIELDS = Object.keys(propertySchema.shape);
const UNIT_FIELDS = Object.keys(unitSchema.shape);

type Parsed<T> = { ok: true; data: T } | { ok: false; state: FormState };

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

function valuesOf(form: FormData, fields: string[]): FormValues {
  const values: FormValues = {};
  for (const field of fields) values[field] = text(form, field);
  return values;
}

const codeOf = (message: string | undefined): FieldErrorCode =>
  (FIELD_ERRORS as readonly string[]).includes(message ?? "")
    ? (message as FieldErrorCode)
    : "invalid";

/** First zod issue of each field, as a message code. */
function fieldErrorsOf(error: z.ZodError): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "");
    if (!field || errors[field]) continue;
    errors[field] = { code: codeOf(issue.message) };
  }
  return errors;
}

export function parsePropertyForm(form: FormData): Parsed<PropertyInput> {
  const values = valuesOf(form, PROPERTY_FIELDS);
  const parsed = propertySchema.safeParse(values);
  if (parsed.success) return { ok: true, data: parsed.data };
  return {
    ok: false,
    state: { error: "invalid", fieldErrors: fieldErrorsOf(parsed.error), values },
  };
}

export function parseUnitForm(form: FormData): Parsed<UnitInput> {
  const values = valuesOf(form, UNIT_FIELDS);
  const features = form.getAll("features").filter((v): v is string => typeof v === "string");
  values.features = features;
  const roomFields: string[] = [];
  for (const [name, value] of form.entries()) {
    if (name.startsWith(ROOM_PREFIX) && typeof value === "string") {
      values[name] = value;
      roomFields.push(name);
    }
  }

  const parsed = unitSchema.safeParse(values);
  const errors = parsed.success ? {} : fieldErrorsOf(parsed.error);
  if (features.some((id) => !isUuid(id))) errors.features = { code: "invalid" };

  const rooms: UnitInput["rooms"] = [];
  const roomCount = intText(0, 100, false);
  for (const name of roomFields) {
    const id = name.slice(ROOM_PREFIX.length);
    const value = text(form, name).trim();
    const checked = roomCount.safeParse(value);
    if (!isUuid(id)) errors[name] = { code: "invalid" };
    else if (!checked.success) errors[name] = { code: codeOf(checked.error.issues[0]?.message) };
    else if (value !== "" && Number(value) > 0) rooms.push({ id, count: Number(value) });
  }
  // The backend needs the unit type with room counts (`unit_type_id` required_with `mainInfo`).
  // The wizard never asks it, so the form posts the unit's own type, or one that has these rooms.
  if (rooms.length > 0 && !values.unitTypeId) {
    const fallback = text(form, "roomsTypeId");
    if (isUuid(fallback)) values.unitTypeId = fallback;
    else if (!errors.unitTypeId) errors.unitTypeId = { code: "type_for_rooms" };
  }

  if (!parsed.success || Object.keys(errors).length > 0) {
    return { ok: false, state: { error: "invalid", fieldErrors: errors, values } };
  }
  const d = parsed.data;
  return {
    ok: true,
    data: {
      ...d,
      unitTypeId: typeof values.unitTypeId === "string" ? values.unitTypeId : d.unitTypeId,
      guests: Number(d.guests),
      price: Number(d.price),
      features: [...new Set(features)],
      rooms,
    },
  };
}

/** Drops undefined values: an absent key leaves the backend value as it is. */
function compact(body: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined));
}

const orUndefined = (value: string) => (value === "" ? undefined : value);

function locationBody(input: PropertyInput) {
  return compact({
    city: input.city,
    neighborhood: input.neighborhood,
    street: input.street,
    building: input.building,
    zip_code: input.zipCode,
    lat: orUndefined(input.lat),
    lng: orUndefined(input.lng),
  });
}

/** `POST /business/property/add`: a complete property without a unit yet. */
export function propertyCreateBody(input: PropertyInput) {
  return {
    num_step: 1,
    nameProperty: input.name,
    descriptionProperty: input.description,
    is_complete_property: 1,
    location: locationBody(input),
  };
}

/** `PUT /business/property/update/:id`. */
export function propertyUpdateBody(input: PropertyInput) {
  return {
    nameProperty: input.name,
    descriptionProperty: input.description,
    location: locationBody(input),
  };
}

function unitFields(input: UnitInput) {
  return {
    num_unit: input.unitNumber,
    unit_category_id: orUndefined(input.categoryId),
    unit_type_id: orUndefined(input.unitTypeId),
    type_hosting_id: orUndefined(input.hostingId),
    entry_method_id: orUndefined(input.entryMethodId),
    reservation_type: input.reservationType,
    num_person_guest: input.guests,
    price: input.price,
    type: input.rent,
    deposit: orUndefined(input.deposit),
    access_time: orUndefined(input.checkIn),
    leaving_time: orUndefined(input.checkOut),
    house_rules: input.houseRules,
    features: input.features,
    // Room counts replace the old ones; they need the unit type.
    mainInfo: input.unitTypeId ? input.rooms : undefined,
  };
}

/** `POST /business/property/add` with `property_id`: a complete unit (status `wait`). */
export function unitCreateBody(input: UnitInput, propertyId: string) {
  return compact({
    num_step: 1,
    property_id: propertyId,
    is_complete_unit: 1,
    nameUnit: input.title,
    descriptionUnit: input.description,
    ...unitFields(input),
  });
}

/** `PUT /business/property/updatePropertyUnit`: unit columns, price, features and rooms. */
export function unitUpdateBody(input: UnitInput, unitId: string) {
  return compact({
    unit_id: unitId,
    title: input.title,
    description: input.description,
    ...unitFields(input),
  });
}

/** Backend field names -> form fields. */
export const PROPERTY_BACKEND_FIELDS: Record<string, string> = {
  nameProperty: "name",
  descriptionProperty: "description",
  "location.city": "city",
  "location.neighborhood": "neighborhood",
  "location.street": "street",
  "location.building": "building",
  "location.zip_code": "zipCode",
  "location.lat": "lat",
  "location.lng": "lng",
};

export const UNIT_BACKEND_FIELDS: Record<string, string> = {
  nameUnit: "title",
  title: "title",
  num_unit: "unitNumber",
  descriptionUnit: "description",
  description: "description",
  unit_category_id: "categoryId",
  unit_type_id: "unitTypeId",
  type_hosting_id: "hostingId",
  entry_method_id: "entryMethodId",
  reservation_type: "reservationType",
  num_person_guest: "guests",
  price: "price",
  type: "rent",
  deposit: "deposit",
  access_time: "checkIn",
  leaving_time: "checkOut",
  house_rules: "houseRules",
};

/**
 * `features.2` -> `features`, `mainInfo.0.id` -> `rooms` (the room counters), and an indexed
 * key of a mapped field (`newImages.3`) -> that field.
 */
function formFieldOf(key: string, fields: Record<string, string>): string | null {
  if (fields[key]) return fields[key];
  const base = key.split(".")[0] ?? "";
  if (base !== key && fields[base]) return fields[base];
  if (key.startsWith("features.")) return "features";
  if (key.startsWith("mainInfo.")) return "rooms";
  return null;
}

/** A failed backend answer -> the form's error state (the caller adds the values). */
export function backendFailure(
  status: number,
  body: unknown,
  fields: Record<string, string>,
): Pick<FormState, "error" | "message" | "fieldErrors"> {
  if (status === 0) return { error: "unavailable" };
  if (status === 401 || status === 403) return { error: "session" };
  if (status === 404) return { error: "not_found" };
  if (status === 429) return { error: "rate_limited" };
  const message = isRow(body) ? str(body.message) : null;
  const errors = isRow(body) && isRow(body.errors) ? body.errors : null;
  if ((status === 400 || status === 422) && errors) {
    const fieldErrors: Record<string, FieldError> = {};
    const rest: string[] = [];
    for (const [key, value] of Object.entries(errors)) {
      const first = Array.isArray(value) ? str(value[0]) : str(value);
      if (!first) continue;
      const field = formFieldOf(key, fields);
      if (field && !fieldErrors[field]) fieldErrors[field] = { text: first };
      else rest.push(first);
    }
    return {
      error: "backend",
      fieldErrors,
      ...(rest.length ? { message: rest.join(" ") } : {}),
    };
  }
  if (status === 400 || status === 422) {
    return { error: "backend", ...(message ? { message } : {}) };
  }
  return { error: "unavailable" };
}

/** Values of the property form from a saved property (empty for a new one). */
export function propertyFormValues(property: PropertyDetails | null): FormValues {
  const location = property?.raw.location;
  return {
    name: property?.raw.name ?? "",
    description: property?.raw.description ?? "",
    city: location?.city ?? "",
    neighborhood: location?.neighborhood ?? "",
    street: location?.street ?? "",
    building: location?.building ?? "",
    zipCode: location?.zipCode ?? "",
    lat: location?.lat ?? "",
    lng: location?.lng ?? "",
  };
}

/** Values of the unit form from a saved unit (defaults for a new one). */
export function unitFormValues(unit: UnitDetails | null): FormValues {
  const values: FormValues = {
    title: unit?.raw.title ?? "",
    unitNumber: unit?.unitNumber ?? "",
    description: unit?.raw.description ?? "",
    categoryId: unit?.categoryId ?? "",
    unitTypeId: unit?.unitTypeId ?? "",
    hostingId: unit?.hostingId ?? "",
    entryMethodId: unit?.entryMethodId ?? "",
    reservationType: unit?.reservationType ?? "auto",
    guests: unit?.guests !== null && unit?.guests !== undefined ? String(unit.guests) : "",
    price: unit?.price !== null && unit?.price !== undefined ? String(unit.price) : "",
    rent: unit?.rent ?? "day",
    deposit: unit?.deposit !== null && unit?.deposit !== undefined ? String(unit.deposit) : "",
    checkIn: unit?.checkIn ?? "",
    checkOut: unit?.checkOut ?? "",
    houseRules: unit?.raw.houseRules ?? "",
    features: unit?.amenities.map((a) => a.id) ?? [],
  };
  for (const room of unit?.rooms ?? []) values[`${ROOM_PREFIX}${room.id}`] = String(room.count);
  return values;
}
