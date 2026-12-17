import { expect, type Page, type Response } from "@playwright/test";
import path from "node:path";
import {
  ADMIN_URL,
  addDays,
  api,
  businessToken,
  closeDb,
  insert,
  localToday,
  mobile,
  one,
  openDb,
  rows,
  signInAdmin,
  signInBusiness,
  snap,
  snapOf,
  STAMP,
  test,
  uploadPhotos,
  type Json,
} from "./helpers";

/**
 * Proof of the QA batch 2 fixes (tester report 2026-12-13, owner-approved rules), in the browser
 * against the real backend, in Arabic at 1440 px (English where a text changed):
 * B2-1. L1-L5  sign-in: Saudi mobiles only, digits only, normalised to 9665…, one account for an
 *              older 05… row, a 60 s resend wait (web timer and backend 429), typed values kept,
 *              one message per field and case
 * B2-2. B1 B3 B4 B5 B8  add wizard: unit number required and unique in the property, ".." refused,
 *              the commission under both prices, check-in and check-out required; the backend
 *              refuses the same, in Arabic
 * B2-3. B2 B15 street and area names on the location pickers (wizard, attendance), "رياض" found,
 *              the public stays map still without names
 * B2-4. B6 B8 B9 unit and property edit: unit number field, «نوع المسكن», no unit type, Arabic
 *              rooms and amenities, number inputs at the start, rules, coordinate placeholders
 * B2-5. B10    prices list: the 7-day line only with a 7-day promotion, «خصم الإقامة 7 أيام»
 * B2-6. B19    notifications text: «التذكيرات» once, the SMS note links «تسجيل الدخول والامان»
 * B2-7. A1-A4  admin: one currency, no sideways scroll at 1280 px, distinct alerts icon, contact
 *              placeholders, terms clause title, a description under each page title
 */

const OWNER_PHONE = mobile("5");
let owner: { token: string; id: string };
let propertyId = "";
let unitId = "";
let wizardUnitId = "";
let sideUnitId = "";
let categoryId = "";
let hostingId = "";
let entryId = "";
const PROPERTY_NAME = `عقار الدفعة الثانية ${STAMP}`;
const UNIT_TITLE = `شقة الدفعة الثانية ${STAMP}`;
const PHOTOS = path.resolve(__dirname, "../../../front/apps/web/public/mock");
const today = localToday();

const idOf = async (sql: string, params: unknown[] = []) => String((await one(sql, params)).id);

test.beforeAll(async () => {
  await openDb();
  owner = await businessToken(OWNER_PHONE);
  await rows("UPDATE users SET username = $2 WHERE id = $1", [owner.id, "مالك الدفعة الثانية"]);
  // Seeded lookups (npm run seed): stay types, hosting types, entry methods, rooms, amenities.
  categoryId = await idOf("SELECT id FROM unit_categories WHERE name = 'Apartment'");
  hostingId = await idOf("SELECT id FROM type_hostings WHERE name = 'Entire place'");
  entryId = await idOf("SELECT id FROM entry_methods WHERE name = 'Reception'");
  propertyId = await insert("properties", {
    name: PROPERTY_NAME,
    is_complete: true,
    user_id: owner.id,
  });
  await insert("property_locations", {
    lat: "24.7136",
    lng: "46.6753",
    city: "الرياض",
    neighborhood: "حي النرجس",
    street: "شارع الاختبار",
    property_id: propertyId,
  });
  // As the app's wizard leaves it: no unit type, so no rooms yet.
  unitId = await insert("units", {
    property_id: propertyId,
    title: UNIT_TITLE,
    description: "وحدة لاختبار إصلاحات الدفعة الثانية.",
    is_complete: true,
    status: "active",
    accept_by_admin: "accepted",
    reservation_status: "available",
    reservation_type: "auto",
    num_unit: "101",
    num_person_guest: 4,
    deposit: 20,
    access_time: "16:00",
    leaving_time: "12:00",
    unit_category_id: categoryId,
    type_hosting_id: hostingId,
    entry_method_id: entryId,
  });
  await insert("prices", { price: 300, type: "day", unit_id: unitId });
  await uploadPhotos(owner.token, unitId, "stay-1.webp", ["stay-2.webp"]);
  // A second unit of the property: number 103, and (B10) a 7-day stay promotion of 15%.
  sideUnitId = await insert("units", {
    property_id: propertyId,
    title: `شقة العرض ${STAMP}`,
    is_complete: true,
    status: "active",
    accept_by_admin: "accepted",
    reservation_status: "available",
    reservation_type: "auto",
    num_unit: "103",
    num_person_guest: 2,
    access_time: "15:00",
    leaving_time: "11:00",
    unit_category_id: categoryId,
  });
  await insert("prices", { price: 280, type: "day", unit_id: sideUnitId });
  const week = await insert("long_prices", {
    key: `week-${STAMP}`,
    name: "خصم الأسبوع",
    description: "إقامة 7 أيام أو أكثر",
    num_day: 7,
    type: "day",
  });
  await insert("long_price_unit_pivots", { long_price_id: week, unit_id: sideUnitId, price: 15 });
  // A city with its centre, for the map search.
  const city = await rows("SELECT id FROM cities WHERE name = 'الرياض' AND deleted_at IS NULL");
  if (city.length === 0) {
    await insert("cities", {
      name: "الرياض",
      name_en: "Riyadh",
      center_latitude: "24.7136",
      center_longitude: "46.6753",
    });
  }
});

test.afterAll(closeDb);

/* ---------- B2-1: sign-in ---------- */

test("B2-1. L1-L5 sign-in: Saudi mobiles, digits only, resend wait, kept fields, messages", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/ar/login/user");
  const phone = page.locator("#phone");
  const send = page.getByRole("button", { name: "أرسل الرمز" });
  const phoneError = page.locator('[data-field-error="phone"]');

  // Empty, then letters: only the digits stay; 04… is refused before any code is sent.
  await send.click();
  await expect(phoneError).toHaveText("اكتب رقم الجوال.");
  await phone.pressSequentially("ab04-1234 5678");
  await expect(phone).toHaveValue("0412345678");
  await expect(phone).toHaveAttribute("inputmode", "numeric");
  await send.click();
  await expect(phoneError).toHaveText("اكتب رقم جوال سعودي صحيح يبدأ بـ 05 (10 أرقام).");
  // The typed phone stays after the failed send (L4).
  await expect(phone).toHaveValue("0412345678");
  await expect(page.getByText("تحقق من البيانات المدخلة")).toHaveCount(0);
  await snap(page, "l1-l2-phone-refused");
  expect(
    await rows("SELECT id FROM user_ordinaries WHERE phone IN ('0412345678', '966412345678')"),
  ).toHaveLength(0);

  // +966 5… with spaces: kept as digits, sent as 9665… (the form the app and the backend use).
  const local = `5${STAMP}2`;
  const stored = `966${local}`;
  await phone.fill("");
  await phone.pressSequentially(`+966 ${local.slice(0, 2)} ${local.slice(2)}`);
  await expect(phone).toHaveValue(stored);
  await send.click();
  await expect(page.getByText(`أرسلنا رمزًا من 4 أرقام إلى ${stored}.`)).toBeVisible();
  const resend = page.locator("[data-resend-wait]");
  await expect(resend).toBeDisabled();
  await expect(resend).toContainText("إعادة الإرسال بعد");
  await snap(page, "l3-code-sent-resend-waits");
  const accounts = await rows("SELECT phone FROM user_ordinaries WHERE phone IN ($1, $2, $3)", [
    stored,
    `0${local}`,
    local,
  ]);
  expect(accounts).toEqual([{ phone: stored }]);
  const first = await one("SELECT updated_at FROM verification_codes WHERE phone = $1", [stored]);

  // The backend refuses another code for the phone within the minute (L3), in Arabic.
  const again = await api("", "POST", "ordinaries/login", {
    phone: `0${local}`,
    type_message: "sms",
  });
  expect(again.status).toBe(429);
  expect(again.body?.message).toBe("انتظر دقيقة قبل طلب رمز جديد.");

  // A wrong code has its own message; the timer goes on.
  await page.locator("#code").fill("1111");
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await expect(page.locator('[data-login-error="invalid_credentials"]')).toHaveText(
    "رمز التحقق غير صحيح أو انتهت صلاحيته.",
  );
  await expect(resend).toBeDisabled();

  // A minute later (browser clock moved on, the backend's code made a minute older): resend works.
  await page.clock.fastForward("01:01");
  await expect(resend).toBeEnabled();
  await expect(resend).toHaveText("إعادة إرسال الرمز");
  await rows(
    "UPDATE verification_codes SET expires_at = expires_at - interval '61 seconds' WHERE phone = $1",
    [stored],
  );
  await resend.click();
  await expect(resend).toBeDisabled();
  await expect(resend).toContainText("إعادة الإرسال بعد 60");
  const second = await one("SELECT updated_at FROM verification_codes WHERE phone = $1", [stored]);
  expect(new Date(String(second.updated_at)).getTime()).toBeGreaterThan(
    new Date(String(first.updated_at)).getTime(),
  );
  await page.locator("#code").fill("0000");
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/ar/account"));

  // An account the web saved before as typed (05…) is found: one account, no second one.
  const oldLocal = `5${STAMP}3`;
  const oldId = await insert("user_ordinaries", { phone: `0${oldLocal}`, status: "active" });
  await page.context().clearCookies();
  await page.goto("/ar/login/user");
  await page.locator("#phone").pressSequentially(oldLocal);
  await page.getByRole("button", { name: "أرسل الرمز" }).click();
  await page.locator("#code").fill("0000");
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/ar/account"));
  expect(
    await rows("SELECT id FROM user_ordinaries WHERE phone IN ($1, $2, $3)", [
      `966${oldLocal}`,
      `0${oldLocal}`,
      oldLocal,
    ]),
  ).toEqual([{ id: oldId }]);

  // Email + password: one message per field; the email and the password stay after an error.
  await page.context().clearCookies();
  await page.goto("/ar/login/user?method=email");
  const submit = page.getByRole("main").getByRole("button", { name: "دخول", exact: true });
  await submit.click();
  await expect(page.locator('[data-field-error="email"]')).toHaveText("اكتب البريد الإلكتروني.");
  await expect(page.locator('[data-field-error="password"]')).toHaveText("اكتب كلمة المرور.");
  await page.locator("#email").fill("sara@");
  await page.locator("#password").fill("secret12");
  await submit.click();
  await expect(page.locator('[data-field-error="email"]')).toHaveText(
    "صيغة البريد الإلكتروني غير صحيحة.",
  );
  await expect(page.locator("#password")).toHaveValue("secret12");
  await page.locator("#email").fill(`nobody-${STAMP}@example.com`);
  await submit.click();
  await expect(page.locator('[data-login-error="invalid_credentials"]')).toHaveText(
    "بيانات الدخول غير صحيحة.",
  );
  await expect(page.locator("#email")).toHaveValue(`nobody-${STAMP}@example.com`);
  await expect(page.locator("#password")).toHaveValue("secret12");
  await snap(page, "l4-l5-email-kept-wrong-credentials");

  await page.goto("/en/login/user?method=email");
  await page.getByRole("main").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator('[data-field-error="email"]')).toHaveText("Enter your email.");
  await expect(page.locator('[data-field-error="password"]')).toHaveText("Enter your password.");
  await snap(page, "l5-email-messages-en");

  // Business sign-in takes Saudi mobiles only too.
  // (header-business-auth B03-B04 replaced this form: its own phone field and error.)
  await page.goto("/ar/login/business");
  await page.locator("#business-phone").pressSequentially("0412345678");
  await page.locator('[data-send="sms"]').click();
  await expect(page.locator('[data-auth-error="phoneInvalid"]')).toBeVisible();
});

/* ---------- B2-2: add wizard rules ---------- */

/** A saved wizard draft (localStorage, "Save and exit"): the wizard resumes it. */
function draftOf(patch: Json): Json {
  return {
    v: 1,
    step: 2,
    mode: "unit",
    propertyId,
    furnishing: "furnished",
    unitNumber: "",
    categoryId,
    guests: 2,
    features: [],
    title: `شقة المعالج ${STAMP}`,
    description: "وحدة أضيفت من معالج الإضافة.",
    lat: "",
    lng: "",
    street: "",
    building: "",
    city: "",
    neighborhood: "",
    zipCode: "",
    mainItems: [],
    exceptions: [],
    reservationType: "auto",
    dailyOn: true,
    dailyPrice: "350",
    hourlyOn: true,
    hourlyPrice: "60",
    limitBooking: false,
    minBooking: "",
    maxBooking: "",
    weekendOn: false,
    weekendMode: "same",
    weekendPrice: "",
    weekendDays: { thursday: "", friday: "", saturday: "" },
    depositOn: false,
    depositPercent: "",
    services: [],
    newServices: [],
    discounts: {},
    entryMethodId: entryId,
    hostingId,
    checkIn: "",
    checkOut: "",
    houseRules: "",
    ...patch,
  };
}

async function openWizard(page: Page, draft: Json, query = "") {
  await signInBusiness(page, OWNER_PHONE, "/ar/business/properties");
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key as string, value as string),
    [`withu.business.add-wizard.${owner.id}`, JSON.stringify(draft)],
  );
  await page.goto(`/ar/business/properties/add${query}`);
}

const nextButton = (page: Page) => page.getByRole("button", { name: "التالي" });
const stepIs = (page: Page, step: number) =>
  expect(page.locator("footer [aria-live] span.text-primary")).toHaveText(String(step));

test("B2-2. B1 B3 B4 B5 B8 wizard: unit number, letters, commission, check-in and check-out", async ({
  page,
}) => {
  await openWizard(page, draftOf({ step: 2 }));
  await stepIs(page, 2);
  const next = nextButton(page);
  // B1: no unit number, no next step.
  await expect(page.locator("#wizard-unit-number")).toHaveValue("");
  await expect(next).toBeDisabled();
  await snap(page, "b1-wizard-unit-number-required");
  await page.locator("#wizard-unit-number").fill("101");
  await expect(next).toBeEnabled();
  await next.click();
  await stepIs(page, 3);
  await next.click(); // 4 guests
  await next.click(); // 5 amenities
  await next.click(); // 6 photos
  await stepIs(page, 6);
  await page.locator("#wizard-cover").setInputFiles(path.join(PHOTOS, "stay-1.webp"));
  await page
    .locator("#wizard-gallery")
    .setInputFiles(
      ["stay-2.webp", "stay-3.webp", "city.webp", "experience-1.webp", "experience-2.webp"].map(
        (name) => path.join(PHOTOS, name),
      ),
    );
  await expect(next).toBeEnabled();
  await next.click();
  await stepIs(page, 7);
  // B5: ".." is not a name.
  const title = page.locator("#wizard-title");
  await title.fill("..");
  await expect(page.locator("#wizard-title-error")).toHaveText(
    "اكتب حرفًا واحدًا على الأقل (عربي أو إنجليزي)، لا رموزًا أو أرقامًا فقط.",
  );
  await expect(next).toBeDisabled();
  await snap(page, "b5-wizard-title-dots-refused");
  await title.fill(`شقة المعالج ${STAMP}`);
  await expect(next).toBeEnabled();
  // A unit of an existing property skips the map and the address (8, 9).
  for (let step = 10; step <= 12; step += 1) {
    await next.click();
    await stepIs(page, step);
  }
  // B3: the commission line under the daily and the hourly price.
  await expect(page.getByText("عمولة WithU: 1%")).toHaveCount(2);
  await expect(
    page.locator("#wizard-hourly").locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]"),
  ).toContainText("عمولة WithU: 1%");
  await snap(page, "b3-wizard-commission-both-prices");
  for (let step = 13; step <= 17; step += 1) {
    await next.click();
    await stepIs(page, step);
  }
  // B4: check-in and check-out are required.
  await expect(next).toBeDisabled();
  await page.locator("#wizard-checkIn").fill("15:00");
  await expect(next).toBeDisabled();
  await page.locator("#wizard-checkOut").fill("12:00");
  await expect(next).toBeEnabled();
  await snap(page, "b4-wizard-check-in-out-required");
  await next.click();
  await stepIs(page, 18);

  // B8: 101 is taken in this property: back on step 2, the message on the field.
  await page.getByRole("button", { name: "تأكيد" }).click();
  await stepIs(page, 2);
  await expect(page.locator("#wizard-unit-number-error")).toHaveText(
    "رقم الوحدة مستخدم لوحدة أخرى في نفس العقار. اختر رقمًا آخر.",
  );
  await expect(next).toBeDisabled();
  await snap(page, "b8-wizard-unit-number-taken");
  await page.locator("#wizard-unit-number").fill("102");
  await expect(next).toBeEnabled();
  for (let step = 3; step <= 18; step += 1) {
    if (step === 8 || step === 9) continue;
    await next.click();
    await stepIs(page, step);
  }
  await page.getByRole("button", { name: "تأكيد" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/business/properties", { timeout: 60_000 });
  const added = await one(
    "SELECT id, num_unit, access_time::text AS access, leaving_time::text AS leaving FROM units WHERE property_id = $1 AND title = $2",
    [propertyId, `شقة المعالج ${STAMP}`],
  );
  wizardUnitId = String(added.id);
  expect(added).toMatchObject({ num_unit: "102", access: "15:00:00", leaving: "12:00:00" });
  // The lists show the unit number next to the system code.
  const row = page.locator(`tr[data-unit="${wizardUnitId}"]`);
  await expect(row.locator('[data-unit-number="102"]')).toHaveText("وحدة رقم 102");
  await expect(page.locator(`tr[data-unit="${unitId}"] [data-unit-number="101"]`)).toBeVisible();
  await snap(page, "b8-list-unit-number-and-code");

  // The backend refuses the same, in Arabic (the app and old clients).
  const taken = await api(owner.token, "POST", "business/property/add", {
    num_step: 1,
    property_id: propertyId,
    nameUnit: "وحدة مكررة",
    num_unit: " 101 ",
  });
  expect(taken.status).toBe(400);
  expect(taken.body?.message).toBe("رقم الوحدة مستخدم لوحدة أخرى في نفس العقار. اختر رقمًا آخر.");
  const dots = await api(owner.token, "POST", "business/property/add", {
    num_step: 1,
    nameProperty: "..",
    location: { city: "..", street: "12" },
  });
  expect(dots.status).toBe(400);
  expect(String(dots.body?.message).split(" \n ")).toEqual([
    "يجب أن يحتوي اسم العقار على حرف واحد على الأقل (عربي أو إنجليزي).",
    "يجب أن يحتوي المدينة على حرف واحد على الأقل (عربي أو إنجليزي).",
    "يجب أن يحتوي الشارع على حرف واحد على الأقل (عربي أو إنجليزي).",
  ]);
  const noTimes = await api(owner.token, "POST", "business/property/add", {
    num_step: 1,
    property_id: propertyId,
    nameUnit: "وحدة بلا أوقات",
    num_unit: "103",
    is_complete_unit: 1,
  });
  expect(noTimes.status).toBe(400);
  expect(String(noTimes.body?.message).split(" \n ")).toEqual([
    "وقت الدخول مطلوب.",
    "وقت الخروج مطلوب.",
  ]);
});

/* ---------- B2-3: maps ---------- */

/** Records the glyph and RTL plugin answers the map asks for. */
function watchMapAssets(page: Page) {
  const seen = { glyphs: [] as number[], plugin: [] as number[] };
  page.on("response", (res: Response) => {
    const url = new URL(res.url());
    if (url.pathname.startsWith("/map/fonts/")) seen.glyphs.push(res.status());
    if (url.pathname === "/map/mapbox-gl-rtl-text.js") seen.plugin.push(res.status());
  });
  return seen;
}

test("B2-3. B2 B15 street and area names on the pickers, رياض found, stays map unchanged", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const seen = watchMapAssets(page);
  await openWizard(
    page,
    draftOf({ step: 8, mode: "property", propertyId: "", unitNumber: "201", city: "" }),
  );
  await stepIs(page, 8);
  const map = page.locator(".maplibregl-canvas");
  await expect(map).toBeVisible();
  // "رياض" (without the article) finds الرياض and moves the pin there.
  await page.getByRole("searchbox").fill("رياض");
  await page.getByRole("button", { name: "بحث", exact: true }).click();
  await expect(page.getByText("لم نجد هذا المكان")).toHaveCount(0);
  await expect(page.getByText("الإحداثيات:")).toBeVisible();
  await expect
    .poll(() => seen.glyphs.filter((s) => s === 200).length, { timeout: 60_000 })
    .toBeGreaterThan(0);
  await expect
    .poll(() => seen.plugin.filter((s) => s === 200).length, { timeout: 60_000 })
    .toBeGreaterThan(0);
  await page.waitForTimeout(4000);
  await snapOf(page.locator("main"), "b2-wizard-map-street-names");
  // The Arabic shaping plugin (WebAssembly) runs under the CSP.
  expect(errors.filter((e) => /wasm|WebAssembly|rtl-text/i.test(e))).toEqual([]);

  // Attendance: the same picker, with the names.
  const attendance = watchMapAssets(page);
  await page.goto("/ar/business/hr/attendance?add=1");
  await expect(page.locator(".maplibregl-canvas").first()).toBeVisible();
  await expect
    .poll(() => attendance.glyphs.filter((s) => s === 200).length, { timeout: 60_000 })
    .toBeGreaterThan(0);
  await page.waitForTimeout(4000);
  await snap(page, "b15-attendance-map-street-names");

  // The public stays map keeps its clean design: no names, no glyphs.
  const stays = watchMapAssets(page);
  await page.goto("/ar/stays?view=map");
  await expect(page.locator(".maplibregl-canvas").first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(4000);
  expect(stays.glyphs).toEqual([]);
});

/* ---------- B2-4: unit and property edit ---------- */

test("B2-4. B6 B8 B9 unit and property edit: labels, Arabic rooms, number field, rules", async ({
  page,
}) => {
  await signInBusiness(
    page,
    OWNER_PHONE,
    `/ar/business/properties/${propertyId}/units/${unitId}/edit`,
  );
  const form = page.locator("form").filter({ has: page.locator('input[name="unitNumber"]') });
  await expect(page.locator('input[name="unitNumber"]')).toHaveValue("101");
  // B9: the wizard's word for the stay type, no unit type select, Arabic rooms and amenities.
  await expect(form.getByText("نوع المسكن", { exact: false })).toBeVisible();
  await expect(form.getByText("التصنيف")).toHaveCount(0);
  await expect(form.locator('select[name="unitTypeId"]')).toHaveCount(0);
  for (const room of ["غرف النوم", "دورات المياه", "الأسرّة"]) {
    await expect(form.locator("label", { hasText: room })).toBeVisible();
  }
  await expect(form.getByText("واي فاي", { exact: true })).toBeVisible();
  await expect(form.getByText("Bedrooms")).toHaveCount(0);
  // Number inputs keep LTR digits at the start (right) of the Arabic form.
  for (const name of ["guests", "price", "deposit"]) {
    const style = await page.locator(`input[name="${name}"]`).evaluate((el) => {
      const css = getComputedStyle(el);
      return { align: css.textAlign, direction: css.direction };
    });
    // `end` of an LTR field is its right side.
    expect(style).toEqual({ align: "end", direction: "ltr" });
  }
  await snap(page, "b9-unit-edit-arabic-labels");

  // B8: the other unit of the property has 103; the message is on the field.
  await page.locator('input[name="unitNumber"]').fill("103");
  await form.locator('button[type="submit"]').last().click();
  await expect(page.locator("#field-unitNumber-error")).toHaveText(
    "رقم الوحدة مستخدم لوحدة أخرى في نفس العقار. اختر رقمًا آخر.",
  );
  await snap(page, "b8-unit-edit-number-taken");
  // B5 and B4 next to their fields (checked before the unit number).
  await page.locator('input[name="unitNumber"]').fill("101");
  await page.locator('input[name="title"]').fill("..");
  await page.locator('input[name="checkIn"]').fill("");
  await form.locator('button[type="submit"]').last().click();
  await expect(page.locator("#field-title-error")).toHaveText(
    "اكتب حرفًا واحدًا على الأقل (عربي أو إنجليزي)، لا رموزًا أو أرقامًا فقط.",
  );
  await expect(page.locator("#field-checkIn-error")).toHaveText("هذا الحقل مطلوب.");
  await snap(page, "b4-b5-unit-edit-rules");

  // Saved: the number, the name, the times and the room counts (with the unit type that has them).
  await page.locator('input[name="title"]').fill(UNIT_TITLE);
  await page.locator('input[name="checkIn"]').fill("15:30");
  const bedrooms = await idOf("SELECT id FROM unit_main_infos WHERE name = 'Bedrooms'");
  await page.locator(`input[name="room.${bedrooms}"]`).fill("2");
  await form.locator('button[type="submit"]').last().click();
  await page.waitForURL((url) => url.pathname === "/ar/business/properties");
  const saved = await one(
    "SELECT num_unit, title, access_time::text AS access, unit_type_id FROM units WHERE id = $1",
    [unitId],
  );
  expect(saved).toMatchObject({ num_unit: "101", title: UNIT_TITLE, access: "15:30:00" });
  expect(saved.unit_type_id).toBeTruthy();
  const rooms = await one("SELECT count FROM unit_main_info_pivots WHERE unit_id = $1", [unitId]);
  expect(Number(rooms.count)).toBe(2);

  await page.goto(`/en/business/properties/${propertyId}/units/${unitId}/edit`);
  await expect(page.getByText("Place type", { exact: false }).first()).toBeVisible();
  await expect(page.locator("form label", { hasText: "Bedrooms" })).toBeVisible();
  await snap(page, "b9-unit-edit-en");

  // The unit drawer: the unit number and the system code, each named.
  await page.goto(`/ar/business/properties/${propertyId}?unit=${unitId}`);
  await expect(page.locator('[data-unit-details] [data-unit-number="101"]')).toContainText(
    "رقم الوحدة: 101",
  );
  await snap(page, "b8-unit-details-number");

  // B6 and B5 on the property form.
  await page.goto(`/ar/business/properties/${propertyId}/edit`);
  await expect(page.locator('input[name="lat"]')).toHaveAttribute("placeholder", "مثال: 24.7136");
  await expect(page.locator('input[name="lng"]')).toHaveAttribute("placeholder", "مثال: 46.6753");
  await page.locator('input[name="name"]').fill("..");
  await page.locator('input[name="lat"]').fill("");
  await page.locator('input[name="lng"]').fill("");
  await page.locator('form button[type="submit"]').last().click();
  await expect(page.locator("#field-name-error")).toHaveText(
    "اكتب حرفًا واحدًا على الأقل (عربي أو إنجليزي)، لا رموزًا أو أرقامًا فقط.",
  );
  await snap(page, "b5-b6-property-form");
});

/* ---------- B2-5: prices list ---------- */

test("B2-5. B10 prices list: 7-day line only with a 7-day promotion, as a stay discount", async ({
  page,
}) => {
  await signInBusiness(page, OWNER_PHONE, "/ar/business/pricing/prices");
  await page.getByRole("button", { name: `عرض أسعار وحدات ${PROPERTY_NAME}` }).click();
  const plain = page.locator(`[data-price-unit="${unitId}"]`);
  const promo = page.locator(`[data-price-unit="${sideUnitId}"]`);
  await expect(plain).toBeVisible();
  await expect(plain.locator('[data-price-line="week"]')).toHaveCount(0);
  await expect(plain).not.toContainText("7 أيام");
  await expect(promo).toContainText("خصم الإقامة 7 أيام :");
  await expect(promo.locator('[data-price-line="week"]')).toHaveText("15%");
  await snap(page, "b10-prices-7-day-discount");
  await page.goto("/en/business/pricing/prices");
  await page.getByRole("button", { name: `Show the unit prices of ${PROPERTY_NAME}` }).click();
  await expect(page.locator(`[data-price-unit="${sideUnitId}"]`)).toContainText(
    "7-day stay discount:",
  );
  await snap(page, "b10-prices-en");
});

/* ---------- B2-6: notifications ---------- */

test("B2-6. B19 notifications text", async ({ page }) => {
  await signInBusiness(page, OWNER_PHONE, "/ar/business/settings/notifications");
  const info = page.locator("section[aria-labelledby='notifications-title']");
  await expect(info).toContainText("نشاط الحساب");
  expect((await info.innerText()).split("التذكيرات").length - 1).toBe(1);
  await expect(info).not.toContainText("المعلومات الشخصية");
  await expect(info.locator('[role="switch"], input[type="checkbox"]')).toHaveCount(0);
  const link = info.getByRole("link", { name: "تسجيل الدخول والامان" });
  await expect(link).toBeVisible();
  await snap(page, "b19-notifications-ar");
  await link.click();
  await page.waitForURL((url) => url.pathname === "/ar/business/settings/security");
  await page.goto("/en/business/settings/notifications");
  await expect(page.getByRole("link", { name: "Login and security" })).toBeVisible();
  await snap(page, "b19-notifications-en");
});

/* ---------- B2-7: admin ---------- */

test("B2-7. A1-A4 admin: currency, table width, icons, placeholders, terms title, descriptions", async ({
  page,
}) => {
  // A booking with a long guest name, so the latest bookings table has rows.
  const customer = await api(owner.token, "POST", "business/CustomerList/add", {
    username: "ضيف باسم طويل جدًا لاختبار عرض الجدول في لوحة التحكم",
    identity_residence: "1234567891",
    identity_type: "identity",
    nationality: "SA",
    phone: mobile("8"),
    city: "الرياض",
    country: "SA",
    type: "individual",
  });
  expect(customer.status, JSON.stringify(customer.body)).toBe(201);
  const from = addDays(today, 30);
  const quote = await api(
    owner.token,
    "POST",
    "business/reservation/CalculateTheReservationPrice",
    {
      reservation_source: "reception",
      status: "day",
      unit_ids: [unitId],
      from,
      to: addDays(today, 32),
    },
  );
  expect(quote.status, JSON.stringify(quote.body)).toBe(200);
  const added = await api(owner.token, "POST", "business/reservation/add", {
    reservationPrice_id: (quote.body?.data as Json).reservation_price_id,
    user_ordinary_id: String((customer.body?.data as Json).user_ordinary_id),
    escorts: 1,
    escorts_child: 0,
    payment_method: [],
  });
  expect(added.status, JSON.stringify(added.body)).toBe(201);

  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAdmin(page, "/ar");
  const main = page.locator("main");
  await expect(main.locator('[data-stat="revenue"], [data-stat]').first()).toBeVisible();
  // A1: one currency format.
  await expect(main).toContainText("ر.س");
  expect(await main.innerText()).not.toContain("SAR");
  // A1: the latest bookings table fits at 1280 px (no sideways scroll).
  const table = main.locator("table").first();
  await expect(table).toBeVisible();
  const box = await table.evaluate((el) => {
    const scroller = el.parentElement as HTMLElement;
    return { scroll: scroller.scrollWidth, client: scroller.clientWidth };
  });
  expect(box.scroll).toBeLessThanOrEqual(box.client);
  // A1: notifications and alerts have different icons.
  const icon = (label: string) =>
    page.locator(`header button[aria-label="${label}"] svg`).first().innerHTML();
  expect(await icon("الإشعارات")).not.toBe(await icon("التنبيهات"));
  await snap(page, "a1-admin-dashboard-1280");
  await page.goto(`${ADMIN_URL}/en`);
  await expect(page.locator("main")).toContainText("SAR");
  expect(await page.locator("main").innerText()).not.toContain("ر.س");
  await snap(page, "a1-admin-dashboard-en");

  // A2: every contact field has a placeholder; A4: a description under the title, not the title.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${ADMIN_URL}/ar/settings/contact-us`);
  for (const id of [
    "hero-title",
    "hero-description",
    "hero-badge",
    "info-email",
    "info-phone",
    "info-workingHours",
  ]) {
    await expect(page.locator(`#${id}`)).toHaveAttribute("placeholder", /.+/);
  }
  const header = page.locator("main header").first();
  await expect(header.locator("h1")).toHaveText("تواصل معنا");
  await expect(header.locator("p")).toHaveText(
    "نص صفحة تواصل معنا وبيانات التواصل التي يراها الزوار.",
  );
  await snap(page, "a2-a4-contact-placeholders");

  // A3: the terms page's own clause title.
  await page.goto(`${ADMIN_URL}/ar/settings/terms`);
  await expect(page.locator("#items-title")).toHaveText("بنود الشروط والأحكام");
  await expect(page.locator("main header p").first()).not.toHaveText("الشروط والاحكام");
  await snap(page, "a3-a4-terms-title");
  await page.goto(`${ADMIN_URL}/ar/settings/privacy`);
  await expect(page.locator("#items-title")).toHaveText("بنود السياسة");
  await page.goto(`${ADMIN_URL}/ar/settings/banners`);
  await expect(page.locator("main header p").first()).toHaveText(
    "صور البنرات التي تظهر في الصفحة الرئيسية للموقع وروابطها.",
  );
  await snap(page, "a4-banners-description");
});
