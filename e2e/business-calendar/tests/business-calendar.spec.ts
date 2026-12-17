import { expect, type Locator, type Page } from "@playwright/test";
import {
  addDays,
  api,
  businessToken,
  closeDb,
  freshBudget,
  localToday,
  mobile,
  monthTitle,
  num,
  one,
  openDb,
  ordinaryToken,
  rows,
  shiftMonth,
  signIn,
  snap,
  snapOf,
  test,
  VIDEOS,
  weekdayOf,
  type Json,
} from "./helpers";

/**
 * The business calendar ("التقويم", design business-calendar 0-6) against the real backend and
 * web app, in Arabic at 1440 px and 390 px, one English pass:
 * 1. the page: sidebar entry between الأسعار and التقييمات, unit picker, month grid with each day's
 *    price (Sunday first, other months faded, past days muted and not editable, today circled),
 *    previous / next month and "اليوم";
 * 2. settings: shortest / longest stay and the availability window saved (DB); base price saved (DB,
 *    the grid follows); a discount switched on with its percent, another edited, the first switched
 *    off (DB) and the counters "الخصومات : N" / "N مفعّل" follow;
 * 3. days: one day's price 100 (DB + cell), a day blocked (struck, blocked_dates row) and freed, a
 *    price for a range of 3 days, a range across a real booking skips the booked days;
 * 4. a booked day shows the guest and #BN, opens the booking and cannot be changed;
 * 5. the public price quote of a stay with the 100 day uses 100, the weekend and base prices for the
 *    other nights and the long-stay discount on top; a blocked day cannot be booked;
 * 6. another business can neither read nor change the calendar (API 404, page 404);
 * 7. phone width 390 px, and English.
 */

const OWNER = mobile("1");
const OTHER = mobile("2");
const GUEST_PHONE = mobile("3");
const TENANT = mobile("4");
const GUEST = "سالم السالم";
const PROPERTY = "561";
const UNIT_1 = "الوحدة 1";
const UNIT_2 = "الوحدة 2";
const PAGE = "/ar/business/calendar";

/** The discounts of the design (`long_prices`), in its order. */
const DISCOUNTS = [
  { key: "E2E_CAL_180", name: "خصم 180 يوم", days: 180 },
  { key: "E2E_CAL_PROMO", name: "العرض الترويجي للمسكن الجديد", days: 0 },
  { key: "E2E_CAL_7", name: "سعر لكل 7 أيام", days: 7 },
  { key: "E2E_CAL_14", name: "سعر لكل 14 أيام", days: 14 },
  { key: "E2E_CAL_30", name: "خصم شهري", days: 30 },
] as const;

let owner = { token: "", id: "" };
let other = { token: "", id: "" };
const ids = { property: "", unit1: "", unit2: "", booking: "", guest: "" };
const discount: Record<string, string> = {};
let bookingCode = "";

// Dates: this month (today, past days) and next month (the edits, the booking).
const TODAY = localToday();
const MONTH = TODAY.slice(0, 7);
const NEXT = shiftMonth(MONTH, 1);
const PREV = shiftMonth(MONTH, -1);
const nextDay = (n: number) => `${NEXT}-${String(n).padStart(2, "0")}`;
/** The first Wednesday of next month from its 3rd: the 100 night of the quoted stay. */
const WED = (() => {
  let d = nextDay(3);
  while (weekdayOf(d) !== "wednesday") d = addDays(d, 1);
  return d;
})();
const BLOCK_DAY = addDays(WED, 9);
const RANGE = [addDays(WED, 10), addDays(WED, 11), addDays(WED, 12)];
const BOOKED = [nextDay(24), nextDay(25)];
const AROUND_BOOKED = [nextDay(23), nextDay(26)];
const NOT_BOOKABLE = nextDay(28);

const calendar = (page: Page) => page.locator("[data-calendar]");
const cell = (page: Page, day: string) => page.locator(`[data-day="${day}"]`);
const settings = (page: Page) => page.locator("[data-settings]");
const panel = (page: Page) => page.locator("[data-night-panel]");
const editBox = (page: Page) => page.locator("[data-edit-box]");
const cellPrice = (page: Page, day: string) => cell(page, day).locator("[data-price]");

async function openMonth(page: Page, month: string | null, unit = ids.unit1) {
  await page.goto(`${PAGE}?unit=${unit}${month ? `&month=${month}` : ""}`);
  await expect(calendar(page)).toHaveAttribute("data-month", month ?? MONTH);
}

/** The edit box of a setting: type the value, حفظ, and wait for the panel to come back. */
async function saveInBox(page: Page, value: string) {
  const box = editBox(page);
  await expect(box).toBeVisible();
  const input = box.locator("#calendar-edit-value");
  await input.fill(value);
  await box.locator("[data-save]").click();
  await expect(box).toHaveCount(0);
}

const dbUnit = () =>
  one(
    "SELECT less_time_reservation, more_time_reservation, availability_window FROM units WHERE id = $1",
    [ids.unit1],
  );
const dayPrice = async (day: string) =>
  num((await rows("SELECT price FROM unit_day_prices WHERE unit_id = $1 AND date = $2", [ids.unit1, day]))[0]?.price);
const blockedRows = async (day: string) =>
  (await rows("SELECT hours FROM blocked_dates WHERE unit_id = $1 AND blocked_date = $2", [ids.unit1, day])) as Json[];
const pivot = async (key: string) =>
  num(
    (
      await rows(
        `SELECT p.price FROM long_price_unit_pivots p JOIN long_prices l ON l.id = p.long_price_id
         WHERE p.unit_id = $1 AND l.key = $2`,
        [ids.unit1, key],
      )
    )[0]?.price,
  );

async function struck(locator: Locator) {
  return locator.locator("span").first().evaluate((el) => getComputedStyle(el).textDecorationLine);
}

/** The lessor, the discounts, the property with two units, the guest and a real booking. */
async function seed() {
  owner = await businessToken(OWNER);
  other = await businessToken(OTHER);
  for (const [i, d] of DISCOUNTS.entries()) {
    await rows(
      `INSERT INTO long_prices (id, key, name, description, long_price, num_day, type, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, '', 0, $3, 'day', now() + make_interval(secs => $4), now())
       ON CONFLICT (key) DO NOTHING`,
      [d.key, d.name, d.days, i],
    );
    discount[d.key] = String((await one("SELECT id FROM long_prices WHERE key = $1", [d.key])).id);
  }
  ids.property = String(
    (
      await one(
        `INSERT INTO properties (id, name, is_complete, user_id, updated_at) VALUES (gen_random_uuid(), $1, true, $2, now()) RETURNING id`,
        [PROPERTY, owner.id],
      )
    ).id,
  );
  await rows(
    `INSERT INTO property_locations (id, lat, lng, city, street, building, neighborhood, zip_code, property_id, updated_at)
     VALUES (gen_random_uuid(), '24.7136', '46.6753', 'الرياض', 'شارع العليا', '3', 'العليا', '12251', $1, now())`,
    [ids.property],
  );
  const unit = async (title: string, minutesAgo: number) => {
    const id = String(
      (
        await one(
          `INSERT INTO units (id, property_id, title, status, reservation_type, is_complete, num_person_guest, num_unit,
             reservation_status, access_time, leaving_time, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, 'active', 'auto', true, 4, '1', 'available', '15:00', '12:00',
             now() - make_interval(mins => $3), now()) RETURNING id`,
          [ids.property, title, minutesAgo],
        )
      ).id,
    );
    await rows(`INSERT INTO prices (id, price, type, unit_id, updated_at) VALUES (gen_random_uuid(), 120, 'day', $1, now())`, [id]);
    return id;
  };
  ids.unit1 = await unit(UNIT_1, 20);
  ids.unit2 = await unit(UNIT_2, 10);

  // A real booking (reception, through the API) on two nights of next month.
  await expect
    .poll(async () => num((await one("SELECT count(*) AS n FROM account_trees WHERE user_id = $1", [owner.id])).n), {
      timeout: 30_000,
    })
    .toBeGreaterThan(1);
  await rows(
    `INSERT INTO payment_methods (id, name, updated_at)
     SELECT gen_random_uuid(), v.name, now() FROM (VALUES ('Cash'), ('Bank'), ('Network'), ('DeferredPayment')) AS v(name)
     WHERE NOT EXISTS (SELECT 1 FROM payment_methods p WHERE p.name = v.name)`,
  );
  const guest = await api(owner.token, "POST", "business/CustomerList/add", {
    username: GUEST,
    phone: GUEST_PHONE,
    identity_type: "identity",
    identity_residence: `1${String(Date.now()).slice(-9)}`,
    nationality: "سعودي",
    city: "الرياض",
    country: "السعودية",
    type: "individual",
  });
  expect(guest.status, JSON.stringify(guest.body)).toBeLessThan(300);
  ids.guest = String((guest.body?.data as { user_ordinary_id: string }).user_ordinary_id);
  const quote = await api(owner.token, "POST", "business/reservation/CalculateTheReservationPrice", {
    reservation_source: "reception",
    status: "day",
    unit_ids: [ids.unit1],
    from: BOOKED[0],
    to: addDays(BOOKED[1], 1),
  });
  expect(quote.status, JSON.stringify(quote.body)).toBe(200);
  const added = await api(owner.token, "POST", "business/reservation/add", {
    reservationPrice_id: (quote.body?.data as { reservation_price_id: string }).reservation_price_id,
    user_ordinary_id: ids.guest,
    escorts: 1,
    escorts_child: 0,
    payment_method: [],
    contract: null,
  });
  expect(added.status, JSON.stringify(added.body)).toBe(201);
  const data = added.body?.data as { id: string; unique_id: string };
  ids.booking = data.id;
  bookingCode = data.unique_id;
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await openDb();
  await seed();
});

test.afterAll(async () => {
  await closeDb();
});

test("1. the page: sidebar entry, unit picker, month grid, past days, months and today", async ({ page }) => {
  await signIn(page, OWNER, PAGE);
  await expect(calendar(page)).toHaveAttribute("data-unit", ids.unit1);
  await expect(calendar(page)).toHaveAttribute("data-month", MONTH);

  // Sidebar: "التقويم" right after the pricing group and before the reviews group.
  const sidebar = page.getByRole("navigation", { name: "قائمة مساحة المالك" }).first();
  const labels = await sidebar
    .locator(":scope > ul > li")
    .evaluateAll((items) =>
      items.map((li) => (li.querySelector("summary, a")?.textContent ?? li.textContent ?? "").trim()),
    );
  const at = labels.indexOf("التقويم");
  expect(at, labels.join(" | ")).toBeGreaterThan(0);
  expect(labels[at - 1]).toBe("الأسعار");
  expect(labels[at + 1]).toBe("التقييمات");
  await expect(sidebar.getByRole("link", { name: "التقويم" })).toHaveAttribute("aria-current", "page");

  // Header: month, the discounts counter, arrows, today, the picker (property · unit).
  await expect(page.locator("#calendar-month")).toHaveText(monthTitle(MONTH, "ar"));
  await expect(page.locator("[data-discount-count]")).toHaveText("الخصومات : 0");
  await expect(page.locator("[data-unit-name]")).toHaveText(`${PROPERTY} · ${UNIT_1}`);
  await expect(page.locator("[data-unit-picker]")).toContainText("اختر الوحدة");
  await expect(page.locator('[data-nav="today"]')).toHaveText("اليوم");

  // Grid: Sunday first, every day of the month with 120 SAR, faded days of other months.
  const head = await calendar(page).locator("[data-grid] > [aria-hidden='true']").allInnerTexts();
  expect(head.slice(0, 7)).toEqual(["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"]);
  const first = `${MONTH}-01`;
  const lead = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].indexOf(weekdayOf(first));
  await expect(calendar(page).locator('[data-state="outside"]').first()).toHaveCount(lead > 0 ? 1 : 0);
  await expect(cell(page, TODAY)).toHaveAttribute("data-state", "open");
  await expect(cellPrice(page, TODAY)).toHaveAttribute("data-price", "120");
  await expect(cell(page, TODAY)).toContainText("SAR");
  // Today: the number in a filled circle of the primary colour.
  const circle = await cell(page, TODAY)
    .locator("span")
    .first()
    .evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, radius: getComputedStyle(el).borderRadius }));
  expect(circle.bg).not.toBe("rgba(0, 0, 0, 0)");
  await snap(page, "calendar-month", false);

  // The unit picker: the second unit, then back.
  await page.locator("[data-unit-select]").selectOption(ids.unit2);
  await page.waitForURL((url) => url.searchParams.get("unit") === ids.unit2);
  await expect(page.locator("[data-unit-name]")).toHaveText(`${PROPERTY} · ${UNIT_2}`);
  await page.locator("[data-unit-select]").selectOption(ids.unit1);
  await page.waitForURL((url) => url.searchParams.get("unit") === ids.unit1);
  await expect(page.locator("[data-unit-name]")).toHaveText(`${PROPERTY} · ${UNIT_1}`);

  // Next month, previous month (all past: muted and not editable), then "اليوم".
  await page.locator('[data-nav="next"]').click();
  await expect(calendar(page)).toHaveAttribute("data-month", NEXT);
  await expect(page.locator("#calendar-month")).toHaveText(monthTitle(NEXT, "ar"));
  await page.locator('[data-nav="prev"]').click();
  await expect(calendar(page)).toHaveAttribute("data-month", MONTH);
  await page.locator('[data-nav="prev"]').click();
  await expect(calendar(page)).toHaveAttribute("data-month", PREV);
  const pastDay = `${PREV}-15`;
  await expect(cell(page, pastDay)).toHaveAttribute("data-state", "past");
  expect(await cell(page, pastDay).evaluate((el) => el.tagName)).toBe("DIV");
  await expect(calendar(page).locator('button[data-day]')).toHaveCount(0);
  await cell(page, pastDay).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(settings(page)).toBeVisible();
  await snap(page, "calendar-past-month", false);
  await page.locator('[data-nav="today"]').click();
  await expect(calendar(page)).toHaveAttribute("data-month", MONTH);
  await expect(page.locator("#calendar-month")).toHaveText(monthTitle(MONTH, "ar"));
  // Days before today in this month are past too.
  if (TODAY.slice(8) !== "01") {
    await expect(cell(page, addDays(TODAY, -1))).toHaveAttribute("data-state", "past");
  }
});

test("2. settings: nights, availability window, base price and the discounts (DB)", async ({ page }) => {
  await signIn(page, OWNER, PAGE);
  await openMonth(page, NEXT);
  const s = settings(page);
  await expect(s.locator('[data-tab="availability"]')).toHaveAttribute("aria-selected", "true");
  await expect(s.locator('[data-setting="min"]')).toContainText("اقل عدد ليالي");
  await expect(s.locator('[data-setting="min"] [data-value]')).toHaveText("-");
  await expect(s.locator('[data-setting="max"] [data-value]')).toHaveText("-");
  await expect(s.locator('[data-setting="window"] [data-value]')).toHaveText("ثلاث شهور الى الامام");
  await snapOf(s, "settings-availability");

  // Shortest stay 2 nights.
  await s.locator('[data-setting="min"]').click();
  await expect(editBox(page)).toContainText("اقل عدد ليالي");
  await expect(editBox(page).locator("[data-save]")).toHaveText("حفظ");
  await expect(editBox(page).locator("[data-cancel]")).toHaveText("إلغاء");
  await editBox(page).locator("#calendar-edit-value").fill("2");
  await snapOf(s, "settings-edit-min-nights");
  await editBox(page).locator("[data-save]").click();
  await expect(s.locator('[data-setting="min"] [data-value]')).toHaveText("2");
  expect(num((await dbUnit()).less_time_reservation)).toBe(2);

  // Longest stay: 1 is refused (not above the shortest), 10 is saved; cancel leaves it.
  await s.locator('[data-setting="max"]').click();
  await editBox(page).locator("#calendar-edit-value").fill("1");
  await editBox(page).locator("[data-save]").click();
  await expect(editBox(page).locator("[data-error]")).toHaveText("اكثر عدد ليالي يجب أن يكون أكبر من اقل عدد ليالي.");
  await saveInBox(page, "10");
  await expect(s.locator('[data-setting="max"] [data-value]')).toHaveText("10");
  expect(num((await dbUnit()).more_time_reservation)).toBe(10);
  await s.locator('[data-setting="max"]').click();
  await editBox(page).locator("#calendar-edit-value").fill("30");
  await editBox(page).locator("[data-cancel]").click();
  await expect(s.locator('[data-setting="max"] [data-value]')).toHaveText("10");
  expect(num((await dbUnit()).more_time_reservation)).toBe(10);

  // Availability window: 6 months ahead.
  await s.locator('[data-setting="window"]').click();
  await expect(editBox(page).locator("#calendar-edit-value")).toHaveValue("3");
  await saveInBox(page, "6");
  await expect(s.locator('[data-setting="window"] [data-value]')).toHaveText("6 شهور الى الامام");
  expect((await dbUnit()).availability_window).toBe("6");
  await snapOf(s, "settings-availability-saved");

  // Pricing tab: base price and the five discounts in the design's order, all off.
  await s.locator('[data-tab="pricing"]').click();
  await expect(s.locator('[data-tab="pricing"]')).toHaveAttribute("aria-selected", "true");
  await expect(s.locator('[data-setting="base"]')).toContainText("السعر الأساسي · بالليلة");
  await expect(s.locator('[data-setting="base"] [data-amount]')).toHaveAttribute("data-amount", "120");
  await expect(s.locator("[data-enabled-count]")).toHaveText("0 مفعّل");
  await expect(s).toContainText("عدّل الأسعار لتجذب ضيوفاً أكثر.");
  const cards = s.locator("[data-discount]");
  await expect(cards).toHaveCount(DISCOUNTS.length);
  for (const [i, d] of DISCOUNTS.entries()) {
    await expect(cards.nth(i)).toContainText(d.name);
    await expect(cards.nth(i)).toHaveAttribute("data-on", "false");
    await expect(cards.nth(i).locator("[data-percent]")).toHaveText("-%");
  }
  await snapOf(s, "settings-pricing");

  // "خصم 180 يوم" on at 10 %: the switch opens the edit box.
  const card180 = s.locator(`[data-discount="${discount.E2E_CAL_180}"]`);
  await card180.getByRole("switch").click();
  await expect(editBox(page)).toContainText("خصم 180 يوم");
  await editBox(page).locator("#calendar-edit-value").fill("10");
  await snapOf(s, "settings-edit-discount");
  await editBox(page).locator("[data-save]").click();
  await expect(editBox(page)).toHaveCount(0);
  await s.locator('[data-tab="pricing"]').click();
  await expect(card180).toHaveAttribute("data-on", "true");
  await expect(card180.locator("[data-percent]")).toHaveText("10%");
  expect(await pivot("E2E_CAL_180")).toBe(10);
  await expect(s.locator("[data-enabled-count]")).toHaveText("1 مفعّل");
  await expect(page.locator("[data-discount-count]")).toHaveText("الخصومات : 1");

  // "سعر لكل 7 أيام" on at 15 % from its card, then 180 days off.
  const card7 = s.locator(`[data-discount="${discount.E2E_CAL_7}"]`);
  await card7.getByRole("button", { name: "تعديل سعر لكل 7 أيام" }).click();
  await saveInBox(page, "15");
  await s.locator('[data-tab="pricing"]').click();
  await expect(card7.locator("[data-percent]")).toHaveText("15%");
  expect(await pivot("E2E_CAL_7")).toBe(15);
  await expect(page.locator("[data-discount-count]")).toHaveText("الخصومات : 2");
  await expect(s.locator("[data-enabled-count]")).toHaveText("2 مفعّل");
  await snapOf(s, "settings-pricing-two-on");
  await card180.getByRole("switch").click();
  await expect(card180).toHaveAttribute("data-on", "false");
  expect(await pivot("E2E_CAL_180")).toBeNull();
  await expect(page.locator("[data-discount-count]")).toHaveText("الخصومات : 1");
  await expect(s.locator("[data-enabled-count]")).toHaveText("1 مفعّل");
  // 7 days stays on (the quote below uses it); edit it once more from 15 to 15 via its card.
  expect(await pivot("E2E_CAL_7")).toBe(15);

  // Base price 130: saved and every base-price day of the grid follows; then back to 120.
  await s.locator('[data-setting="base"]').click();
  await expect(editBox(page)).toContainText("السعر الأساسي · بالليلة");
  await expect(editBox(page).locator("#calendar-edit-value")).toHaveValue("120");
  await saveInBox(page, "130");
  expect(num((await one("SELECT price FROM prices WHERE unit_id = $1", [ids.unit1])).price)).toBe(130);
  await expect(cellPrice(page, nextDay(15))).toHaveAttribute("data-price", "130");
  await expect(cellPrice(page, nextDay(2))).toHaveAttribute("data-price", "130");
  await snap(page, "calendar-base-price-130", false);
  await s.locator('[data-tab="pricing"]').click();
  await s.locator('[data-setting="base"]').click();
  await saveInBox(page, "120");
  expect(num((await one("SELECT price FROM prices WHERE unit_id = $1", [ids.unit1])).price)).toBe(120);
  await expect(cellPrice(page, nextDay(15))).toHaveAttribute("data-price", "120");
});

test("3. days: one day's price, block and free a day, a range of 3 days, a range across a booking", async ({ page }) => {
  await signIn(page, OWNER, PAGE);
  await openMonth(page, NEXT);

  // One night: 100.
  await cell(page, WED).click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).locator("[data-title]")).toHaveText("ليلة");
  await expect(cell(page, WED)).toHaveAttribute("data-state", "selected");
  await expect(panel(page).locator('[data-status="available"]')).toHaveAttribute("aria-pressed", "true");
  await expect(panel(page).locator('[data-status="blocked"]')).toHaveAttribute("aria-pressed", "false");
  await expect(panel(page).locator("#calendar-night-price")).toHaveValue("120");
  await panel(page).locator("#calendar-night-price").fill("100");
  await snap(page, "night-panel-price", false);
  await panel(page).locator("[data-save]").click();
  await expect.poll(() => dayPrice(WED)).toBe(100);
  await expect(cellPrice(page, WED)).toHaveAttribute("data-price", "100");
  await expect(cell(page, WED)).toHaveAttribute("data-source", "day");
  await expect(panel(page).locator("#calendar-night-price")).toHaveValue("100");
  await panel(page).locator("[data-close]").click();
  await expect(panel(page)).toHaveCount(0);
  await expect(cell(page, WED)).toContainText("100");

  // Block a night: the number is struck, a blocked_dates row; then free it.
  await cell(page, BLOCK_DAY).click();
  await panel(page).locator('[data-status="blocked"]').click();
  await expect.poll(async () => (await blockedRows(BLOCK_DAY)).length).toBe(1);
  expect((await blockedRows(BLOCK_DAY))[0]?.hours).toBeNull();
  await expect(cell(page, BLOCK_DAY)).toHaveAttribute("data-blocked", "true");
  await expect(panel(page).locator('[data-status="blocked"]')).toHaveAttribute("aria-pressed", "true");
  expect(await struck(cell(page, BLOCK_DAY))).toContain("line-through");
  await snap(page, "night-panel-blocked", false);
  await panel(page).locator('[data-status="available"]').click();
  await expect.poll(async () => (await blockedRows(BLOCK_DAY)).length).toBe(0);
  await expect(cell(page, BLOCK_DAY)).toHaveAttribute("data-blocked", "false");
  expect(await struck(cell(page, BLOCK_DAY))).not.toContain("line-through");
  await panel(page).locator("[data-close]").click();

  // A range of 3 nights: the first day, then the last day; price 90 for all three.
  await cell(page, RANGE[0]!).click();
  await cell(page, RANGE[2]!).click();
  await expect(panel(page).locator("[data-title]")).toHaveText("3 ليالي");
  for (const day of RANGE) await expect(cell(page, day)).toHaveAttribute("data-state", "selected");
  await panel(page).locator("#calendar-night-price").fill("90");
  await snap(page, "night-panel-range", false);
  await panel(page).locator("[data-save]").click();
  for (const day of RANGE) {
    await expect.poll(() => dayPrice(day)).toBe(90);
    await expect(cellPrice(page, day)).toHaveAttribute("data-price", "90");
  }
  await panel(page).locator("[data-close]").click();

  // A range across the real booking (shift+click): the booked nights are skipped and counted.
  await cell(page, AROUND_BOOKED[0]!).click();
  await cell(page, AROUND_BOOKED[1]!).click({ modifiers: ["Shift"] });
  await expect(panel(page).locator("[data-title]")).toHaveText("4 ليالي");
  await expect(panel(page).locator("[data-skipped]")).toHaveText("يومان عليهما حجز فعلي لن يتغيرا.");
  await panel(page).locator('[data-status="blocked"]').click();
  for (const day of AROUND_BOOKED) await expect.poll(async () => (await blockedRows(day)).length).toBe(1);
  for (const day of BOOKED) expect(await blockedRows(day)).toHaveLength(0);
  await snap(page, "night-panel-range-across-booking", false);
  await panel(page).locator('[data-status="available"]').click();
  for (const day of AROUND_BOOKED) await expect.poll(async () => (await blockedRows(day)).length).toBe(0);
  await panel(page).locator("[data-close]").click();
});

test("4. a booked day: guest and number, opens the booking, cannot be changed", async ({ page }) => {
  await signIn(page, OWNER, PAGE);
  await openMonth(page, NEXT);
  for (const day of BOOKED) {
    const booked = cell(page, day);
    await expect(booked).toHaveAttribute("data-state", "booked");
    await expect(booked).toHaveAttribute("data-booking", ids.booking);
    await expect(booked.locator("[data-guest]")).toHaveText(GUEST);
    await expect(booked.locator("[data-code]")).toHaveText(`#${bookingCode}`);
    expect(await booked.evaluate((el) => el.tagName)).toBe("A");
  }
  // Its own colour (not the plain card of a free day).
  const colours = await Promise.all(
    [BOOKED[0]!, AROUND_BOOKED[0]!].map((day) => cell(page, day).evaluate((el) => getComputedStyle(el).backgroundColor)),
  );
  expect(colours[0]).not.toBe(colours[1]);
  await snapOf(calendar(page), "calendar-booked-days");
  // Not editable: no panel opens; the link goes to the booking page.
  await cell(page, BOOKED[0]!).click();
  await page.waitForURL((url) => url.pathname === `/ar/business/bookings/${ids.booking}`);
  await expect(page.locator("main")).toContainText(bookingCode);
  await snap(page, "booking-opened-from-calendar", false);
  await page.goBack();
  await expect(calendar(page)).toHaveAttribute("data-month", NEXT);
  await expect(panel(page)).toHaveCount(0);
  // The API refuses nothing but skips it: a change of only the booked nights changes nothing.
  const skipped = await api(owner.token, "PUT", `business/calendar/${ids.unit1}/days`, {
    from: BOOKED[0],
    to: BOOKED[1],
    status: "blocked",
  });
  expect(skipped.status).toBe(200);
  expect(skipped.body?.data).toMatchObject({ changed: 0, skipped_booked: 2 });
  for (const day of BOOKED) expect(await blockedRows(day)).toHaveLength(0);
});

test("5. the public quote uses the day price, the weekend and base prices, the discount on top; a blocked day is not bookable", async ({
  page,
}) => {
  // A Thursday price, so the stay has a day-price night, a weekend night and base nights.
  await rows(
    `INSERT INTO price_last_weeks (id, day, price, unit_id, updated_at) VALUES (gen_random_uuid(), 'thursday', 150, $1, now())`,
    [ids.unit1],
  );
  await signIn(page, OWNER, PAGE);
  await openMonth(page, NEXT);
  const thursday = addDays(WED, 1);
  await expect(cellPrice(page, WED)).toHaveAttribute("data-price", "100");
  await expect(cell(page, WED)).toHaveAttribute("data-source", "day");
  await expect(cellPrice(page, thursday)).toHaveAttribute("data-price", "150");
  await expect(cell(page, thursday)).toHaveAttribute("data-source", "weekend");
  await expect(cell(page, addDays(WED, 2))).toHaveAttribute("data-source", "base");
  await snap(page, "calendar-day-weekend-base", false);

  // 7 nights from the Wednesday: 100 + 150 + 5 x 120 = 850, 15 % off each night ("سعر لكل 7 أيام").
  const quote = await api("", "POST", "reservation/CalculateTheReservationPrice", {
    reservation_source: "with_u",
    status: "day",
    unit_ids: [ids.unit1],
    from: WED,
    to: addDays(WED, 7),
  });
  expect(quote.status, JSON.stringify(quote.body)).toBe(200);
  const unit = (quote.body?.data as { details_unit_prices: Json[] }).details_unit_prices[0] as Json;
  const days = unit.days as Record<string, Json>;
  expect(days[WED]).toMatchObject({ beforePrice: 100, afterPrice: 85, count: 1 });
  expect(days.thursday).toMatchObject({ beforePrice: 150, afterPrice: 127.5, count: 1 });
  expect(days.friday).toMatchObject({ beforePrice: 120, afterPrice: 102, count: 1 });
  expect(days.other_days).toMatchObject({ beforePrice: 120, afterPrice: 102, count: 3 });
  expect(unit).toMatchObject({
    num_days: 7,
    long_term_offer: 15,
    total_unit_price_before: 850,
    total_unit_price_after: 722.5,
  });

  // Block a night from the page; the public calendar lists it and a tenant cannot book over it.
  await cell(page, NOT_BOOKABLE).click();
  await panel(page).locator('[data-status="blocked"]').click();
  await expect.poll(async () => (await blockedRows(NOT_BOOKABLE)).length).toBe(1);
  const overlapping = await api("", "POST", "reservation/getOverlappingDaysWithHours", { units_id: [ids.unit1] });
  expect(overlapping.status).toBe(200);
  expect(overlapping.body?.data).toEqual(
    expect.arrayContaining([expect.objectContaining({ day: NOT_BOOKABLE, is_blocked: true })]),
  );
  const tenant = await ordinaryToken(TENANT);
  const tenantQuote = await api(tenant, "POST", "ordinaries/reservation/CalculateTheReservationPrice", {
    reservation_source: "with_u",
    status: "day",
    unit_ids: [ids.unit1],
    from: addDays(NOT_BOOKABLE, -1),
    to: addDays(NOT_BOOKABLE, 1),
  });
  expect(tenantQuote.status, JSON.stringify(tenantQuote.body)).toBe(200);
  const booking = await api(tenant, "POST", "ordinaries/reservation/add", {
    reservationPrice_id: (tenantQuote.body?.data as { reservation_price_id: string }).reservation_price_id,
    escorts: 1,
    escorts_child: 0,
    received_amount_tenant: 2,
  });
  expect(booking.status, JSON.stringify(booking.body)).toBe(400);
  // QA B11 (qa-batch-1): the refusal answers in the request language (Arabic here).
  expect(booking.body?.message).toBe("الوحدات المختارة غير متاحة للحجز في هذه الفترة. اختر تواريخ أخرى.");
  expect(num((await one("SELECT count(*) AS n FROM reserved_units WHERE unit_id = $1", [ids.unit1])).n)).toBe(1);
});

test("6. another business can neither read nor change the calendar", async ({ browser }) => {
  await freshBudget();
  const month = NEXT;
  const read = await api(other.token, "GET", `business/calendar/${ids.unit1}?month=${month}`);
  expect(read.status).toBe(404);
  const write = await api(other.token, "PUT", `business/calendar/${ids.unit1}/days`, {
    from: nextDay(20),
    price: 1,
    status: "blocked",
  });
  expect(write.status).toBe(404);
  const base = await api(other.token, "PUT", `business/calendar/${ids.unit1}/base-price`, { price: 1 });
  expect(base.status).toBe(404);
  const timing = await api(other.token, "PUT", `business/unit/updateTimingData/${ids.unit1}`, {
    less_time_reservation: 9,
  });
  expect(timing.status).toBeGreaterThanOrEqual(400);
  const units = await api(other.token, "GET", "business/calendar/units");
  expect(units.body?.data).toEqual([]);
  expect(await dayPrice(nextDay(20))).toBeNull();
  expect(await blockedRows(nextDay(20))).toHaveLength(0);
  expect(num((await one("SELECT price FROM prices WHERE unit_id = $1", [ids.unit1])).price)).toBe(120);
  expect(num((await dbUnit()).less_time_reservation)).toBe(2);

  // In the browser: the other owner's calendar is empty, and this unit's page is a 404.
  const context = await browser.newContext({
    locale: "ar-SA",
    timezoneId: "Asia/Riyadh",
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: `${VIDEOS}/scenario-6-other-business`, size: { width: 1440, height: 900 } },
  });
  const theirs = await context.newPage();
  await signIn(theirs, OTHER, PAGE);
  await expect(theirs.locator('[data-calendar-state="empty"]')).toContainText("لا توجد وحدات بعد");
  await snap(theirs, "other-business-empty-calendar", false);
  const response = await theirs.goto(`${PAGE}?unit=${ids.unit1}`);
  expect(response?.status()).toBe(404);
  await snap(theirs, "other-business-404", false);
  await context.close();
});

test("7. phone width 390 px, and English", async ({ browser }) => {
  await freshBudget();
  const context = await browser.newContext({
    locale: "ar-SA",
    timezoneId: "Asia/Riyadh",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    recordVideo: { dir: `${VIDEOS}/scenario-7-phone`, size: { width: 390, height: 844 } },
  });
  const page = await context.newPage();
  await signIn(page, OWNER, PAGE);
  await openMonth(page, NEXT);
  // No page-wide horizontal scroll at 390 px.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await snap(page, "phone-calendar", true);
  await cell(page, addDays(WED, 2)).click();
  await expect(panel(page)).toBeInViewport();
  await snap(page, "phone-night-panel", false);
  await panel(page).locator("[data-close]").click();
  await settings(page).locator('[data-tab="pricing"]').click();
  await snapOf(settings(page), "phone-settings-pricing");
  await context.close();

  // English.
  const en = await browser.newContext({ locale: "en-US", timezoneId: "Asia/Riyadh", viewport: { width: 1440, height: 900 } });
  const enPage = await en.newPage();
  await signIn(enPage, OWNER, PAGE);
  await enPage.goto(`/en/business/calendar?unit=${ids.unit1}&month=${NEXT}`);
  await expect(enPage.locator("#calendar-month")).toHaveText(monthTitle(NEXT, "en"));
  await expect(enPage.locator("[data-discount-count]")).toHaveText("Discounts: 1");
  await expect(enPage.locator('[data-nav="today"]')).toHaveText("Today");
  await expect(enPage.locator('[data-setting="window"] [data-value]')).toHaveText("6 months ahead");
  await snap(enPage, "english-calendar", false);
  await en.close();
});
