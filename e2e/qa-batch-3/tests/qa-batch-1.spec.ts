import { expect, type Page } from "@playwright/test";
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
  shownDay,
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
 * Proof of the QA batch 1 fixes (tester report 2026-12-13), in the browser against the real
 * backend, in Arabic at 1440 px (English where a text changed):
 * 1. B7   a unit edit saves without new photos (the empty file inputs are not "photos")
 * 2. B12  the admin approves a waiting unit from /properties, and it is public after it
 * 3. B13  a sales e-invoice without a product saves; the labels; the purchase invoice hint
 * 4. B16  a double click on "حفظ" creates one employee; B20 the permission tree is filled and the
 *         eye icon does not cover the password placeholder
 * 5. B14  "add booking": booked days are listed and a taken period is stopped at the dates,
 *         in Arabic, before any save
 * 6. B11  an overlapping offer is refused in Arabic
 * 7. B17  payroll takes an advance by its monthly instalment from the repayment start
 * 8. B21  the custody page's add button says "إضافة عهدة" (and "Add custody")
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

test("1. B7 unit edit saves without new photos", async ({ page }) => {
  await signInBusiness(
    page,
    OWNER_PHONE,
    `/ar/business/properties/${propertyId}/units/${unitId}/edit`,
  );
  const price = page.locator('input[name="price"]');
  await expect(price).toHaveValue("300");
  await price.fill("320");
  await snap(page, "b7-unit-edit-price-changed");
  // Neither photo input gets a new file: the cover and the 2 gallery photos stay.
  await page.locator('form button[type="submit"]').last().click();
  await page.waitForURL((url) => url.pathname === "/ar/business/properties");
  await expect(page.getByText("تم حفظ تعديلات الوحدة.")).toBeVisible();
  await snap(page, "b7-unit-saved");
  const saved = await one("SELECT price FROM prices WHERE unit_id = $1", [unitId]);
  expect(Number(saved.price)).toBe(320);
  const photos = await one(
    `SELECT u."main-image" AS main_image, (SELECT count(*) FROM images i WHERE i.imageable_id = u.id) AS gallery
     FROM units u WHERE u.id = $1`,
    [unitId],
  );
  expect(photos.main_image).toBeTruthy();
  expect(Number(photos.gallery)).toBeGreaterThanOrEqual(2);
});

test("2. B12 admin approves a waiting unit and it goes public", async ({ page }) => {
  const waiting = `وحدة بانتظار الموافقة ${STAMP}`;
  const { unit } = await unitOf(
    waiting,
    { status: "wait", accept_by_admin: null },
    `عقار جديد ${STAMP}`,
  );
  await uploadPhotos(owner.token, unit, "stay-3.webp", []);
  const before = await api("", "GET", `showUnitById/${unit}`);
  expect(before.status).not.toBe(200);

  await signInAdmin(page, "/ar/properties");
  await expect(page.getByRole("heading", { level: 1, name: "عقاراتي ووحداتي" })).toBeVisible();
  const row = page.locator(`tr[data-unit="${unit}"]`);
  await expect(row).toContainText(waiting);
  await expect(row).toContainText(`عقار جديد ${STAMP}`);
  await expect(row).toContainText("مالك الاختبار");
  await expect(row).toContainText("الرياض");
  await expect(row).toContainText(shownDay(today));
  await snap(page, "b12-admin-pending-list");

  await row.locator('[data-action="view"]').click();
  const dialog = page.locator('[data-dialog="unit"]');
  await expect(dialog).toContainText(waiting);
  await expect(dialog).toContainText("300 ر.س لليلة");
  await expect(dialog.locator("[data-photos] img")).toHaveCount(1);
  await snap(page, "b12-admin-unit-details");
  await dialog.locator('[data-action="accept"]').click();
  await expect(page.locator('[data-notice="true"]')).toHaveText(
    "تم قبول الوحدة، وأصبحت ظاهرة للضيوف.",
  );
  await expect(page.locator(`tr[data-unit="${unit}"]`)).toHaveCount(0);
  await snap(page, "b12-admin-approved");

  const saved = await one("SELECT status, accept_by_admin FROM units WHERE id = $1", [unit]);
  expect(saved).toMatchObject({ status: "active", accept_by_admin: "accepted" });
  const after = await api("", "GET", `showUnitById/${unit}`);
  expect(after.status).toBe(200);
  // The public search lists it now.
  const search = await api("", "GET", `displayActiveUnits?per_page=100&page=1`);
  const listed = (search.body?.data as { data?: Json[] } | Json[] | undefined) ?? [];
  const units = Array.isArray(listed) ? listed : (listed.data ?? []);
  expect(units.map((u) => u.id)).toContain(unit);

  // English: the same page with its own words.
  await page.goto(`${ADMIN_URL}/en/properties`);
  await expect(page.getByRole("heading", { level: 1, name: "Properties & units" })).toBeVisible();
  await snap(page, "b12-admin-list-en");
});

test("3. B13 sales e-invoice without a product saves", async ({ page }) => {
  await signInBusiness(page, OWNER_PHONE, "/ar/business/e-invoices/new");
  await expect(page.locator('label[for="supplyDate"]')).toContainText("تاريخ التوريد");
  await expect(page.locator('label[for="line.0.category"]')).toContainText("تصنيف البند");
  await expect(page.locator('label[for="line.0.product"]')).toContainText("المنتج (اختياري)");
  await expect(page.locator("[data-no-products]")).toContainText("المنتج اختياري");
  await page.locator("#type").selectOption("simplified");
  await page.locator("#customer").selectOption({ index: 1 });
  await page.locator('[id="line.0.name"]').fill("خدمة تنظيف");
  await page.locator('[id="line.0.quantity"]').fill("2");
  await page.locator('[id="line.0.unit"]').fill("مرة");
  await page.locator('[id="line.0.price"]').fill("150");
  const tax = page.locator('[id="line.0.tax"]');
  await tax.selectOption({ index: 1 });
  await page.locator('[id="line.0.category"]').fill("خدمات");
  await snap(page, "b13-einvoice-no-product");
  await page.locator("[data-create-invoice]").click();
  await page.waitForURL((url) => url.pathname === "/ar/business/e-invoices");
  const line = await one(
    `SELECT p.item_id, p.item_name, p.category_name, i."total_including_VAT" AS total
     FROM electronic_invoice_products p JOIN electronic_invoices i ON i.id = p.invoiceable_id
     WHERE i."from" = $1`,
    [owner.id],
  );
  expect(line).toMatchObject({ item_id: null, item_name: "خدمة تنظيف", category_name: "خدمات" });
  expect(Number(line.total)).toBe(345);
  await snap(page, "b13-einvoice-saved");

  await page.goto("/en/business/e-invoices/new");
  await expect(page.locator('label[for="line.0.category"]')).toContainText("Item category");
  await snap(page, "b13-einvoice-form-en");

  // Purchases keep the backend's rule (a product per line) and say so.
  await page.goto("/ar/business/accounting/purchases/new");
  await expect(page.locator("[data-no-products]")).toContainText(
    "فاتورة المشتريات تتطلب اختيار صنف من المنتجات لكل بند",
  );
  await snap(page, "b13-purchase-product-hint");
});

test("4. B16 double click saves one employee, B20 permission tree and eye icon", async ({
  page,
}) => {
  const type = (await rows("SELECT id FROM employee_types LIMIT 1"))[0];
  if (!type) await insert("employee_types", { name: "موظف" });
  await signInBusiness(page, OWNER_PHONE, "/ar/business/hr/employees");
  await page.locator('[data-add="employee"]').click();
  const dialog = page.locator('[data-dialog="employee-form"]');
  await dialog.locator("#employee-firstName").fill("نورة");
  await dialog.locator("#employee-lastName").fill(`الاختبار ${STAMP}`);
  for (let step = 2; step <= 6; step += 1) {
    await dialog.locator("[data-next]").click();
    await expect(dialog.locator("[data-step-count]")).toHaveText(`الخطوة ${step} من 6`);
  }
  await dialog.locator("#employee-dashboard").click();
  const tree = dialog.locator("[data-permissions]");
  await expect(tree.locator("[data-permissions-empty]")).toHaveCount(0);
  await expect(tree).toContainText("الموارد البشرية");
  await expect(tree).toContainText("الموظفين");
  await expect(tree).toContainText("الحجوزات");
  await expect(tree.locator('[data-permission="show_hr_employees"]')).toContainText("عرض");
  await expect(tree.locator('[data-permission="delete_hr_employees"]')).toContainText("حذف");
  // The eye sits at the end (left in Arabic) and the placeholder keeps clear of it.
  const input = await dialog.locator("#employee-password").boundingBox();
  const eye = await dialog.locator("#employee-password + button").boundingBox();
  expect(input && eye && eye.x < input.x + input.width / 2).toBe(true);
  const padding = await dialog
    .locator("#employee-password")
    .evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
  expect(padding).toBeGreaterThanOrEqual(eye?.width ?? 32);
  await snapOf(dialog, "b20-permissions-and-password");
  // No dashboard login for this one; a double click on "حفظ" must make one employee.
  await dialog.locator("#employee-dashboard").click();
  await dialog.locator("[data-save]").dblclick();
  await expect(page.locator('[data-notice="created"]')).toBeVisible();
  await page.waitForTimeout(1500);
  const made = await rows("SELECT id FROM employees WHERE user_id = $1 AND last_name = $2", [
    owner.id,
    `الاختبار ${STAMP}`,
  ]);
  expect(made).toHaveLength(1);
  await snap(page, "b16-one-employee");

  await page.goto("/en/business/hr/employees?add=1");
  const en = page.locator('[data-dialog="employee-form"]');
  if (await en.count()) {
    await en.locator("#employee-firstName").fill("Noura");
    for (let step = 2; step <= 6; step += 1) await en.locator("[data-next]").click();
    await en.locator("#employee-dashboard").click();
    await expect(en.locator("[data-permissions]")).toContainText("Human resources");
    await expect(en.locator("[data-permissions]")).toContainText("Employees");
    await snapOf(en, "b20-permissions-en");
  }
});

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

test("7. B17 payroll takes the monthly instalment from the start month", async ({ page }) => {
  const type = (await rows("SELECT id FROM employee_types LIMIT 1"))[0] as Json;
  const employee = await api(owner.token, "POST", "business/humanResourcesSection/employee/add", {
    first_name: "فهد",
    last_name: `الدوسري ${STAMP}`,
    employee_type_id: type.id,
    salary: 5900,
  });
  expect(employee.status, JSON.stringify(employee.body)).toBe(201);
  const employeeId = String((employee.body?.data as Json).id);
  const [y, m] = today.split("-").map(Number) as [number, number];
  const month = (offset: number) => {
    const index = y * 12 + (m - 1) + offset;
    return { year: Math.floor(index / 12), month: (index % 12) + 1 };
  };
  const startOf = ({ year, month: mm }: { year: number; month: number }) =>
    `${year}-${String(mm).padStart(2, "0")}-01`;
  const advance = await api(owner.token, "POST", "business/humanResourcesSection/advance", {
    employee_name: "فهد الدوسري",
    employee_id: employeeId,
    job_name: "مشرف",
    phone: mobile("8"),
    advance_amount: 1500,
    discount_amount: 500,
    date: today,
    start_date: startOf(month(1)),
    end_date: addDays(startOf(month(4)), -1),
  });
  expect(advance.status, JSON.stringify(advance.body)).toBe(201);

  await signInBusiness(page, OWNER_PHONE, "/ar/business/hr/salaries");
  const cell = (column: string) =>
    page.locator(`tr[data-row="${employeeId}"] [data-cell="${column}"]`);
  // This month: the repayment has not started, nothing is taken.
  await expect(cell("advances")).toContainText("0.00");
  await expect(cell("advances")).not.toContainText("1,500");
  await snap(page, "b17-payroll-this-month");
  const shown: number[] = [];
  for (const offset of [1, 2, 3, 4]) {
    const { year, month: mm } = month(offset);
    await page.goto(`/ar/business/hr/salaries?year=${year}&month=${mm}`);
    const text = await cell("advances").innerText();
    shown.push(Number((/\d[\d,]*(\.\d+)?/.exec(text)?.[0] ?? "").replace(/,/g, "")));
    if (offset === 1) await snap(page, "b17-payroll-first-instalment");
  }
  expect(shown).toEqual([500, 500, 500, 0]);
});

test("8. B21 custody add button", async ({ page }) => {
  await signInBusiness(page, OWNER_PHONE, "/ar/business/accounting/custody");
  await expect(page.getByRole("link", { name: "إضافة عهدة" }).first()).toBeVisible();
  await expect(page.getByText("اضافة فاتورة")).toHaveCount(0);
  await snap(page, "b21-custody-ar", false);
  await page.goto("/en/business/accounting/custody");
  await expect(page.getByRole("link", { name: "Add custody" }).first()).toBeVisible();
  await snap(page, "b21-custody-en", false);
});

export type { Page };
