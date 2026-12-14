import { expect } from "@playwright/test";
import {
  addDays,
  api,
  businessToken,
  closeDb,
  insert,
  localToday,
  mobile,
  openDb,
  rows,
  shownDay,
  signInBusiness,
  snap,
  STAMP,
  test,
  uploadPhotos,
  type Json,
} from "./qa-helpers";

/**
 * QA batch 1 (tester report 2026-12-13), the add-booking scenarios again on the reception booking
 * v2 branch (copied from the lab qa-batch-3 run, e2e/qa-batch-3/tests/qa-batch-1.spec.ts), in the
 * browser against the real backend, in Arabic at 1440 px:
 * 5. B14  "add booking": booked days are listed and a taken period is stopped at the dates,
 *         in Arabic, before any save
 * 6. B11  an overlapping offer is refused in Arabic
 */

const OWNER_PHONE = mobile("1");
let owner: { token: string; id: string };
let customerId = "";
let propertyId = "";
let unitId = "";
const UNIT_TITLE = `شقة الاختبار ${STAMP}`;
const PROPERTY_NAME = `عقار الاختبار ${STAMP}`;
const today = localToday();

/** A property of the owner with one unit (status / approval as given); the unit id. */
async function unitOf(title: string, values: Json, property = PROPERTY_NAME) {
  const lookups = {
    unit_category_id: await insert("unit_categories", { name: "شقق", description: "e2e" }),
    unit_type_id: await insert("unit_types", { name: "شقة", description: "e2e" }),
  };
  const prop = await insert("properties", { name: property, is_complete: true, user_id: owner.id });
  await insert("property_locations", {
    lat: "24.7136",
    lng: "46.6753",
    city: "الرياض",
    neighborhood: "حي الياسمين",
    street: "شارع الاختبار",
    property_id: prop,
  });
  const unit = await insert("units", {
    property_id: prop,
    title,
    description: "وحدة لاختبار إصلاحات الدفعة الأولى.",
    is_complete: true,
    reservation_status: "available",
    reservation_type: "auto",
    num_unit: "101",
    num_person_guest: 4,
    // A complete unit has its check-in and check-out times (QA batch 2, B4).
    access_time: "16:00",
    leaving_time: "12:00",
    deposit: 20,
    ...lookups,
    ...values,
  });
  await insert("prices", { price: 300, type: "day", unit_id: unit });
  return { unit, property: prop };
}

test.beforeAll(async () => {
  await openDb();
  owner = await businessToken(OWNER_PHONE);
  await rows("UPDATE users SET username = $2 WHERE id = $1", [owner.id, "مالك الاختبار"]);
  const made = await unitOf(UNIT_TITLE, { status: "active", accept_by_admin: "accepted" });
  unitId = made.unit;
  propertyId = made.property;
  await uploadPhotos(owner.token, unitId, "stay-1.webp", ["stay-2.webp", "stay-3.webp"]);
  const customer = await api(owner.token, "POST", "business/CustomerList/add", {
    username: "عميل الاختبار",
    identity_residence: "1234567890",
    identity_type: "identity",
    nationality: "SA",
    phone: mobile("7"),
    city: "الرياض",
    country: "SA",
    type: "individual",
  });
  expect(customer.status, JSON.stringify(customer.body)).toBe(201);
  customerId = String((customer.body?.data as Json).user_ordinary_id);
});

test.afterAll(closeDb);


test("5. B14 add booking stops a taken period at the dates", async ({ page }) => {
  // An existing desk booking: nights +20 and +21.
  const from = addDays(today, 20);
  const quote = await api(
    owner.token,
    "POST",
    "business/reservation/CalculateTheReservationPrice",
    {
      reservation_source: "reception",
      status: "day",
      unit_ids: [unitId],
      from,
      to: addDays(today, 22),
    },
  );
  expect(quote.status, JSON.stringify(quote.body)).toBe(200);
  const added = await api(owner.token, "POST", "business/reservation/add", {
    reservationPrice_id: (quote.body?.data as Json).reservation_price_id,
    user_ordinary_id: customerId,
    escorts: 1,
    escorts_child: 0,
    payment_method: [],
  });
  expect(added.status, JSON.stringify(added.body)).toBe(201);

  await signInBusiness(page, OWNER_PHONE, "/ar/business/bookings/new");
  await page.locator("#booking-property-id").selectOption(propertyId);
  await page.locator(`[data-unit="${unitId}"] input[type="checkbox"]`).check();
  const booked = page.locator("[data-booked-days]");
  await expect(booked).toContainText(`${shownDay(from)} - ${shownDay(addDays(today, 21))}`);
  // Overlapping dates: stopped at once, in Arabic, before any save.
  await page.locator("#booking-from").fill(addDays(today, 19));
  await page.locator("#booking-to").fill(addDays(today, 21));
  const problem = page.locator("[data-period-problem]");
  await expect(problem).toHaveText(
    `الوحدات المحددة محجوزة أو مغلقة في: ${shownDay(from)}. اختر تواريخ أخرى.`,
  );
  await page.locator("[data-next]").click();
  await expect(page.locator('[data-step="booking"]')).toBeVisible();
  await snap(page, "b14-booking-taken-dates");
  // The backend's quote refuses it too, in Arabic (the message the form shows when it asks).
  const refused = await api(
    owner.token,
    "POST",
    "business/reservation/CalculateTheReservationPrice",
    {
      reservation_source: "reception",
      status: "day",
      unit_ids: [unitId],
      from: addDays(today, 19),
      to: addDays(today, 21),
    },
  );
  expect(refused.status).toBe(400);
  expect(refused.body?.message).toBe(
    "الوحدات المختارة غير متاحة للحجز في هذه الفترة. اختر تواريخ أخرى.",
  );
  // Back to back is free: arriving on the check-out day.
  await page.locator("#booking-from").fill(addDays(today, 22));
  await page.locator("#booking-to").fill(addDays(today, 24));
  await expect(problem).toHaveCount(0);
  await snap(page, "b14-booking-free-dates");
});

test("6. B11 overlapping offer is refused in Arabic", async ({ page }) => {
  const first = await api(owner.token, "POST", "business/PriceInterfaceSection/addOffer", {
    name: "عرض أول",
    num_usage: 5,
    type_offer: "percent",
    value_offer: 10,
    from: addDays(today, 40),
    to: addDays(today, 45),
    unit_id: unitId,
  });
  expect(first.status, JSON.stringify(first.body)).toBeLessThan(300);
  await signInBusiness(page, OWNER_PHONE, "/ar/business/pricing/offers");
  await page.locator('[data-add="offers"]').click();
  await page.locator("#promo-name").fill("عرض متداخل");
  await page.locator("#promo-usage").fill("3");
  await page.locator("#promo-unitId").selectOption(unitId);
  await page.locator("#promo-from").fill(addDays(today, 43));
  await page.locator("#promo-to").fill(addDays(today, 50));
  await page.locator("#promo-type").selectOption("percent");
  await page.locator("#promo-value").fill("15");
  await page.locator("[data-save-promo]").click();
  await expect(
    page.getByText("تواريخ العرض تتعارض مع عرض آخر لنفس الوحدة. اختر فترة أخرى."),
  ).toBeVisible();
  await snap(page, "b11-offer-overlap-arabic");
  const offers = await rows("SELECT id FROM offers WHERE unit_id = $1", [unitId]);
  expect(offers).toHaveLength(1);
});

