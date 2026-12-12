import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  addDays,
  ago,
  api,
  API,
  businessToken,
  DAY,
  HOUR,
  type Json,
  localInstant,
  localToday,
  MINUTE,
  mobile,
  one,
  rows,
} from "./helpers";

/**
 * The data of the scenarios, written the way the apps write it where a route exists (OTP logins,
 * the lessor's terms, the unit photos and video) and straight into the database for the rest
 * (lookups, the unit rows, reviews, chats of the past, a booking and a blocked day).
 *
 * - `main`: an instant-booking chalet of OWNER with a night price, an hour price, weekend prices,
 *   a running 15% offer, a 30% deposit, a required and an optional service, 5 photos and a video,
 *   features of the 3 groups, main items, rules with exceptions, 5 reviews, terms with insurance
 *   and free cancellation, a blocked day, a booked stay and a booked afternoon (hours);
 *   OWNER answered 4 chats of the last 90 days: 3 within the hour, 1 after 30 hours (75%).
 * - `request`: an on-request apartment of OWNER2 with a night price only, one photo, nothing
 *   else; OWNER2 answered 2 chats only (no response rate).
 */

const PHOTOS = process.env.PHOTOS_DIR ?? path.resolve(__dirname, "../../../front/apps/web/public/mock");
const VIDEO = path.resolve(__dirname, "../fixtures/stay.webm");

export const OWNER_NAME = "أحمد عبدالله";
export const OWNER2_NAME = "سارة الشهري";
export const MAIN_TITLE = "شقة سكنية كسوة ديلوكس";
export const REQUEST_TITLE = "شقة هادئة بطلب حجز";
export const CATEGORY = "شاليهات";
export const UNIT_TYPE = "فيلا فاخرة";
export const HOSTING = "المسكن بالكامل";
export const ENTRY = "استقبال";
export const DESCRIPTION = "شاليه هادئ بإطلالة مميزة. يوفر إقامة مريحة مع مسبح خاص ومساحة مناسبة للاستمتاع بالوقت.";
export const HOUSE_RULES = "يمنع التدخين داخل الوحدة، والهدوء بعد الساعة 11 مساءً.";
export const MAIN_INFOS: [string, number][] = [
  ["غرف نوم", 4],
  ["أسرّة", 4],
  ["حمام", 2],
];
export const MAIN_ITEMS = ["حيوي", "هادئ", "لطيف"];
export const FEATURES = {
  feature: ["مطبخ حديث", "جاهزية الإنترنت عالي السرعة", "غرفة معيشة واسعة", "تكييف هواء", "مفروش"],
  safety_element: ["كاميرات مراقبة", "مبنى مقاوم للزلازل", "طفايات حريق"],
  exceptional_feature: ["تراس بانورامي", "جاكوزي", "مسبح خاص", "تشطيبات فاخرة"],
};
export const EXCEPTIONS = ["حفلات عائلية صغيرة", "حيوانات أليفة صغيرة"];
export const SERVICES = { required: ["تقديم وجبات", 300], optional: ["صالة رياضية", 150] } as const;
export const NIGHT = 350;
export const HOUR_PRICE = 40;
export const WEEKEND = { thursday: 400, friday: 450 } as const;
export const OFFER_PERCENT = 15;
export const DEPOSIT = 30;
export const INSURANCE = 500;
export const FREE_CANCEL_DAYS = 3;
export const CONDITIONS = "<p>الحفاظ على أثاث الوحدة ونظافتها.</p><p>عدم إزعاج الجيران.</p>";
export const POLICY = "<p>يسترد المبلغ كاملا عند الإلغاء قبل 3 أيام من الوصول.</p>";
export const REASONS = ["معلومات غير صحيحة", "صور مضللة"];
/** Reviews: [name, cleanliness, accuracy, check-in, communication, value, text]. */
export const REVIEWS: [string, number, number, number, number, number, string][] = [
  ["خالد العتيبي", 5, 4, 4, 5, 4, "مكان رائع ونظيف، والمضيف متعاون جدًا."],
  ["منى القحطاني", 4, 4, 3, 4, 4, "إقامة جميلة والموقع ممتاز."],
  ["فهد الدوسري", 3, 4, 4, 3, 3, "جيد بشكل عام لكن التكييف ضعيف قليلًا."],
  ["ريم الزهراني", 5, 5, 5, 5, 5, "أفضل شاليه زرته، أنصح به بشدة."],
  ["سعود المطيري", 4, 3, 4, 4, 4, "التجربة جيدة والسعر مناسب."],
];

export type Seed = {
  owner: { token: string; id: string };
  owner2: { token: string; id: string };
  main: string;
  request: string;
  services: { required: string; optional: string };
  offerTo: string;
  /** Days of the main unit's calendar. */
  days: {
    blocked: string;
    bookedFrom: string;
    /** Check-out day of the booked stay (free again). */
    bookedTo: string;
    /** A day with a booked afternoon (16:00-18:00). */
    hours: string;
  };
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

/** Photos and the video through the owner's unit route (multipart), as the apps upload them. */
async function upload(token: string, unitId: string, photos: string[], video: boolean) {
  const form = new FormData();
  const file = (full: string, type: string) =>
    new Blob([readFileSync(full)], { type });
  form.append("main-image", file(path.join(PHOTOS, photos[0]!), "image/webp"), photos[0]);
  for (const name of photos.slice(1)) {
    form.append("newImages[]", file(path.join(PHOTOS, name), "image/webp"), name);
  }
  if (video) form.append("new_video", file(VIDEO, "video/webm"), "stay.webm");
  const res = await fetch(`${API}/api/v1/business/unit/updateImages/${unitId}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}`, lang: "ar" },
    body: form,
  });
  expect(res.status, await res.clone().text()).toBe(200);
}

async function lookups() {
  const category = await insert("unit_categories", { name: CATEGORY, description: "e2e" });
  const unitType = await insert("unit_types", { name: UNIT_TYPE, description: "e2e" });
  const hosting = await insert("type_hostings", { name: HOSTING });
  const entry = await insert("entry_methods", { name: ENTRY });
  const mainInfos: [string, number][] = [];
  for (const [name, count] of MAIN_INFOS) mainInfos.push([await insert("unit_main_infos", { name }), count]);
  const items: string[] = [];
  for (const name of MAIN_ITEMS) items.push(await insert("unit_main_descriptions", { name }));
  const features: string[] = [];
  for (const [type, names] of Object.entries(FEATURES)) {
    for (const name of names) features.push(await insert("all_features", { name, type }));
  }
  const exceptions: string[] = [];
  for (const title of EXCEPTIONS) exceptions.push(await insert("exceptions", { title }));
  for (const name of REASONS) await insert("reason_complaints", { name });
  return { category, unitType, hosting, entry, mainInfos, items, features, exceptions };
}

/** A unit of `ownerId` in a new property (location in Jeddah), accepted by the admin and active. */
async function unit(ownerId: string, values: Json, city: [string, string]) {
  const property = await insert("properties", { name: String(values.title), is_complete: true, user_id: ownerId });
  await insert("property_locations", {
    lat: "21.5433",
    lng: "39.1728",
    city: city[0],
    neighborhood: city[1],
    street: "شارع الكورنيش",
    property_id: property,
  });
  return insert("units", {
    property_id: property,
    status: "active",
    accept_by_admin: "accepted",
    is_complete: true,
    reservation_status: "available",
    num_unit: "1",
    ...values,
  });
}

/** A chat of `hostId` with a new guest: the guest wrote `startedAgo` ago, the host `delay` later. */
async function chat(hostId: string, startedAgo: number, delay: number | null) {
  const guest = await insert("user_ordinaries", { username: `ضيف ${Math.round(startedAgo / MINUTE)}` });
  const chatId = await insert("chats", {});
  await insert("chat_participants", {
    chat_participant_table_id: hostId,
    chat_participant_table_type: "App\\Models\\Authentication\\User",
    chat_id: chatId,
  });
  await insert("chat_participants", {
    chat_participant_table_id: guest,
    chat_participant_table_type: "App\\Models\\Authentication\\UserOrdinary",
    chat_id: chatId,
  });
  await insert("messages", {
    chat_id: chatId,
    message: "مرحبا، هل الوحدة متاحة؟",
    chat_participant_table_id: guest,
    chat_participant_table_type: "App\\Models\\Authentication\\UserOrdinary",
    created_at: ago(startedAgo),
  });
  if (delay !== null) {
    await insert("messages", {
      chat_id: chatId,
      message: "أهلا، نعم متاحة.",
      chat_participant_table_id: hostId,
      chat_participant_table_type: "App\\Models\\Authentication\\User",
      created_at: ago(startedAgo - delay),
    });
  }
}

/** A booking that holds the unit: `[{day, hours}]` as the booking route saves it. */
async function booking(unitId: string, dayHour: { day: string; hours: string[] }[], from: Date, to: Date) {
  const reservation = await insert("reservations", { status: "accept", booking_status: "confirmed" });
  await insert("reserved_units", {
    reservation_id: reservation,
    unit_id: unitId,
    from,
    to,
    day_hour: JSON.stringify(dayHour),
  });
}

export async function seed(): Promise<Seed> {
  const owner = await businessToken(mobile("1"));
  const owner2 = await businessToken(mobile("2"));
  await rows("UPDATE users SET username = $2 WHERE id = $1", [owner.id, OWNER_NAME]);
  await rows("UPDATE users SET username = $2 WHERE id = $1", [owner2.id, OWNER2_NAME]);
  const lk = await lookups();
  const today = localToday();

  // ---- the instant chalet
  const main = await unit(
    owner.id,
    {
      title: MAIN_TITLE,
      description: DESCRIPTION,
      house_rules: HOUSE_RULES,
      unit_category_id: lk.category,
      unit_type_id: lk.unitType,
      type_hosting_id: lk.hosting,
      entry_method_id: lk.entry,
      reservation_type: "auto",
      num_person_guest: 6,
      deposit: DEPOSIT,
      access_time: "15:00",
      leaving_time: "12:00",
    },
    ["جدة", "حي الشاطئ"],
  );
  await insert("prices", { price: NIGHT, type: "day", hour_price: HOUR_PRICE, unit_id: main });
  for (const [day, price] of Object.entries(WEEKEND)) {
    await insert("price_last_weeks", { day, price, unit_id: main });
  }
  const offerTo = addDays(today, 25);
  await insert("offers", {
    name: "عرض الشتاء",
    num_usage: 20,
    remaining_usage: 0,
    status: "active",
    type_offer: "percent",
    value_offer: OFFER_PERCENT,
    from: addDays(today, -1),
    to: offerTo,
    unit_id: main,
  });
  const services = {
    required: await insert("services", {
      name: SERVICES.required[0],
      price: SERVICES.required[1],
      required: true,
      user_id: owner.id,
    }),
    optional: await insert("services", {
      name: SERVICES.optional[0],
      price: SERVICES.optional[1],
      required: false,
      user_id: owner.id,
    }),
  };
  for (const id of Object.values(services)) await insert("unit_service_pivots", { service_id: id, unit_id: main });
  for (const id of lk.features) await insert("all_feature_unit_pivots", { all_feature_id: id, unit_id: main });
  for (const [id, count] of lk.mainInfos) {
    await insert("unit_main_info_pivots", { unit_type_id: lk.unitType, unit_id: main, unit_main_info_id: id, count });
  }
  for (const id of lk.items) {
    await insert("unit_main_descreption_pivots", { unit_main_description_id: id, unit_id: main });
  }
  for (const id of lk.exceptions) await insert("exception_unit_pivots", { exception_id: id, unit_id: main });

  // Reviews (oldest first) and the unit's rating_details as the review route keeps it.
  let n = 0;
  for (const [name, ...scores] of REVIEWS) {
    const [cleanliness, accuracy, checkIn, communication, value, text] = scores as [
      number, number, number, number, number, string,
    ];
    const reviewer = await insert("user_ordinaries", { username: name });
    n += 1;
    await insert("unit_reviews", {
      unit_id: main,
      user_ordinary_id: reviewer,
      reason: text,
      rating: (cleanliness + accuracy + checkIn + communication + value) / 5,
      cleanliness,
      accuracy,
      check_in: checkIn,
      communication,
      value,
      created_at: ago((30 - n) * DAY),
    });
  }
  await rows(
    `UPDATE units SET rating_details = (
       SELECT jsonb_build_object(
         'total_reviewers', count(*),
         'current_overall_rating', round(avg(rating), 5)::float,
         'cleanliness', round(avg(cleanliness), 5)::float,
         'accuracy', round(avg(accuracy), 5)::float,
         'check_in', round(avg(check_in), 5)::float,
         'communication', round(avg(communication), 5)::float,
         'rating', round(avg(communication), 5)::float,
         'value', round(avg(value), 5)::float)
       FROM unit_reviews WHERE unit_id = $1 AND deleted_at IS NULL)
     WHERE id = $1`,
    [main],
  );

  // The lessor's terms through the terms route (it cleans the HTML).
  const terms = await api(owner.token, "POST", "business/terms", {
    insurance: true,
    insurance_value: INSURANCE,
    conditions: CONDITIONS,
    cancellation_policy: POLICY,
    number_cancellation_days: true,
    number_cancellation_days_value: FREE_CANCEL_DAYS,
  });
  expect(terms.status, JSON.stringify(terms.body)).toBeLessThan(300);

  await upload(owner.token, main, ["stay-1.webp", "stay-2.webp", "stay-3.webp", "category-villa.webp", "category-chalet.webp"], true);

  // Calendar: a blocked day, a booked stay of 2 nights, a booked afternoon.
  const days = {
    blocked: addDays(today, 6),
    bookedFrom: addDays(today, 10),
    bookedTo: addDays(today, 12),
    hours: addDays(today, 15),
  };
  await insert("blocked_dates", { unit_id: main, blocked_date: days.blocked });
  await booking(
    main,
    [
      { day: days.bookedFrom, hours: [] },
      { day: addDays(days.bookedFrom, 1), hours: [] },
    ],
    localInstant(days.bookedFrom),
    localInstant(addDays(days.bookedFrom, 1)),
  );
  await booking(
    main,
    [{ day: days.hours, hours: ["16:00", "17:00"] }],
    localInstant(days.hours, "16:00"),
    localInstant(days.hours, "17:00"),
  );

  // OWNER's chats of the last 90 days: 10 min, 40 min, 1 min (within the hour), 30 hours.
  await chat(owner.id, 20 * DAY, 10 * MINUTE);
  await chat(owner.id, 12 * DAY, 40 * MINUTE);
  await chat(owner.id, 6 * DAY, MINUTE);
  await chat(owner.id, 4 * DAY, 30 * HOUR);

  // ---- the on-request apartment: night price only, one photo, no extras
  const request = await unit(
    owner2.id,
    {
      title: REQUEST_TITLE,
      description: "شقة صغيرة قريبة من الخدمات.",
      unit_category_id: lk.category,
      unit_type_id: lk.unitType,
      reservation_type: "request",
      num_person_guest: 2,
    },
    ["الرياض", "حي العليا"],
  );
  await insert("prices", { price: 200, type: "day", unit_id: request });
  await upload(owner2.token, request, ["stay-2.webp"], false);
  await chat(owner2.id, 8 * DAY, 5 * MINUTE);
  await chat(owner2.id, 3 * DAY, 2 * HOUR);

  return { owner, owner2, main, request, services, offerTo, days };
}
