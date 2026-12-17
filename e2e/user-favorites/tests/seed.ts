import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  API,
  type Account,
  businessAccount,
  guestAccount,
  type Json,
  mobile,
  one,
  rows,
} from "./helpers";

/**
 * The data of the scenarios. The accounts come from the normal OTP logins and the unit photos
 * through the owner's photo route, as the apps do; the units straight into the database.
 *
 * - HOST (أحمد المضيف) with 5 public units (accepted, active, with a photo and a 3.8 rating):
 *   «شقة سكنية مفروشة», «فيلا الياسمين», «شاليه البحر», «استوديو العليا», «منتجع النخيل»;
 *   and 16 accepted units the host switched off («وحدة موقوفة N»): their pages open (a view is
 *   stored) but no list or the stays grid shows them.
 * - GUEST (سالم السالم): the user of the scenarios, no list at first.
 * - OTHER (ضيف آخر): another user with the list «قائمتي الخاصة».
 * - VIEWER: opens 21 stays through the API (the 21st drops the oldest).
 */

const PHOTOS = process.env.PHOTOS_DIR ?? path.resolve(__dirname, "../../../front/apps/web/public/mock");

export const GUEST_NAME = "سالم السالم";
/** [title, city, district, night price, photo] of the public units. */
export const UNITS = [
  ["شقة سكنية مفروشة", "الرياض", "العليا", 150, "stay-1.webp"],
  ["فيلا الياسمين", "الرياض", "الملقا", 450, "stay-2.webp"],
  ["شاليه البحر", "جدة", "الشاطئ", 600, "stay-3.webp"],
  ["استوديو العليا", "الرياض", "العليا", 200, "category-apartment.webp"],
  ["منتجع النخيل", "الرياض", "حطين", 800, "category-resort.webp"],
] as const;
export type UnitKey = "flat" | "villa" | "chalet" | "studio" | "resort";
const KEYS: UnitKey[] = ["flat", "villa", "chalet", "studio", "resort"];
export const TITLE: Record<UnitKey, string> = Object.fromEntries(
  KEYS.map((key, i) => [key, UNITS[i]![0]]),
) as Record<UnitKey, string>;

export type World = {
  host: Account;
  guest: Account;
  other: Account;
  viewer: Account;
  unit: Record<UnitKey, string>;
  /** The switched-off units, in the order VIEWER opens them after the 5 public ones. */
  hidden: string[];
  /** OTHER's list. */
  otherList: string;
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

export async function seed(): Promise<World> {
  const host = await businessAccount(mobile("11"));
  const guest = await guestAccount(mobile("51"));
  const other = await guestAccount(mobile("52"));
  const viewer = await guestAccount(mobile("53"));
  await rows("UPDATE users SET username = $2 WHERE id = $1", [host.id, "أحمد المضيف"]);
  await rows("UPDATE user_ordinaries SET username = $2 WHERE id = $1", [guest.id, GUEST_NAME]);
  await rows("UPDATE user_ordinaries SET username = $2 WHERE id = $1", [other.id, "ضيف آخر"]);
  await rows("UPDATE user_ordinaries SET username = $2 WHERE id = $1", [viewer.id, "زائر"]);

  const category = await insert("unit_categories", { name: "شقق", description: "e2e" });
  const unitType = await insert("unit_types", { name: "شقة", description: "e2e" });
  /** An accepted day unit of HOST in its own property, with a night price. */
  const unit = async (
    title: string,
    city: string,
    district: string,
    price: number,
    values: Json = {},
  ) => {
    const property = await insert("properties", { name: title, is_complete: true, user_id: host.id });
    await insert("property_locations", {
      lat: "24.7136",
      lng: "46.6753",
      city,
      neighborhood: district,
      street: "شارع التحلية",
      property_id: property,
    });
    const id = await insert("units", {
      property_id: property,
      title,
      description: `${title} للعائلات والأفراد.`,
      status: "active",
      accept_by_admin: "accepted",
      is_complete: true,
      furnished: true,
      reservation_type: "auto",
      reservation_status: "available",
      num_person_guest: 4,
      num_unit: "1",
      unit_category_id: category,
      unit_type_id: unitType,
      rating_details: JSON.stringify({ current_overall_rating: 3.8, total_reviewers: 4 }),
      ...values,
    });
    await insert("prices", { price, type: "day", unit_id: id });
    return id;
  };

  // The switched-off units first, so the public ones are the newest on the stays page.
  const hidden: string[] = [];
  for (let i = 1; i <= 16; i += 1) {
    hidden.push(await unit(`وحدة موقوفة ${i}`, "الرياض", "النرجس", 100 + i, { status: "inactive" }));
  }
  const unitIds = {} as Record<UnitKey, string>;
  for (const [i, [title, city, district, price, photo]] of UNITS.entries()) {
    const id = await unit(title, city, district, price);
    await upload(host.token, id, photo);
    unitIds[KEYS[i]!] = id;
  }

  // OTHER's own list (through the API), holding the villa.
  const created = await (
    await fetch(`${API}/api/v1/ordinaries/favorite-lists`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${other.token}` },
      body: JSON.stringify({ name: "قائمتي الخاصة", unit_id: unitIds.villa }),
    })
  ).json();
  const otherList = String((created as { data: { id: string } }).data.id);

  return { host, guest, other, viewer, unit: unitIds, hidden, otherList };
}
