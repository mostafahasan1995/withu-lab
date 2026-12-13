"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient, getData } from "./data";
import { editUnitHref, noPropertyFilters, propertiesHref, type SavedKind } from "./properties";
import { PROPERTIES, sendData, sendPhotos, type Sent } from "./properties-data";
import {
  backendFailure,
  parsePropertyForm,
  parseUnitForm,
  propertyCreateBody,
  propertyUpdateBody,
  PROPERTY_BACKEND_FIELDS,
  unitCreateBody,
  unitUpdateBody,
  UNIT_BACKEND_FIELDS,
  type FormState,
  type FormValues,
} from "./properties-form";
import { createdIdsOf } from "./properties-map";
import { isUuid } from "./query";
import { unitNumberTaken } from "./unit-number";
import { parseUnitPhotos, PHOTO_BACKEND_FIELDS, PHOTO_FIELDS, unitPhotosBody } from "./unit-photos";

/**
 * Server actions of the property and unit forms (they work without JavaScript, like the login
 * form). Each one validates the form, calls the backend with the owner's token and goes back
 * to the list with a notice, or answers the form state with the errors and the typed values.
 * Writes (withunew-back):
 * - new property:  POST /business/property/add          `{ num_step, nameProperty, ..., location }`
 * - edit property: PUT  /business/property/update/:id
 * - new unit:      POST /business/property/add          `{ property_id, nameUnit, ..., price }`
 *                  (the unit starts as `wait`: an admin accepts it with PUT /admin/unit/acceptUnit/:id)
 * - edit unit:     PUT  /business/property/updatePropertyUnit   `{ unit_id, title, ..., price }`
 * - unit photos:   PUT  /business/unit/updateImages/:id   multipart `main-image`, `newImages[]`,
 *                  `deleted_images[]` (after the unit is saved; see ./unit-photos.ts)
 */

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const idOf = (form: FormData, name: string): string | null => {
  const value = form.get(name);
  return typeof value === "string" && value !== "" ? value : null;
};

const next = (prev: FormState) => (prev.seq ?? 0) + 1;

function failed(
  prev: FormState,
  sent: Extract<Sent, { ok: false }>,
  fields: Record<string, string>,
  values: FormValues,
): FormState {
  return { ...backendFailure(sent.status, sent.body, fields), values, seq: next(prev) };
}

const done = (locale: Locale, saved: SavedKind): never =>
  redirect(`/${locale}${propertiesHref(noPropertyFilters, { saved })}`);

/** The unit was saved but not its photos: their errors next to the photo fields. */
function photosFailed(
  prev: FormState,
  sent: Extract<Sent, { ok: false }>,
  values: FormValues,
): FormState {
  const failure = backendFailure(sent.status, sent.body, PHOTO_BACKEND_FIELDS);
  if (failure.error === "session" || failure.error === "rate_limited") {
    return { ...failure, values, seq: next(prev) };
  }
  const fieldErrors = { ...failure.fieldErrors };
  // A 400 `{ message }` of this route is about the photos: shown under the photo input.
  if (failure.message && !fieldErrors[PHOTO_FIELDS.cover] && !fieldErrors[PHOTO_FIELDS.photos]) {
    fieldErrors[PHOTO_FIELDS.photos] = { text: failure.message };
  }
  return { error: "photos", fieldErrors, values, seq: next(prev) };
}

export async function savePropertyAction(prev: FormState, form: FormData): Promise<FormState> {
  const locale = localeOf(form.get("locale"));
  const propertyId = idOf(form, "propertyId");
  const parsed = parsePropertyForm(form);
  if (!parsed.ok) return { ...parsed.state, seq: next(prev) };
  const values = Object.fromEntries(
    Object.entries(parsed.data).map(([k, v]) => [k, String(v)]),
  ) as FormValues;

  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };
  if (propertyId !== null && !isUuid(propertyId)) {
    return { error: "not_found", values, seq: next(prev) };
  }

  const sent = propertyId
    ? await sendData(
        client,
        "PUT",
        `${PROPERTIES}/update/${propertyId}`,
        propertyUpdateBody(parsed.data),
      )
    : await sendData(client, "POST", `${PROPERTIES}/add`, propertyCreateBody(parsed.data));
  if (!sent.ok) return failed(prev, sent, PROPERTY_BACKEND_FIELDS, values);
  return done(locale, propertyId ? "property_updated" : "property_created");
}

export async function saveUnitAction(prev: FormState, form: FormData): Promise<FormState> {
  const locale = localeOf(form.get("locale"));
  const propertyId = idOf(form, "propertyId");
  const unitId = idOf(form, "unitId");
  const parsed = parseUnitForm(form);
  const photos = parseUnitPhotos(form);
  const values = valuesOfUnit(form);
  if (!parsed.ok || !photos.ok) {
    return {
      error: "invalid",
      fieldErrors: {
        ...(parsed.ok ? {} : parsed.state.fieldErrors),
        ...(photos.ok ? {} : photos.errors),
      },
      values: parsed.ok
        ? values
        : { ...parsed.state.values, [PHOTO_FIELDS.remove]: values[PHOTO_FIELDS.remove] ?? [] },
      seq: next(prev),
    };
  }

  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };
  if (!propertyId || !isUuid(propertyId) || (unitId !== null && !isUuid(unitId))) {
    return { error: "not_found", values, seq: next(prev) };
  }

  // The property with every unit: a new unit must belong to the owner, and the unit number
  // must be free in it (the backend refuses a taken one too, without naming the field).
  const property = await getData(client, `${PROPERTIES}/show/${propertyId}`, "");
  if (!property.ok) {
    return {
      ...backendFailure(property.status, null, UNIT_BACKEND_FIELDS),
      values,
      seq: next(prev),
    };
  }
  if (unitNumberTaken(property.data, parsed.data.unitNumber, unitId)) {
    return {
      error: "invalid",
      fieldErrors: { unitNumber: { code: "unit_number_taken" } },
      values,
      seq: next(prev),
    };
  }

  if (unitId) {
    const sent = await sendData(
      client,
      "PUT",
      `${PROPERTIES}/updatePropertyUnit`,
      unitUpdateBody(parsed.data, unitId),
    );
    if (!sent.ok) return failed(prev, sent, UNIT_BACKEND_FIELDS, values);
    const body = unitPhotosBody(photos.data, form.get("hasCover") === "1");
    if (body) {
      const uploaded = await sendPhotos(client, unitId, body);
      if (!uploaded.ok) return photosFailed(prev, uploaded, values);
    }
    return done(locale, "unit_updated");
  }

  const sent = await sendData(
    client,
    "POST",
    `${PROPERTIES}/add`,
    unitCreateBody(parsed.data, propertyId),
  );
  if (!sent.ok) return failed(prev, sent, UNIT_BACKEND_FIELDS, values);
  const body = unitPhotosBody(photos.data, false);
  const created = createdIdsOf(sent.data).unitId;
  if (body && created && isUuid(created)) {
    const uploaded = await sendPhotos(client, created, body);
    // The unit exists now: its edit page says the photos are missing (posting again would add a
    // second unit).
    if (!uploaded.ok) redirect(`/${locale}${editUnitHref(propertyId, created)}?photos=failed`);
  }
  return done(locale, "unit_created");
}

/** Fields posted once per checked box. */
const LIST_FIELDS = new Set(["features", PHOTO_FIELDS.remove]);

/**
 * The typed unit values (text fields, features, room counters and the photos ticked for
 * removal) to fill the form again. Picked files cannot be given back to a file input.
 */
function valuesOfUnit(form: FormData): FormValues {
  const values: FormValues = { features: [], [PHOTO_FIELDS.remove]: [] };
  for (const [name, value] of form.entries()) {
    if (typeof value !== "string" || name.startsWith("$") || name === "locale") continue;
    const list = values[name];
    if (LIST_FIELDS.has(name) && Array.isArray(list)) list.push(value);
    else values[name] = value;
  }
  return values;
}
