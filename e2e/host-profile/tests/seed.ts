import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ago, api, API, businessToken, DAY, type Json, MINUTE, mobile, one, rows } from "./helpers";

/**
 * The data of the scenarios, written the way the apps write it where a route exists (OTP logins,
 * the host's profile with photo, about and private data, the unit photos, a deactivated account)
 * and straight into the database for the rest (units, reviews about the hosts, chats of the past).
 *
 * - HOST (محمد أحمد): photo, about, private data; 3 accepted active units, 1 active unit an admin
 *   never accepted, 1 accepted unit the host switched off; 7 reviews by guests with private data;
 *   3 chats answered within the hour (response time «يرد خلال ساعة»).
 * - NEW_HOST (سارة الشهري): a new host with 8 accepted active units (5 «شقة …», 3 «فيلا …»),
 *   no photo, no about, no reviews, no chats.
 * - GONE: a host with one accepted active unit who deactivated the account.
 */

const PHOTOS = process.env.PHOTOS_DIR ?? path.resolve(__dirname, "../../../front/apps/web/public/mock");
const STAMP = String(Date.now()).slice(-6);
const digits = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");

export const HOST_NAME = "محمد أحمد";
export const NEW_HOST_NAME = "سارة الشهري";
export const ABOUT = "نستقبلكم منذ 2015، ونرحب بكم في منتجع أريج.";
/** The host's 3 public units: [title, city, district, night price]. */
export const HOST_UNITS: [string, string, string, number][] = [
  ["شقة سكنية مفروشة", "الرياض", "العليا", 150],
  ["فيلا الياسمين", "الرياض", "الملقا", 450],
  ["شاليه البحر", "جدة", "الشاطئ", 600],
];
export const UNACCEPTED_TITLE = "شقة بانتظار موافقة الإدارة";
export const INACTIVE_TITLE = "استراحة موقوفة مؤقتاً";
/** The new host's units: 5 apartments and 3 villas (one page holds 6). */
export const NEW_HOST_UNITS = [
  "شقة الروضة",
  "شقة النخيل",
  "شقة الواحة",
  "شقة المروج",
  "شقة الربيع",
  "فيلا الريم",
  "فيلا السدرة",
  "فيلا الغدير",
];
/** Reviews about HOST, oldest first: [guest, rating, comment]. */
export const REVIEWS: [string, number, string][] = [
  ["خالد العتيبي", 5, "مضيف متعاون جداً."],
  ["منى القحطاني", 4, "تواصل سريع وواضح."],
  ["فهد الدوسري", 2, "تأخر في تسليم المفاتيح."],
  ["ريم الزهراني", 5, "أفضل مضيف تعاملت معه."],
  ["سعود المطيري", 4, "تجربة جيدة."],
  ["نورة السبيعي", 3, "جيد بشكل عام."],
  ["عبدالله الحربي", 4, "تعامل راقٍ."],
];

export type Seed = {
  host: { token: string; id: string };
  newHost: { token: string; id: string };
  gone: { token: string; id: string };
  /** HOST's 3 public units, in HOST_UNITS order. */
  hostUnits: string[];
  unaccepted: string;
  inactive: string;
  newHostUnits: string[];
  goneUnit: string;
  /** Private values of HOST and of the reviewers, none of which may reach a public answer. */
  secrets: string[];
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

const file = (name: string) =>
  new Blob([readFileSync(path.join(PHOTOS, name))], { type: "image/webp" });

/** The cover photo through the owner's unit route (multipart), as the apps upload it. */
async function upload(token: string, unitId: string, photo: string) {
  const form = new FormData();
  form.append("main-image", file(photo), photo);
  const res = await fetch(`${API}/api/v1/business/unit/updateImages/${unitId}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}`, lang: "ar" },
    body: form,
  });
  expect(res.status, await res.clone().text()).toBe(200);
}

/** An accepted, active day unit of `ownerId` in its own property, with a night price. */
async function unit(
  ownerId: string,
  title: string,
  [city, district]: [string, string],
  price: number,
  values: Json = {},
) {
  const property = await insert("properties", { name: title, is_complete: true, user_id: ownerId });
  await insert("property_locations", {
    lat: "24.7136",
    lng: "46.6753",
    city,
    neighborhood: district,
    property_id: property,
  });
  const id = await insert("units", {
    property_id: property,
    title,
    status: "active",
    accept_by_admin: "accepted",
    is_complete: true,
    reservation_type: "auto",
    reservation_status: "available",
    num_person_guest: 4,
    num_unit: "1",
    ...values,
  });
  await insert("prices", { price, type: "day", unit_id: id });
  return id;
}

/** A chat of `hostId` with a new guest: the guest wrote `startedAgo` ago, the host `delay` later. */
async function chat(hostId: string, startedAgo: number, delay: number) {
  const guest = await insert("user_ordinaries", { username: `ضيف ${Math.round(startedAgo / MINUTE)}` });
  const chatId = await insert("chats", {});
  for (const [participant, type] of [
    [hostId, "App\\Models\\Authentication\\User"],
    [guest, "App\\Models\\Authentication\\UserOrdinary"],
  ]) {
    await insert("chat_participants", {
      chat_participant_table_id: participant,
      chat_participant_table_type: type,
      chat_id: chatId,
    });
  }
  await insert("messages", {
    chat_id: chatId,
    message: "مرحبا، هل الوحدة متاحة؟",
    chat_participant_table_id: guest,
    chat_participant_table_type: "App\\Models\\Authentication\\UserOrdinary",
    created_at: ago(startedAgo),
  });
  await insert("messages", {
    chat_id: chatId,
    message: "أهلا، نعم متاحة.",
    chat_participant_table_id: hostId,
    chat_participant_table_type: "App\\Models\\Authentication\\User",
    created_at: ago(startedAgo - delay),
  });
}

export async function seed(): Promise<Seed> {
  const host = await businessToken(mobile("1"));
  const newHost = await businessToken(mobile("2"));
  const gone = await businessToken(mobile("3"));

  // HOST's profile through the profile route: name, about, photo and the private data.
  const privateData = {
    email: `host-${STAMP}${digits(4)}@private-test.example`,
    identity_residence: `1${digits(9)}`,
    tax_number: `3${digits(14)}`,
    commercial_registration_no: `CR${digits(10)}`,
    national_address_street: `شارع-خاص-${digits(6)}`,
    national_address_postal_code: digits(5),
    national_address_building_num: digits(4),
  };
  const form = new FormData();
  form.append("username", HOST_NAME);
  form.append("about", ABOUT);
  for (const [key, value] of Object.entries(privateData)) form.append(key, value);
  form.append("image", file("category-resort.webp"), "host.webp");
  const profile = await fetch(`${API}/api/v1/business/updateProfileBusiness`, {
    method: "POST",
    headers: { authorization: `Bearer ${host.token}`, lang: "ar" },
    body: form,
  });
  expect(profile.status, await profile.clone().text()).toBe(200);
  const named = await api(newHost.token, "POST", "business/updateProfileBusiness", {
    username: NEW_HOST_NAME,
  });
  expect(named.status, JSON.stringify(named.body)).toBe(200);
  const hostPhone = String((await one("SELECT phone FROM users WHERE id = $1", [host.id])).phone);

  // HOST's units: 3 public, 1 never accepted (switched on before the admin decided), 1 switched off.
  const photos = ["stay-1.webp", "stay-2.webp", "stay-3.webp"];
  const hostUnits: string[] = [];
  for (const [i, [title, city, district, price]] of HOST_UNITS.entries()) {
    const id = await unit(host.id, title, [city, district], price, {
      rating_details: JSON.stringify({ total_reviewers: 3 + i, current_overall_rating: 4.5 - i * 0.3 }),
    });
    await upload(host.token, id, photos[i]!);
    hostUnits.push(id);
  }
  const unaccepted = await unit(host.id, UNACCEPTED_TITLE, ["الرياض", "العليا"], 200, {
    accept_by_admin: null,
  });
  const inactive = await unit(host.id, INACTIVE_TITLE, ["الرياض", "العليا"], 250, {
    status: "inactive",
  });

  // Reviews about HOST by guests with private data, one day apart (the last is the newest).
  const secrets = [hostPhone, ...Object.values(privateData)];
  for (const [i, [name, rating, reason]] of REVIEWS.entries()) {
    const guest = {
      email: `guest-${STAMP}-${i}@private-test.example`,
      phone: `05${digits(8)}`,
      password: `$2a$04$private-hash-${digits(12)}`,
      identity_residence: `2${digits(9)}`,
      full_address: `عنوان-خاص-${digits(6)}`,
    };
    secrets.push(...Object.values(guest));
    const reviewer = await insert("user_ordinaries", { username: name, ...guest });
    await insert("business_reviews", {
      user_id: host.id,
      user_ordinary_id: reviewer,
      rating,
      reason,
      created_at: ago((REVIEWS.length - i) * DAY),
    });
  }

  // HOST answered 3 chats of the last 90 days within the hour.
  await chat(host.id, 20 * DAY, 10 * MINUTE);
  await chat(host.id, 9 * DAY, 25 * MINUTE);
  await chat(host.id, 2 * DAY, 3 * MINUTE);

  // NEW_HOST: 8 public units (2 pages of 6), nothing else.
  const newHostUnits: string[] = [];
  for (const [i, title] of NEW_HOST_UNITS.entries()) {
    const id = await unit(newHost.id, title, ["جدة", "الروضة"], 300 + i * 25);
    await upload(newHost.token, id, ["category-apartment.webp", "category-villa.webp", "category-chalet.webp"][i % 3]!);
    newHostUnits.push(id);
  }

  // GONE: one public unit, then the host deactivates the account (the app's route).
  const goneUnit = await unit(gone.id, "شقة مضيف غادر", ["الدمام", "الشاطئ"], 180);
  const stopped = await api(gone.token, "DELETE", "business/stopAccount");
  expect(stopped.status, JSON.stringify(stopped.body)).toBe(200);

  return { host, newHost, gone, hostUnits, unaccepted, inactive, newHostUnits, goneUnit, secrets };
}
