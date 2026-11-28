"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient, getData } from "./data";
import { noPropertyFilters, propertiesHref, type SavedKind } from "./properties";
import { PROPERTIES, sendData, type Sent } from "./properties-data";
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
import { isUuid } from "./query";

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
  if (!parsed.ok) return { ...parsed.state, seq: next(prev) };
  const values = valuesOfUnit(form);

  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };
  if (!propertyId || !isUuid(propertyId) || (unitId !== null && !isUuid(unitId))) {
    return { error: "not_found", values, seq: next(prev) };
  }

  if (unitId) {
    const sent = await sendData(
      client,
      "PUT",
      `${PROPERTIES}/updatePropertyUnit`,
      unitUpdateBody(parsed.data, unitId),
    );
    if (!sent.ok) return failed(prev, sent, UNIT_BACKEND_FIELDS, values);
    return done(locale, "unit_updated");
  }

  // The wizard only checks that the property exists; only the owner's own may get a unit.
  const property = await getData(client, `${PROPERTIES}/show/${propertyId}`, "");
  if (!property.ok) {
    return {
      ...backendFailure(property.status, null, UNIT_BACKEND_FIELDS),
      values,
      seq: next(prev),
    };
  }
  const sent = await sendData(
    client,
    "POST",
    `${PROPERTIES}/add`,
    unitCreateBody(parsed.data, propertyId),
  );
  if (!sent.ok) return failed(prev, sent, UNIT_BACKEND_FIELDS, values);
  return done(locale, "unit_created");
}

/** The typed unit values (text fields, features and room counters) to fill the form again. */
function valuesOfUnit(form: FormData): FormValues {
  const values: FormValues = {};
  const features: string[] = [];
  for (const [name, value] of form.entries()) {
    if (typeof value !== "string" || name.startsWith("$") || name === "locale") continue;
    if (name === "features") features.push(value);
    else values[name] = value;
  }
  values.features = features;
  return values;
}
