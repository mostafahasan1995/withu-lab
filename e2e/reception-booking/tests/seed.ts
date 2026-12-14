import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  API,
  businessAccount,
  guestAccount,
  type Account,
  type Json,
  mobile,
  one,
  rows,
} from "./helpers";

/**
 * The data of the scenarios: per scenario an owner with an apartment that books on request (a
 * night price and a 30% deposit, in Jeddah, with its cover photo and a rating) and a guest. The
 * accounts come from the normal OTP logins, the photo through the owner's unit route; the lookups
 * and the unit rows straight into the database. Each scenario has its own accounts, so their API
 * budgets (60 requests a minute per account) do not add up.
 */

const PHOTOS = process.env.PHOTOS_DIR ?? path.resolve(__dirname, "../../../front/apps/web/public/mock");

export const UNIT_TITLE = "شقة سكنية كسوة ديلوكس";
export const NIGHT = 350;
export const DEPOSIT = 30;
export const RATING = 4.6;

export type Side = { owner: Account; guest: Account; unit: string };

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

let lookups: Json | null = null;

/** Owner `n` (and guest `n`) with an apartment on request, accepted by the admin and active. */
export async function side(n: number, names: { owner: string; guest: string }): Promise<Side> {
  const owner = await businessAccount(mobile(String(10 + n)));
  const guest = await guestAccount(mobile(String(50 + n)));
  await rows("UPDATE users SET username = $2 WHERE id = $1", [owner.id, names.owner]);
  await rows("UPDATE user_ordinaries SET username = $2 WHERE id = $1", [guest.id, names.guest]);
  lookups ??= {
    unit_category_id: await insert("unit_categories", { name: "شقق", description: "e2e" }),
    unit_type_id: await insert("unit_types", { name: "شقة", description: "e2e" }),
  };
  const property = await insert("properties", {
    name: "شقق كسوة",
    is_complete: true,
    user_id: owner.id,
  });
  await insert("property_locations", {
    lat: "21.5433",
    lng: "39.1728",
    city: "جدة",
    neighborhood: "حي الشاطئ",
    street: "شارع الكورنيش",
    zip_code: "23511",
    property_id: property,
  });
  const unit = await insert("units", {
    property_id: property,
    title: UNIT_TITLE,
    description: "شقة واسعة قريبة من البحر.",
    status: "active",
    accept_by_admin: "accepted",
    is_complete: true,
    reservation_status: "available",
    reservation_type: "request",
    deposit: DEPOSIT,
    num_unit: "1",
    num_person_guest: 4,
    // What the reviews give the unit (its overall rating), shown in the pay window.
    rating_details: JSON.stringify({ current_overall_rating: RATING, total_reviewers: 5 }),
    ...lookups,
  });
  await insert("prices", { price: NIGHT, type: "day", unit_id: unit });
  await upload(owner.token, unit, "stay-1.webp");
  return { owner, guest, unit };
}
