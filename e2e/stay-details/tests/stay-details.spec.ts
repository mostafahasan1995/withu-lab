import { expect, type Locator, type Page } from "@playwright/test";
import path from "node:path";
import {
  addDays,
  amountOf,
  api,
  closeDb,
  type Json,
  localToday,
  mobile,
  num,
  one,
  openDb,
  ordinaryToken,
  rows,
  signInUser,
  snap,
  snapOf,
  test,
  VIDEOS,
} from "./helpers";
import {
  CONDITIONS,
  DEPOSIT,
  ENTRY,
  EXCEPTIONS,
  FEATURES,
  FREE_CANCEL_DAYS,
  HOUR_PRICE,
  HOUSE_RULES,
  INSURANCE,
  MAIN_INFOS,
  MAIN_ITEMS,
  MAIN_TITLE,
  NIGHT,
  OFFER_PERCENT,
  OWNER_NAME,
  REASONS,
  REQUEST_TITLE,
  REVIEWS,
  seed,
  SERVICES,
  type Seed,
} from "./seed";

/**
 * The public stay details page (designs "STAYS DETAILS" 1-3) against the real backend and web app,
 * in Arabic at 1440 px (and 390 px), one English pass:
 * 1. a guest sees every section with the seeded data, equal to GET /showUnitById: header, gallery
 *    (counter, all photos, the video plays through /media/video), overview and counts, description,
 *    main items, the 3 facility groups, rules + exceptions, times + entry method, price + offer +
 *    deposit, services, rating with the 5 criteria, map, reviews paged 4 by 4, the host with the
 *    response line "معدل الاستجابة 75% · يرد خلال ساعة", terms (insurance, free cancellation);
 * 2. day quote: blocked and booked days are struck and cannot be picked, a stay cannot run over a
 *    booked night; dates + guests + an optional service -> every line of the box equals the API
 *    quote; unticking the service quotes again;
 * 3. hour mode (the unit has an hour price): booked hours cannot be picked, the end hours stop at
 *    the first booked hour, the hour quote equals the API;
 * 4. "حجز" as a guest -> user sign-in (OTP 0000) -> the checkout URL with the choice; signed in:
 *    favourite on and off (database), "حجز" straight to the checkout URL, report the listing
 *    (database), write to the host (database: a chat about this unit);
 * 5. an on-request unit of a host with 2 chats only: "طلب حجز", no toggle, no response line, and
 *    the sections without data are hidden; an unknown id is "not available";
 * 6. phone width (bottom bar) and English.
 */

let s: Seed;
let guestPhone = "";
const here = (id: string, locale = "ar") => `/${locale}/stays/${id}`;
const box = (page: Page) => page.locator("[data-booking-box]");
const section = (page: Page, name: string) => page.locator(`[data-section="${name}"]`);

/** GET /showUnitById/:id `data` (Arabic). */
async function shown(id: string): Promise<Json> {
  const res = await api("", "GET", `showUnitById/${id}`);
  expect(res.status).toBe(200);
  return res.body?.data as Json;
}

/** The quote the API gives for the same choice (anonymous, as the page asks). */
async function apiQuote(body: Json): Promise<Json> {
  const res = await api("", "POST", "reservation/CalculateTheReservationPrice", {
    reservation_source: "with_u",
    unit_ids: [s.main],
    ...body,
  });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body?.data as Json;
}

/** Opens the calendar of the box and clicks a day (it may be in the second month shown). */
async function pickDay(page: Page, day: string) {
  const calendar = page.locator("[data-stay-calendar]");
  if (!(await calendar.isVisible())) await box(page).locator("[data-date-field]").first().click();
  await calendar.locator(`[data-day="${day}"]`).click();
}

/** The amount a quote line shows (`1,548.36 SAR`, `-180 SAR`). */
const amountIn = async (locator: Locator) => amountOf(await locator.locator("[data-money]").innerText());

/** Every line of the box equals the API quote (amounts as data and as shown). */
async function expectQuote(page: Page, quote: Json) {
  const unit = (quote.details_unit_prices as Json[])[0]!;
  const lines = box(page).locator("[data-quote] [data-quote-line]");
  const groups = unit.days
    ? Object.values(unit.days as Record<string, Json>).map((g) => num(g.total_price_before))
    : [num(unit.total_unit_price_before)];
  const services = (unit.services as Json[]).map((x) => num(x.price));
  const kinds = await lines.evaluateAll((els) => els.map((el) => el.getAttribute("data-quote-line")));
  const amounts = await lines.evaluateAll((els) => els.map((el) => Number(el.getAttribute("data-amount"))));
  const rent = amounts.filter((_, i) => kinds[i] === "nights" || kinds[i] === "hours");
  expect(rent.sort()).toEqual(groups.sort());
  expect(amounts.filter((_, i) => kinds[i] === "service").sort()).toEqual(services.sort());
  const line = (name: string) => box(page).locator(`[data-quote] [data-quote-line="${name}"]`);
  if (num(unit.discount_amount)! > 0) {
    expect(await amountIn(line("discount"))).toBe(-num(unit.discount_amount)!);
  } else {
    await expect(line("discount")).toHaveCount(0);
  }
  expect(await amountIn(line("fee"))).toBe(num(quote.tenant_commission_amount));
  expect(await amountIn(line("vat"))).toBe(num(quote.state_tax_amount));
  expect(await amountIn(line("total"))).toBe(num(quote.final_price));
  expect(await amountIn(line("now"))).toBe(num(quote.partial_amount));
  expect(await amountIn(line("later"))).toBe(num(quote.balance));
  // The total is the price + WithU fee + VAT: the refundable insurance is not in it.
  expect(num(quote.insurance)).toBe(INSURANCE);
  const sum = num(quote.total_price)! + num(quote.tenant_commission_amount)! + num(quote.state_tax_amount)!;
  expect(Math.abs(sum - num(quote.final_price)!)).toBeLessThan(0.02);
}

test.beforeAll(async () => {
  await openDb();
  s = await seed();
  guestPhone = mobile("5");
  // The guest account exists before the browser signs in with it.
  await ordinaryToken(guestPhone);
});

test.afterAll(async () => {
  await closeDb();
});

test("1. a guest sees every section of the stay with the seeded data", async ({ page }) => {
  const data = await shown(s.main);
  const owner = (data.property as Json).user as Json;
  expect(owner).toMatchObject({ response_rate: 75, response_time: "within_hour" });
  await page.goto(here(s.main));

  // Header
  await expect(page.locator("[data-stay-title]")).toHaveText(MAIN_TITLE);
  await expect(page.getByText("تفاصيل الإقامة / WITHU STAYS")).toBeVisible();
  await expect(page.locator("[data-stay-place]")).toHaveText("جدة · حي الشاطئ");
  await expect(page.locator("[data-stay-kinds]")).toContainText("شاليهات");
  await expect(page.locator("[data-stay-kinds]")).toContainText("فيلا فاخرة");
  await expect(page.locator("[data-stay-kinds]")).toContainText("المسكن بالكامل");
  await expect(page.locator("[data-favourite]")).toHaveText("حفظ");
  await snap(page, "ar-1440-top", false);

  // Gallery: 5 photos, counter, arrows, all photos, the video through the same origin.
  const counter = page.locator("[data-photo-counter]");
  await expect(counter).toHaveText("1 / 5");
  await page.getByRole("button", { name: "الصورة التالية" }).click();
  await expect(counter).toHaveText("2 / 5");
  await page.getByRole("button", { name: "الصورة السابقة" }).click();
  await expect(counter).toHaveText("1 / 5");
  await page.getByRole("button", { name: "عرض الصور" }).click();
  const photos = page.locator('[data-media-dialog="photos"]');
  await expect(photos.locator("img")).toHaveCount(5);
  await expect
    .poll(() => photos.locator("img").evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0)))
    .toBe(true);
  await snapOf(photos, "ar-all-photos");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "عرض الفيديو" }).click();
  const video = page.locator('[data-media-dialog="video"] video');
  const src = await video.getAttribute("src");
  expect(src).toMatch(/^\/media\/video\/images\/PropertySection\/Unit\/videos\/.+\.webm$/);
  const served = await page.request.get(src!, { headers: { Range: "bytes=0-99" } });
  expect([200, 206]).toContain(served.status());
  expect(served.headers()["content-type"]).toBe("video/webm");
  await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).readyState)).toBeGreaterThan(0);
  await snapOf(page.locator('[data-media-dialog="video"]'), "ar-video");
  await page.keyboard.press("Escape");

  // Overview: hosting + type, instant badge, capacity, counts.
  const overview = section(page, "overview");
  await expect(overview).toContainText("المسكن بالكامل");
  await expect(overview).toContainText("فيلا فاخرة");
  await expect(overview.locator('[data-badge="booking"]')).toHaveText("حجز فوري");
  await expect(overview.locator('[data-badge="capacity"]')).toHaveText("حتى 6 ضيوف");
  for (const [name, count] of MAIN_INFOS) {
    await expect(overview.locator(`[data-count-card="${name}"]`)).toContainText(String(count));
  }
  await expect(overview.locator('[data-count-card="guests"]')).toContainText("6");

  // Description, main items, facilities, rules.
  await expect(section(page, "description")).toContainText(String(data.description));
  for (const item of MAIN_ITEMS) await expect(section(page, "main-items")).toContainText(item);
  const groupOf = { feature: "features", safety_element: "safety", exceptional_feature: "exceptional" };
  for (const [type, names] of Object.entries(FEATURES)) {
    const group = section(page, "facilities").locator(`[data-facility-group="${groupOf[type as keyof typeof groupOf]}"] li`);
    await expect(group).toHaveText(names);
  }
  await expect(section(page, "rules").locator("[data-house-rules]")).toHaveText(HOUSE_RULES);
  await expect(section(page, "rules").locator('[data-chips="exceptions"] li')).toHaveText(EXCEPTIONS);

  // Times, entry method, price, offer, deposit.
  await expect(page.locator('[data-info="check-in"]')).toContainText("3:00 م");
  await expect(page.locator('[data-info="check-out"]')).toContainText("12:00 م");
  await expect(page.locator('[data-info="entry"]')).toContainText(ENTRY);
  expect(amountOf(await page.locator('[data-price="night"]').innerText())).toBe(NIGHT);
  expect(amountOf(await page.locator('[data-price="hour"]').innerText())).toBe(HOUR_PRICE);
  const offer = data.current_offer as Json;
  const offerTo = new Intl.DateTimeFormat("ar-u-nu-latn", { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${String(offer.to)}T00:00:00Z`),
  );
  await expect(page.locator('[data-info="offer"]')).toContainText(`خصم ${OFFER_PERCENT}% حتى ${offerTo}`);
  await expect(page.locator('[data-info="deposit"]')).toContainText(`${DEPOSIT}%`);
  await expect(page.locator('[data-info="deal"]')).toHaveCount(0);

  // Services
  await expect(section(page, "services").locator('[data-services="required"]')).toContainText(SERVICES.required[0]);
  await expect(section(page, "services").locator('[data-services="optional"]')).toContainText(SERVICES.optional[0]);
  await snap(page, "ar-1440-details", true);

  // Rating = rating_details of the API, one decimal.
  const rating = data.rating_details as Json;
  const one1 = (v: unknown) => Number(v).toFixed(1);
  await expect(page.locator("[data-rating-overall]")).toHaveText(one1(rating.current_overall_rating));
  for (const [key, api] of [
    ["accuracy", "accuracy"],
    ["checkIn", "check_in"],
    ["communication", "communication"],
    ["cleanliness", "cleanliness"],
    ["value", "value"],
  ]) {
    await expect(page.locator(`[data-rating="${key}"] [data-rating-value]`)).toHaveText(one1(rating[api!]));
  }
  await expect(page.locator("[data-map-place]")).toHaveText("جدة - حي الشاطئ");

  // Reviews: newest first, 4 per page.
  const reviews = section(page, "reviews").locator("[data-review]");
  await expect(reviews).toHaveCount(4);
  const newest = [...REVIEWS].reverse().map((r) => r[0]);
  await expect(reviews.locator("[data-review-name]")).toHaveText(newest.slice(0, 4));
  await snapOf(section(page, "reviews"), "ar-reviews-page-1");
  await page.getByRole("button", { name: "التقييمات التالية" }).click();
  await expect(reviews).toHaveCount(1);
  await expect(reviews.locator("[data-review-name]")).toHaveText(newest.slice(4));
  await page.getByRole("button", { name: "التقييمات السابقة" }).click();
  await expect(reviews).toHaveCount(4);

  // Host with the response line from the API.
  await expect(page.locator("[data-host-name]")).toHaveText(OWNER_NAME);
  await expect(page.locator("[data-response-line]")).toHaveText("معدل الاستجابة 75% · يرد خلال ساعة");
  await snapOf(section(page, "host"), "ar-host-response-rate");

  // Terms: conditions, insurance amount (not in the total), policy, free cancellation.
  await expect(page.locator('[data-terms="conditions"]')).toContainText("الحفاظ على أثاث الوحدة ونظافتها.");
  expect(CONDITIONS).toContain("عدم إزعاج الجيران.");
  await expect(page.locator('[data-terms="insurance"]')).toContainText(`${INSURANCE} SAR`);
  await expect(page.locator('[data-terms="policy"]')).toContainText("يسترد المبلغ كاملا");
  await expect(page.locator('[data-terms="free-cancellation"]')).toContainText(`قبل ${FREE_CANCEL_DAYS} أيام`);

  // Booking box before any choice.
  await expect(box(page).locator("[data-box-price]")).toHaveAttribute("data-box-price", String(NIGHT));
  await expect(box(page).locator('[data-mode-button="day"]')).toHaveAttribute("aria-checked", "true");
  await expect(box(page).locator("[data-book]")).toHaveText("حجز");
  await snap(page, "ar-1440-full", true);
});

test("2. day quote: booked days are off, every line equals the API quote", async ({ page }) => {
  await page.goto(here(s.main));
  await box(page).locator('[data-date-field="check-in"]').click();
  const calendar = page.locator("[data-stay-calendar]");
  // The blocked day and both booked nights are struck and cannot be clicked.
  for (const day of [s.days.blocked, s.days.bookedFrom, addDays(s.days.bookedFrom, 1)]) {
    const cell = calendar.locator(`[data-day="${day}"]`);
    await expect(cell).toBeDisabled();
    await expect(cell).toHaveAttribute("data-blocked", "true");
  }
  // The check-out day of the booking is free; the day with booked hours is taken for a night.
  await expect(calendar.locator(`[data-day="${s.days.bookedTo}"]`)).toBeEnabled();
  await expect(calendar.locator(`[data-day="${s.days.hours}"]`)).toBeDisabled();
  await snapOf(calendar, "ar-calendar-booked-days");

  // Check in on a day before the booked stay: the stay can end on its first night, not after.
  const from = addDays(s.days.bookedFrom, -3);
  await pickDay(page, from);
  await expect(calendar.locator(`[data-day="${s.days.bookedFrom}"]`)).toBeEnabled();
  await expect(calendar.locator(`[data-day="${addDays(s.days.bookedFrom, 1)}"]`)).toBeDisabled();
  await expect(calendar.locator(`[data-day="${s.days.bookedTo}"]`)).toBeDisabled();
  // Start again: 3 nights after the booked stay (check-out on the day with booked hours).
  await calendar.getByRole("button", { name: "محو التواريخ" }).click();
  await pickDay(page, s.days.bookedTo);
  await pickDay(page, s.days.hours);
  await expect(calendar).toBeHidden();
  const fmt = (day: string) => day.split("-").reverse().join("/");
  await expect(box(page).locator('[data-date-field="check-in"]')).toContainText(fmt(s.days.bookedTo));
  await expect(box(page).locator('[data-date-field="check-out"]')).toContainText(fmt(s.days.hours));

  // 2 adults, 1 child, the optional service.
  await box(page).getByRole("button", { name: "زيادة البالغون" }).click();
  await box(page).getByRole("button", { name: "زيادة البالغون" }).click();
  await box(page).getByRole("button", { name: "زيادة الأطفال" }).click();
  await expect(box(page).locator('[data-count="adults"]')).toHaveText("2");
  await box(page).locator(`[data-service="${s.services.optional}"]`).check();

  await expect(box(page).locator("[data-quote]")).toBeVisible();
  await expect(box(page).getByText("لم يخصم السعر بعد")).toBeVisible();
  const body = {
    status: "day",
    from: s.days.bookedTo,
    to: s.days.hours,
    additional_services: [s.services.optional],
    escorts: 2,
    escorts_child: 1,
  };
  const quote = await apiQuote(body);
  await expect
    .poll(async () => num(await box(page).locator('[data-quote-line="total"]').getAttribute("data-amount")))
    .toBe(num(quote.final_price));
  await expectQuote(page, quote);
  // Required and optional service lines, the offer discount in red.
  await expect(box(page).locator('[data-quote-line="service"]')).toHaveCount(2);
  await expect(box(page).locator('[data-quote-line="discount"]')).toContainText("الخصومات التلقائية");
  await snapOf(box(page), "ar-box-day-quote");
  await snap(page, "ar-1440-day-quote", false);

  // Untick the service: quoted again, equal to the API.
  await box(page).locator(`[data-service="${s.services.optional}"]`).uncheck();
  const without = await apiQuote({ ...body, additional_services: [] });
  await expect
    .poll(async () => num(await box(page).locator('[data-quote-line="total"]').getAttribute("data-amount")))
    .toBe(num(without.final_price));
  await expectQuote(page, without);
  await expect(box(page).locator('[data-quote-line="service"]')).toHaveCount(1);
});

test("3. hour mode: booked hours are off, the hour quote equals the API", async ({ page }) => {
  await page.goto(here(s.main));
  await box(page).locator('[data-mode-button="hour"]').click();
  await expect(box(page).locator("[data-box-price]")).toHaveAttribute("data-box-price", String(HOUR_PRICE));
  await expect(box(page).locator('[data-date-field="day"]')).toBeVisible();
  await box(page).locator('[data-date-field="day"]').click();
  const calendar = page.locator("[data-stay-calendar]");
  // A blocked whole day and the booked nights are closed; the day with booked hours is open.
  await expect(calendar.locator(`[data-day="${s.days.blocked}"]`)).toBeDisabled();
  await expect(calendar.locator(`[data-day="${s.days.bookedFrom}"]`)).toBeDisabled();
  await calendar.locator(`[data-day="${s.days.hours}"]`).click();
  await expect(calendar).toBeHidden();

  const start = box(page).getByLabel("ساعة البداية");
  const end = box(page).getByLabel("ساعة النهاية");
  // 16:00 and 17:00 are booked.
  await expect(start.locator('option[value="16"]')).toBeDisabled();
  await expect(start.locator('option[value="17"]')).toBeDisabled();
  await expect(start.locator('option[value="13"]')).toBeEnabled();
  await start.selectOption("13");
  // From 13:00 the period can end at 14, 15 or 16 (the booked hour starts at 16:00).
  await expect(end.locator("option:not([value=''])")).toHaveCount(3);
  await end.selectOption("16");
  await box(page).getByRole("button", { name: "زيادة البالغون" }).click();

  const quote = await apiQuote({
    status: "hour",
    from: `${s.days.hours} 13:00:00`,
    to: `${s.days.hours} 16:00:00`,
    additional_services: [],
    escorts: 1,
    escorts_child: 0,
  });
  await expect
    .poll(async () => num(await box(page).locator('[data-quote-line="total"]').getAttribute("data-amount")))
    .toBe(num(quote.final_price));
  await expectQuote(page, quote);
  await expect(box(page).locator('[data-quote-line="hours"]')).toContainText("3 ساعات × 40");
  await snapOf(box(page), "ar-box-hour-quote");
});

test("4. booking, favourite, report and the host chat of a signed-in user", async ({ page }) => {
  const checkout = (mode: string, from: string, to: string, adults: number, children: number) =>
    `/ar/stays/${s.main}/checkout?${new URLSearchParams({ mode, from, to, adults: String(adults), children: String(children) })}`;
  const from = s.days.bookedTo;
  const to = addDays(s.days.bookedTo, 2);

  // A guest: "حجز" without dates asks for them; with them it goes to the user sign-in.
  await page.goto(here(s.main));
  await box(page).locator("[data-book]").click();
  await expect(box(page).locator("[data-box-hint]")).toHaveText("اختر التواريخ لعرض السعر");
  await pickDay(page, from);
  await pickDay(page, to);
  await box(page).locator("[data-book]").click();
  await expect(box(page).locator("[data-box-hint]")).toHaveText("أضف بالغًا واحدًا على الأقل");
  await box(page).getByRole("button", { name: "زيادة البالغون" }).click();
  await box(page).locator("[data-book]").click();
  const next = checkout("day", from, to, 1, 0);
  await page.waitForURL((url) => url.pathname === "/ar/login/user" && url.searchParams.get("next") === next);
  await snap(page, "ar-book-as-guest-login", false);
  // Signing in comes back to the checkout link (the checkout page itself comes next).
  await signInUser(page, guestPhone, next);
  expect(new URL(page.url()).pathname).toBe(`/ar/stays/${s.main}/checkout`);

  // Signed in: favourite on (design A08: no list yet -> «اضافة قائمة», the stay goes into the new
  // list), kept after a reload, off again through «إضافة الى» (in the database).
  const user = await one("SELECT id FROM user_ordinaries WHERE phone LIKE $1", [`%${guestPhone.slice(-9)}`]);
  const savedRows = () =>
    rows(
      `SELECT f.group_name FROM unit_favorite uf JOIN favorites f ON f.id = uf.favorite_id
       WHERE uf.unit_id = $1 AND f.user_ordinary_id = $2 AND f.status = false`,
      [s.main, user.id],
    );
  await page.goto(here(s.main));
  const heart = page.locator("[data-favourite]");
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await heart.click();
  const addList = page.locator('dialog[data-dialog="add-list"]');
  await expect(addList).toBeVisible();
  await addList.getByLabel("اسم القائمة").fill("المفضلة");
  await addList.locator("[data-dialog-save]").click();
  await expect(addList).toBeHidden();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await savedRows()).length).toBe(1);
  expect((await savedRows())[0]!.group_name).toBe("المفضلة");
  await page.reload();
  await expect(page.locator("[data-favourite]")).toHaveText("محفوظ");
  await snapOf(page.locator("header").last(), "ar-favourite-saved");
  await page.locator("[data-favourite]").click();
  const inList = page.locator(`[data-favourite-popover="${s.main}"] [data-favourite-list="المفضلة"]`);
  await expect(inList).toHaveAttribute("data-has-unit", "true");
  await inList.click();
  await expect(inList).toHaveAttribute("data-has-unit", "false");
  await expect(page.locator("[data-favourite]")).toHaveAttribute("aria-pressed", "false");
  await expect.poll(async () => (await savedRows()).length).toBe(0);
  await page.keyboard.press("Escape");

  // "حجز" signed in: straight to the checkout link with the choice.
  await pickDay(page, from);
  await pickDay(page, to);
  for (let i = 0; i < 2; i += 1) await box(page).getByRole("button", { name: "زيادة البالغون" }).click();
  await box(page).getByRole("button", { name: "زيادة الأطفال" }).click();
  await box(page).locator(`[data-service="${s.services.optional}"]`).check();
  await expect(box(page).locator("[data-quote]")).toBeVisible();
  await box(page).locator("[data-book]").click();
  const direct = `${checkout("day", from, to, 2, 1)}&services=${encodeURIComponent(s.services.optional)}`;
  await page.waitForURL((url) => `${url.pathname}${url.search}` === direct);

  // Report the listing: a reason and details, saved for the host.
  await page.goto(here(s.main));
  await page.locator("[data-report]").click();
  const report = page.locator('[data-dialog="report"]');
  for (const reason of REASONS) await expect(report.locator("select option", { hasText: reason })).not.toHaveCount(0);
  await report.locator("select").selectOption({ label: REASONS[1]! });
  await report.locator("textarea").fill("الصور لا تطابق الوحدة");
  await snapOf(report, "ar-report-dialog");
  await report.getByRole("button", { name: "إرسال البلاغ" }).click();
  await expect(report.locator("[data-report-sent]")).toBeVisible();
  const complaint = await one(
    `SELECT c.complaint, c.user_id, r.name FROM unit_complaints c JOIN reason_complaints r ON r.id = c.reason_complaint_id
     WHERE c.unit_id = $1 AND c.user_ordinary_id = $2`,
    [s.main, user.id],
  );
  expect(complaint).toMatchObject({ complaint: "الصور لا تطابق الوحدة", user_id: s.owner.id, name: REASONS[1] });
  await page.keyboard.press("Escape");

  // Write to the host: a chat of this user and the host about this unit.
  await page.locator("[data-contact-host]").click();
  const contact = page.locator('[data-dialog="contact"]');
  await contact.locator("textarea").fill("مرحبا، هل يوجد موقف سيارات؟");
  await contact.getByRole("button", { name: "إرسال" }).click();
  await expect(contact.locator("[data-contact-sent]")).toBeVisible();
  await snapOf(contact, "ar-contact-host-sent");
  const message = await one(
    `SELECT m.message FROM messages m JOIN units_chats uc ON uc.message_id = m.id
     WHERE uc.unit_id = $1 AND m.chat_participant_table_id = $2`,
    [s.main, user.id],
  );
  expect(message.message).toBe("مرحبا، هل يوجد موقف سيارات؟");
});

test("5. on-request unit: request button, no response line, empty sections hidden", async ({ page }) => {
  const data = await shown(s.request);
  expect((data.property as Json).user).toMatchObject({ response_rate: null, response_time: null });
  await page.goto(here(s.request));
  await expect(page.locator("[data-stay-title]")).toHaveText(REQUEST_TITLE);
  await expect(box(page).locator("[data-book]")).toHaveText("طلب حجز");
  await expect(box(page).locator("[data-mode-button]")).toHaveCount(0);
  await expect(page.locator('[data-badge="booking"]')).toHaveText("حجز بطلب");
  await expect(page.locator("[data-photo-counter]")).toHaveText("1 / 1");
  await expect(page.getByRole("button", { name: "عرض الفيديو" })).toHaveCount(0);
  await expect(page.locator("[data-host-name]")).toHaveText("سارة الشهري");
  await expect(page.locator("[data-response-line]")).toHaveCount(0);
  for (const name of ["rating", "rules", "times", "services", "facilities", "main-items", "terms"]) {
    await expect(section(page, name)).toHaveCount(0);
  }
  await expect(page.locator('[data-reviews="none"]')).toHaveText("لا توجد تقييمات بعد");
  for (const info of ["offer", "deal", "deposit"]) await expect(page.locator(`[data-info="${info}"]`)).toHaveCount(0);
  await expect(page.locator('[data-price="hour"]')).toHaveCount(0);
  await snap(page, "ar-1440-on-request", true);

  const unknown = await page.goto("/ar/stays/9d2e313c-0000-4000-8000-000000000000");
  expect(unknown?.status()).toBe(404);
  await expect(page.getByText("هذه الإقامة غير متاحة")).toBeVisible();
  await snap(page, "ar-not-available", false);
});

test("6. phone width and English", async ({ browser }) => {
  const open = async (locale: "ar" | "en", width: number, name: string) => {
    const context = await browser.newContext({
      locale: locale === "ar" ? "ar-SA" : "en-US",
      timezoneId: "Asia/Riyadh",
      viewport: { width, height: width < 600 ? 844 : 900 },
      recordVideo: { dir: path.join(VIDEOS, `scenario-6-${name}`), size: { width, height: width < 600 ? 844 : 900 } },
    });
    const page = await context.newPage();
    await page.goto(here(s.main, locale));
    await expect(page.locator("[data-stay-title]")).toHaveText(MAIN_TITLE);
    return { page, context };
  };

  const phone = await open("ar", 390, "phone-ar");
  const bar = phone.page.locator("[data-mobile-book]");
  await expect(bar).toBeVisible();
  await expect(bar).toHaveText("حجز");
  await snap(phone.page, "ar-390-top", false);
  await bar.click();
  await expect(box(phone.page)).toBeInViewport();
  await snap(phone.page, "ar-390-box", false);
  await snap(phone.page, "ar-390-full", true);
  await phone.context.close();

  const english = await open("en", 1440, "en-1440");
  await expect(english.page.locator('[data-response-line]')).toHaveText("Response rate 75% · Responds within an hour");
  await expect(english.page.locator('[data-badge="booking"]')).toHaveText("Instant booking");
  await expect(english.page.locator("[data-book]")).toHaveText("Book");
  await expect(english.page.locator('[data-info="check-in"]')).toContainText("3:00 PM");
  await english.page.locator('[data-date-field="check-in"]').click();
  await english.page.locator(`[data-stay-calendar] [data-day="${s.days.bookedTo}"]`).click();
  await english.page.locator(`[data-stay-calendar] [data-day="${addDays(s.days.bookedTo, 2)}"]`).click();
  await english.page.getByRole("button", { name: "Add Adults" }).click();
  await expect(box(english.page).locator("[data-quote]")).toBeVisible();
  await expect(box(english.page).getByText("You won't be charged yet")).toBeVisible();
  await snap(english.page, "en-1440-full", true);
  await english.context.close();

  const englishPhone = await open("en", 390, "phone-en");
  await snap(englishPhone.page, "en-390-full", true);
  await englishPhone.context.close();
  expect(localToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});
