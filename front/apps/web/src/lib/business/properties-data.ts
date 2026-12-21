import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import { isRow, num, totalOf } from "./map";
import {
  propertiesBackendQuery,
  PROPERTIES_PER_PAGE,
  type PropertiesResult,
  type PropertyFilters,
  type PropertyResult,
  type UnitLookups,
  type UnitResult,
} from "./properties";
import {
  cityNamesOf,
  propertyRowsOf,
  toPropertyDetails,
  toUnitDetails,
  toUnitLookups,
} from "./properties-map";
import { isUuid } from "./query";
import type { WizardCity, WizardLookups } from "./wizard";
import { toWizardLookups, wizardCitiesOf } from "./wizard-lookups";

/**
 * "My properties & units": read with the signed-in owner's token. Real routes only
 * (withunew-back; `business/*` need a business token and only return the owner's own rows):
 * - GET /business/property?page=&per_page=&search=&status=   complete properties, Laravel page
 * - GET /business/property/show/:id                        one property with every unit, 404
 * - GET /business/unit/show/:id                            one complete unit; 400 when it is
 *                                                          not the owner's or not complete
 * - GET /business/allFeatures                              lookups of the unit form
 * - GET /business/translatedConfig                         cities (suggestions only)
 * Writes are the server actions in ./properties-actions.ts.
 */

export const PROPERTIES = "/api/v1/business/property";
export const UNITS = "/api/v1/business/unit";
const TIMEOUT_MS = 8000;

const int = (v: unknown, fallback: number) => {
  const n = num(v);
  return n !== null && n > 0 ? n : fallback;
};

export async function getProperties(locale: Locale, f: PropertyFilters): Promise<PropertiesResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, PROPERTIES, propertiesBackendQuery(f));
  if (!result.ok || !isRow(result.data)) return { state: "error" };
  const rows = propertyRowsOf(result.data, locale);
  return {
    state: "ok",
    rows,
    total: totalOf(result.data) ?? rows.length,
    page: int(result.data.current_page, f.page),
    lastPage: int(result.data.last_page, 1),
    perPage: int(result.data.per_page, PROPERTIES_PER_PAGE),
  };
}

/** One property of the owner. Cached per request (the page and its metadata both read it). */
export const getProperty = cache(async (locale: Locale, id: string): Promise<PropertyResult> => {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${PROPERTIES}/show/${id}`, "");
  if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
  const property = isRow(result.data) ? toPropertyDetails(result.data, locale) : null;
  return property ? { state: "ok", property } : { state: "not_found" };
});

/** One unit of the owner. The backend answers 400 for a unit that is not the owner's. */
export const getUnit = cache(async (locale: Locale, id: string): Promise<UnitResult> => {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${UNITS}/show/${id}`, "");
  if (!result.ok) {
    return { state: result.status === 400 || result.status === 404 ? "not_found" : "error" };
  }
  const unit = isRow(result.data) ? toUnitDetails(result.data, locale) : null;
  return unit ? { state: "ok", unit } : { state: "not_found" };
});

/** Choices of the unit form; null when they cannot be read (the form is not shown then). */
export const getUnitLookups = cache(async (locale: Locale): Promise<UnitLookups | null> => {
  const client = await businessClient(locale);
  if (!client) return null;
  const result = await getData(client, "/api/v1/business/allFeatures", "");
  return result.ok ? toUnitLookups(result.data) : null;
});

/** Choices of the add wizard (same route, every list); null when they cannot be read. */
export const getWizardLookups = cache(async (locale: Locale): Promise<WizardLookups | null> => {
  const client = await businessClient(locale);
  if (!client) return null;
  const result = await getData(client, "/api/v1/business/allFeatures", "");
  return result.ok ? toWizardLookups(result.data) : null;
});

/** Cities with their centre, for the map search of the wizard; empty when there are none. */
export async function getWizardCities(locale: Locale): Promise<WizardCity[]> {
  const client = await businessClient(locale);
  if (!client) return [];
  const result = await getData(client, "/api/v1/business/translatedConfig", "");
  return result.ok ? wizardCitiesOf(result.data) : [];
}

/** City names to suggest in the property form; empty when there are none. */
export async function getCityNames(locale: Locale): Promise<string[]> {
  const client = await businessClient(locale);
  if (!client) return [];
  const result = await getData(client, "/api/v1/business/translatedConfig", "");
  return result.ok ? cityNamesOf(result.data) : [];
}

export type Sent = { ok: true; data: unknown } | { ok: false; status: number; body: unknown };

/** Photos take longer than JSON writes (up to 20 MB over the internal network). */
const PHOTOS_TIMEOUT_MS = 30_000;

/**
 * PUT /business/unit/updateImages/:id as multipart/form-data (unit-photos.ts builds the body;
 * openapi-fetch sends FormData as it is, with the multipart boundary).
 */
export async function sendPhotos(client: Client, unitId: string, body: FormData): Promise<Sent> {
  try {
    const { data, error, response } = await client.PUT(
      `${UNITS}/updateImages/${unitId}` as "/api/v1/business/property/updatePropertyUnit",
      { body: body as never, signal: AbortSignal.timeout(PHOTOS_TIMEOUT_MS) },
    );
    const ok: unknown = data;
    if (response.ok) return { ok: true, data: isRow(ok) ? ok.data : null };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** POST/PUT a JSON body; the envelope's `data`, or the status and error body (0: no answer). */
export async function sendData(
  client: Client,
  method: "POST" | "PUT",
  path: string,
  body: Record<string, unknown>,
): Promise<Sent> {
  try {
    // Swagger types these bodies as the DTO classes; the forms build them (properties-form.ts).
    const init = { body: body as never, signal: AbortSignal.timeout(TIMEOUT_MS) };
    const { data, error, response } =
      method === "POST"
        ? await client.POST(path as "/api/v1/business/property/add", init)
        : await client.PUT(path as "/api/v1/business/property/updatePropertyUnit", init);
    const ok: unknown = data;
    if (response.ok) return { ok: true, data: isRow(ok) ? ok.data : null };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}
