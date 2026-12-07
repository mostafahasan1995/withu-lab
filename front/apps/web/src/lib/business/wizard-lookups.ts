import { isRow, num, obj, str, type Row } from "./map";
import type { Option } from "./properties";
import type { SavedService, WizardCity, WizardLookups, WizardOption } from "./wizard";

/**
 * Backend lookups -> the wizard's choices.
 * - `GET /business/allFeatures` (FeatureService.wizardLookups): `category` (stay types),
 *   `features` / `safety_element` / `exceptional` (`all_features` by type), `main_description`
 *   (vibe), `exceptions` (highlights, `title`), `long_price` (discounts), `hosting_type`,
 *   `entryMethods`, `property` (the owner's complete properties) and `services` (the owner's).
 *   Names are already in the request language when the backend has a translation.
 * - `GET /business/translatedConfig`: `cities` with their centre (map search).
 */

const list = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);

function optionsOf(value: unknown, nameField = "name"): WizardOption[] {
  return list(value).flatMap((row) => {
    const id = str(row.id);
    const name = str(row[nameField]) ?? str(row.name);
    return id && name ? [{ id, name, description: str(row.description) }] : [];
  });
}

const plain = (options: WizardOption[]): Option[] => options.map(({ id, name }) => ({ id, name }));

function servicesOf(value: unknown): SavedService[] {
  return list(value).flatMap((row) => {
    const id = str(row.id);
    if (!id) return [];
    return [
      {
        id,
        name: str(row.name) ?? "-",
        ide: Math.max(0, Math.trunc(num(row.ide) ?? 0)),
        price: num(row.price) ?? 0,
      },
    ];
  });
}

export function toWizardLookups(data: unknown): WizardLookups {
  const d = obj(data);
  return {
    properties: plain(optionsOf(d.property)),
    categories: optionsOf(d.category),
    amenities: plain(optionsOf(d.features)),
    safety: plain(optionsOf(d.safety_element)),
    exceptional: plain(optionsOf(d.exceptional)),
    mainItems: plain(optionsOf(d.main_description)),
    exceptions: plain(optionsOf(d.exceptions, "title")),
    longPrices: optionsOf(d.long_price),
    hostings: plain(optionsOf(d.hosting_type)),
    entryMethods: plain(optionsOf(d.entryMethods)),
    services: servicesOf(d.services),
  };
}

/** Cities with a usable centre (`center_latitude` / `center_longitude`). */
export function wizardCitiesOf(data: unknown): WizardCity[] {
  const seen = new Set<string>();
  return list(obj(data).cities).flatMap((row) => {
    const name = str(row.name);
    const lat = num(row.center_latitude);
    const lng = num(row.center_longitude);
    if (!name || lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return [];
    }
    if (seen.has(name)) return [];
    seen.add(name);
    return [{ name, lat, lng }];
  });
}

/**
 * The map search: `lat, lng` typed as numbers, else the first city whose name contains the
 * text (case and accents of Latin names ignored). Null when nothing matches.
 */
export function findPlace(query: string, cities: WizardCity[]): WizardCity | null {
  const text = query.trim();
  if (!text) return null;
  const coords = /^(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)$/.exec(text);
  if (coords) {
    const lat = Number(coords[1]);
    const lng = Number(coords[2]);
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { name: text, lat, lng } : null;
  }
  const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = norm(text);
  return (
    cities.find((c) => norm(c.name) === q) ?? cities.find((c) => norm(c.name).includes(q)) ?? null
  );
}
