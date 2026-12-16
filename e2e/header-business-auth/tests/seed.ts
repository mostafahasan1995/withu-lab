import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { api, API, businessToken, type Json, mobile, one, rows } from "./helpers";

/**
 * The data of the scenarios, written the way the apps write it where a route exists (OTP logins,
 * the business profile, the unit photos) and straight into the database for the rest (cities,
 * units):
 * - two cities to choose (a fresh database has none);
 * - HOST: a business account WITH a profile (the "existing business phone") that owns
 *   3 chalets and 2 apartments, accepted and active, so the categories row has something to filter;
 * - NEW / NEW_EN: phones that never signed in (the "new phone" sign-up, Arabic and English);
 * - 6 more property types (the design's chips: بيوت تاريخية، مكتب، …) so the categories row is
 *   wider than a 1440 px screen and its arrows have something to scroll.
 */

const PHOTOS = process.env.PHOTOS_DIR ?? path.resolve(__dirname, "../../../front/apps/web/public/mock");

export const HOST_PHONE = mobile("1");
export const NEW_PHONE = mobile("2");
export const NEW_PHONE_EN = mobile("3");
export const HOST_NAME = "مضيف التجربة";
export const HOST_COMPANY = "منتجع الواحة";
export const CHALETS = ["شاليه النخيل", "شاليه الموج", "شاليه الرمال"];
export const APARTMENTS = ["شقة العليا", "شقة الملقا"];
/** [English name (stored), Arabic name (the translated list the API serves for `lang: ar`)]. */
export const EXTRA_TYPES: [string, string][] = [
  ["Historic homes", "بيوت تاريخية"],
  ["Office", "مكتب"],
  ["Beachfront", "على الشاطئ"],
  ["Houseboats", "قوارب سكنية"],
  ["Cabins", "أكواخ"],
  ["Farms", "مزارع"],
];

export type Seed = {
  cities: Record<string, string>;
  /** Category ids by the seeded English name. */
  chalet: string;
  apartment: string;
  host: { token: string; id: string };
  units: Record<string, string>;
};

const uuid = async () => String((await one("SELECT gen_random_uuid() AS id")).id);

async function insert(table: string, values: Json): Promise<string> {
  const id = await uuid();
  const keys = Object.keys(values);
  const columns = ["id", ...keys.map((k) => `"${k}"`), "updated_at"];
  const params = ["$1", ...keys.map((_, i) => `$${i + 2}`), "now()"];
  await rows(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${params.join(", ")})`, [
    id,
    ...keys.map((k) => values[k]),
  ]);
  return id;
}

/** Two cities to choose; the cached translated city list must not hide them. */
async function seedCities(): Promise<Record<string, string>> {
  const ids: Record<string, string> = {};
  for (const [name, en] of [
    ["الرياض", "Riyadh"],
    ["جدة", "Jeddah"],
  ] as const) {
    const found =
      (await rows(`SELECT id FROM cities WHERE name = $1 AND deleted_at IS NULL LIMIT 1`, [name]))[0] ??
      (await one(
        `INSERT INTO cities (id, name, name_en, updated_at) VALUES (gen_random_uuid(), $1, $2, now()) RETURNING id`,
        [name, en],
      ));
    ids[name] = String(found.id);
  }
  await rows(`DELETE FROM temp_data WHERE key LIKE 'Cities.%'`);
  return ids;
}

/**
 * More property types, as an admin adds them: the row in unit_categories (English name) and its
 * Arabic name in the translated list (temp_data `UnitCategories.ar`, what the API reads for ar).
 */
async function extraTypes() {
  const cache = (await rows(`SELECT id, data FROM temp_data WHERE key = 'UnitCategories.ar'`))[0];
  const list = Array.isArray(cache?.data) ? (cache.data as Json[]) : [];
  for (const [i, [en, ar]] of EXTRA_TYPES.entries()) {
    // Seeded once per database (a retried scenario seeds again).
    if ((await rows(`SELECT 1 FROM unit_categories WHERE name = $1`, [en])).length) continue;
    const row = await one(
      `INSERT INTO unit_categories (id, name, sort_number, updated_at)
         VALUES (gen_random_uuid(), $1, $2, now()) RETURNING id, unique_id`,
      [en, 100 + i],
    );
    list.push({ id: row.id, unique_id: row.unique_id, name: ar, description: null, image: null, sort_number: 100 + i, address: false });
  }
  if (cache) await rows(`UPDATE temp_data SET data = $1::jsonb WHERE id = $2`, [JSON.stringify(list), cache.id]);
}

/** The cover photo through the owner's unit route (multipart), as the apps upload it. */
async function upload(token: string, unitId: string, photo: string) {
  const form = new FormData();
  form.append(
    "main-image",
    new Blob([readFileSync(path.join(PHOTOS, photo))], { type: "image/webp" }),
    photo,
  );
  const res = await fetch(`${API}/api/v1/business/unit/updateImages/${unitId}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}`, lang: "ar" },
    body: form,
  });
  expect(res.status, await res.clone().text()).toBe(200);
}

/** An accepted, active day unit of `ownerId` in category `categoryId`, with a night price. */
async function unit(ownerId: string, categoryId: string, title: string, price: number) {
  const property = await insert("properties", { name: title, is_complete: true, user_id: ownerId });
  await insert("property_locations", {
    lat: "24.7136",
    lng: "46.6753",
    city: "الرياض",
    neighborhood: "العليا",
    property_id: property,
  });
  const id = await insert("units", {
    property_id: property,
    unit_category_id: categoryId,
    title,
    status: "active",
    accept_by_admin: "accepted",
    is_complete: true,
    reservation_type: "auto",
    reservation_status: "available",
    num_person_guest: 4,
    num_unit: "1",
  });
  await insert("prices", { price, type: "day", unit_id: id });
  return id;
}

export async function seed(): Promise<Seed> {
  const cities = await seedCities();
  await extraTypes();
  const categories = await rows(
    `SELECT id, name FROM unit_categories WHERE name IN ('Chalet', 'Apartment')`,
  );
  const chalet = String(categories.find((c) => c.name === "Chalet")?.id ?? "");
  const apartment = String(categories.find((c) => c.name === "Apartment")?.id ?? "");
  expect(chalet && apartment, "the seed has the Chalet and Apartment categories").toBeTruthy();

  // HOST signs in once (the account is made) and saves a business profile.
  const host = await businessToken(HOST_PHONE);
  const profile = await api(host.token, "POST", "business/updateProfileBusiness", {
    username: HOST_NAME,
    company_name: HOST_COMPANY,
  });
  expect(profile.status, JSON.stringify(profile.body)).toBe(200);

  const units: Record<string, string> = {};
  const photos = ["stay-1.webp", "stay-2.webp", "stay-3.webp", "category-chalet.webp", "category-apartment.webp"];
  for (const [i, title] of [...CHALETS, ...APARTMENTS].entries()) {
    const id = await unit(host.id, i < CHALETS.length ? chalet : apartment, title, 300 + i * 50);
    await upload(host.token, id, photos[i]!);
    units[title] = id;
  }
  return { cities, chalet, apartment, host, units };
}
