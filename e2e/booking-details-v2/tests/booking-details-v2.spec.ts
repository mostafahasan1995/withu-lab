import { expect, test, type Locator, type Page } from "@playwright/test";
import path from "node:path";
import {
  amountOf,
  api,
  businessToken,
  closeDb,
  colourOf,
  freshMinute,
  mobile,
  num,
  one,
  openDb,
  plusDays,
  rows,
  SHOTS,
  signIn,
  snap,
  snapOf,
  type Json,
} from "./helpers";

/**
 * The business booking details page v2 (design "booking details v2", edited by the owner's boss),
 * against the real backend and web app, in Arabic at 1440 px and 390 px, one English pass:
 * 1. header (number, status badge, purple accent, logo, QR, "طباعة" + outline "تعديل"), lessor and
 *    guest cards (no "null" in the guest's old full address), unit info without "نوع الحجز", the
 *    period with nights, feature chips 3 per row, the rent table grouped by day and price with the
 *    service row, the money card (struck total, every line = API and DB, lines add up, received
 *    green, remaining red), the full cancellation policy (headings, bold terms, list), terms,
 *    contract;
 * 2. "تعديل" opens the existing edit dialog; a saved edit (one more night + a note) shows on the
 *    page with the new prices, equal to the API and the database;
 * 3. the print view (same layout on paper, shell and buttons hidden) + a PDF;
 * 4. a day-use booking counts days and, without a discount, has no struck total;
 * 5. phone width 390 px, and English;
 * 6. another business cannot open the booking (page 404, API 404).
 */

const OWNER = mobile("1");
const OTHER = mobile("2");
const GUEST_PHONE = mobile("3");
const GUEST = "سالم السالم";
const LESSOR = "وائل الديري";
const PROPERTY = "شقة غير مفروشة";
const UNIT_NIGHT = "شقة غير مفروشة";
const UNIT_DAY = "استراحة النهار";
const SERVICE = "تنظيف";
const FEATURES = ["مصعد خاص", "مسبح خاص", "موقف سيارات", "واي فاي", "مطبخ مجهز", "تكييف مركزي"];
const POLICY = [
  "<h2>سياسة الإلغاء للعقارات المؤجرة</h2>",
  "<h3>أولاً: التعريفات</h3>",
  "<ul>",
  "<li><strong>المنصة:</strong> الجهة المشغلة لخدمة تأجير العقارات.</li>",
  "<li><strong>المؤجر:</strong> مالك العقار أو من ينوب عنه.</li>",
  "<li><strong>المستأجر:</strong> المستخدم الذي قام بحجز العقار.</li>",
  "<li><strong>الحجز:</strong> عملية حجز عقار لفترة زمنية محددة مقابل مبلغ مالي.</li>",
  "<li><strong>المبلغ المحجوز:</strong> مبلغ تم حجزه مؤقتاً (Authorization) عبر بوابة الدفع.</li>",
  "<li><strong>المبلغ المدفوع:</strong> مبلغ تم خصمه فعلياً (Captured).</li>",
  "</ul>",
].join("");
const CONDITIONS =
  "<p>الحفاظ على أثاث العقار.</p><p>عدم التسبب بالضجيج في الساعات المسائية.</p><p>الحفاظ على نظافة المرافق الخاصة بالعقار.</p>";
const CONTRACT = "<p>عقد إيجار مخصص للاختبار</p><p>البند الثاني</p>";

const KIND_AR: Record<string, string> = {
  deal: "عرض خاص",
  saturday: "السبت",
  sunday: "الأحد",
  monday: "الاثنين",
  tuesday: "الثلاثاء",
  wednesday: "الأربعاء",
  thursday: "الخميس",
  friday: "الجمعة",
  other_days: "الأيام الأخرى",
  hours: "الساعات",
};
const ORDER = Object.keys(KIND_AR);

let owner = { token: "", id: "" };
const ids = { property: "", night: "", day: "", service: "", cash: "", guest: "", first: "", second: "" };
const codes = { first: "", second: "" };

type Unit = {
  title: string;
  num_days?: number;
  num_hours?: number;
  days?: Record<string, { afterPrice: number; count: number; total_price_after: number }>;
  services?: { name: string; price: number }[];
  total_unit_price_after: number;
  total_unit_price: number;
};
type Reservation = Json & {
  unique_id: string;
  price_calculation_details: { details_unit_prices: Unit[]; final_unit_price: number };
};

/** The rent rows the page must show, built from the API's price snapshot on their own. */
function expectedRows(details: Reservation["price_calculation_details"]) {
  const groups = new Map<string, { label: string; count: number; price: number; total: number; rank: number }>();
  const add = (kind: string, label: string, price: number, count: number, total: number) => {
    const key = `${kind}|${kind === "service" ? label : ""}|${price}`;
    const found = groups.get(key);
    const rank = kind === "service" ? 200 : kind === "hours" ? 100 : ORDER.indexOf(kind);
    groups.set(
      key,
      found
        ? { ...found, count: found.count + count, total: Math.round((found.total + total) * 100) / 100 }
        : { label, count, price, total, rank },
    );
  };
  for (const unit of details.details_unit_prices) {
    for (const [kind, group] of Object.entries(unit.days ?? {})) {
      if (group.count > 0) add(kind, KIND_AR[kind] ?? kind, group.afterPrice, group.count, group.total_price_after);
    }
    for (const service of unit.services ?? []) add("service", service.name, service.price, 1, service.price);
  }
  return [...groups.values()].sort((a, b) => a.rank - b.rank);
}

/** What the money card must show, from the API row. */
function expectedMoney(r: Reservation) {
  const units = r.price_calculation_details.details_unit_prices;
  const services = units.flatMap((u) => (u.services ?? []).map((s) => s.price));
  const gross = units.reduce((a, u) => a + u.total_unit_price, 0);
  const discount = num(r.rent_discount_amount) ?? 0;
  const coupon = Math.round((gross - r.price_calculation_details.final_unit_price) * 100) / 100;
  return {
    rent: units.map((u) => ({ title: u.title, count: u.num_days ?? 0, total: u.total_unit_price_after })),
    services: services.length ? services.reduce((a, b) => a + b, 0) : null,
    discount,
    tax: num(r.state_tax_amount) ?? 0,
    final: num(r.final_price) ?? 0,
    received: num(r.received_amount) ?? 0,
    remaining: num(r.remaining_amount) ?? 0,
    before:
      discount > 0 || coupon > 0
        ? Math.round(gross * (1 + (num(r.tenant_commission) ?? 0) / 100) * (1 + (num(r.state_tax) ?? 0) / 100) * 100) / 100
        : null,
  };
}

const article = (page: Page) => page.locator("[data-booking-page]");
const line = (page: Page, name: string) => article(page).locator(`[data-line="${name}"]`);
const lineAmount = async (locator: Locator) => amountOf(await locator.locator("dd").innerText());

/** The lessor, two units (overnight with weekend prices, day use), a service, features, terms. */
async function seedOwner() {
  // The chart of accounts is made after the sign-up (an event); the booking's invoice needs it.
  await expect
    .poll(async () => num((await one("SELECT count(*) AS n FROM account_trees WHERE user_id = $1", [owner.id])).n), {
      timeout: 30_000,
    })
    .toBeGreaterThan(1);
  await rows(
    `UPDATE users SET username = $2, commercial_registration_no = '11111111', tax_number = '741',
       national_address_street = 'الورود', national_address_neighborhood = 'حي الورود',
       national_address_country = 'السعودية' WHERE id = $1`,
    [owner.id, LESSOR],
  );
  await rows(
    `INSERT INTO payment_methods (id, name, updated_at)
     SELECT gen_random_uuid(), v.name, now() FROM (VALUES ('Cash'), ('Bank'), ('Network'), ('DeferredPayment')) AS v(name)
     WHERE NOT EXISTS (SELECT 1 FROM payment_methods p WHERE p.name = v.name)`,
  );
  ids.cash = String((await one("SELECT id FROM payment_methods WHERE name = 'Cash' ORDER BY created_at LIMIT 1")).id);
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
     VALUES (gen_random_uuid(), '24.7136', '46.6753', 'الرياض', 'شارع العليا', 'الطابق 3', '', '12251', $1, now())`,
    [ids.property],
  );
  const unit = async (title: string, price: number, numUnit: string, access: string, leaving: string) => {
    const id = String(
      (
        await one(
          `INSERT INTO units (id, property_id, title, status, reservation_type, is_complete, num_person_guest, num_unit,
             reservation_status, access_time, leaving_time, updated_at)
           VALUES (gen_random_uuid(), $1, $2, 'active', 'auto', true, 4, $3, 'available', $4, $5, now()) RETURNING id`,
          [ids.property, title, numUnit, access, leaving],
        )
      ).id,
    );
    await rows(`INSERT INTO prices (id, price, type, unit_id, updated_at) VALUES (gen_random_uuid(), $1, 'day', $2, now())`, [
      price,
      id,
    ]);
    return id;
  };
  // Overnight: check-in 15:00, check-out 12:00 the next day; weekend nights 750, other nights 250.
  ids.night = await unit(UNIT_NIGHT, 250, "9", "15:00", "12:00");
  for (const day of ["thursday", "friday", "saturday"]) {
    await rows(
      `INSERT INTO price_last_weeks (id, day, price, unit_id, updated_at) VALUES (gen_random_uuid(), $1, 750, $2, now())`,
      [day, ids.night],
    );
  }
  // Day use: in at 08:00, out at 22:00 the same day.
  ids.day = await unit(UNIT_DAY, 400, "12", "08:00", "22:00");
  ids.service = String(
    (
      await one(
        `INSERT INTO services (id, name, price, required, user_id, updated_at) VALUES (gen_random_uuid(), $1, 50, false, $2, now()) RETURNING id`,
        [SERVICE, owner.id],
      )
    ).id,
  );
  await rows(`INSERT INTO unit_service_pivots (id, service_id, unit_id, updated_at) VALUES (gen_random_uuid(), $1, $2, now())`, [
    ids.service,
    ids.night,
  ]);
  for (const name of FEATURES) {
    const feature = await one(
      `INSERT INTO all_features (id, name, updated_at) VALUES (gen_random_uuid(), $1, now()) RETURNING id`,
      [name],
    );
    await rows(
      `INSERT INTO all_feature_unit_pivots (id, all_feature_id, unit_id, updated_at) VALUES (gen_random_uuid(), $1, $2, now())`,
      [feature.id, ids.night],
    );
  }
  // Terms through the API (it cleans the HTML like the terms editor does).
  const terms = await api(owner.token, "POST", "business/terms", {
    insurance: false,
    conditions: CONDITIONS,
    cancellation_policy: POLICY,
    number_cancellation_days: false,
  });
  expect(terms.status, JSON.stringify(terms.body)).toBeLessThan(300);
  // The guest, saved with the full address an older client wrote ("null" for an empty part).
  const guest = await api(owner.token, "POST", "business/CustomerList/add", {
    username: GUEST,
    phone: GUEST_PHONE,
    identity_type: "identity",
    identity_residence: `1${String(Date.now()).slice(-9)}`,
    nationality: "سعودي",
    city: "صقلية",
    country: "سعودية",
    type: "individual",
    full_address: "null-صقلية-سعودية",
  });
  expect(guest.status, JSON.stringify(guest.body)).toBeLessThan(300);
  ids.guest = String((guest.body?.data as { user_ordinary_id: string }).user_ordinary_id);
}

/** A reception booking through the API (quote, then add). */
async function book(input: Json, payments: { id: string; amount: number }[], contract: string | null) {
  const quote = await api(owner.token, "POST", "business/reservation/CalculateTheReservationPrice", {
    reservation_source: "reception",
    status: "day",
    ...input,
  });
  expect(quote.status, JSON.stringify(quote.body)).toBe(200);
  const added = await api(owner.token, "POST", "business/reservation/add", {
    reservationPrice_id: (quote.body?.data as { reservation_price_id: string }).reservation_price_id,
    user_ordinary_id: ids.guest,
    escorts: 1,
    escorts_child: 0,
    payment_method: payments,
    contract,
  });
  expect(added.status, JSON.stringify(added.body)).toBe(201);
  const data = added.body?.data as { id: string; unique_id: string };
  return { id: data.id, code: data.unique_id };
}

async function reservation(id: string): Promise<Reservation> {
  const shown = await api(owner.token, "GET", `business/reservation/${id}`);
  expect(shown.status).toBe(200);
  return shown.body?.data as Reservation;
}

/** Every rent row and money line of the page equals the API row; the lines add up. */
async function checkNumbers(page: Page, r: Reservation, stayWord: "ليلة" | "يوم" | "أيام" | "ليالٍ") {
  const a = article(page);
  // Rent table: grouped by day and price, services last, no unit names.
  const want = expectedRows(r.price_calculation_details);
  const tableRows = a.locator("[data-rent-table] tbody tr");
  await expect(tableRows).toHaveCount(want.length);
  for (const [i, row] of want.entries()) {
    const tr = tableRows.nth(i);
    await expect(tr.locator('[data-cell="label"]')).toHaveText(row.label);
    await expect(tr.locator('[data-cell="count"]')).toHaveText(`${row.count}×${row.price}`);
    expect(amountOf(await tr.locator('[data-cell="price"]').innerText())).toBe(row.price);
    expect(amountOf(await tr.locator('[data-cell="total"]').innerText())).toBe(row.total);
  }
  await expect(a.locator("[data-rent-table]")).not.toContainText(UNIT_NIGHT);

  // Money card.
  const m = expectedMoney(r);
  const rentLines = line(page, "rent");
  await expect(rentLines).toHaveCount(m.rent.length);
  for (const [i, rent] of m.rent.entries()) {
    await expect(rentLines.nth(i).locator("dt")).toHaveText(new RegExp(`^${rent.title} × ${rent.count} ${stayWord}$`));
    expect(await lineAmount(rentLines.nth(i))).toBe(rent.total);
  }
  if (m.services === null) await expect(line(page, "services")).toHaveCount(0);
  else expect(await lineAmount(line(page, "services"))).toBe(m.services);
  expect(await lineAmount(line(page, "discount"))).toBe(m.discount);
  expect(await lineAmount(line(page, "tax"))).toBe(m.tax);
  expect(await lineAmount(line(page, "received"))).toBe(m.received);
  expect(await lineAmount(line(page, "remaining"))).toBe(m.remaining);
  expect(amountOf(await a.locator('[data-field="final"]').innerText())).toBe(m.final);
  if (m.before === null) {
    await expect(a.locator('[data-field="before-discount"]')).toHaveCount(0);
  } else {
    await expect(a.locator('del[data-field="before-discount"]')).toBeVisible();
    expect(amountOf(await a.locator('[data-field="before-discount"]').innerText())).toBe(m.before);
    expect(await a.locator('[data-field="before-discount"]').evaluate((el) => getComputedStyle(el).textDecorationLine)).toContain(
      "line-through",
    );
  }
  // rent + services - discount + VAT = total; received + remaining = total (cut to cents by the API).
  const shownSum =
    m.rent.reduce((s, x) => s + x.total, 0) + (m.services ?? 0) - m.discount + m.tax;
  expect(Math.abs(shownSum - m.final)).toBeLessThanOrEqual(0.011);
  expect(Math.abs(m.received + m.remaining - m.final)).toBeLessThanOrEqual(0.011);
  // The card's order: rent, (services), discount, VAT, received, remaining.
  const order = await a.locator("[data-summary] > [data-line]").evaluateAll((els) => els.map((el) => el.getAttribute("data-line")));
  expect(order).toEqual([...m.rent.map(() => "rent"), ...(m.services === null ? [] : ["services"]), "discount", "tax", "received", "remaining"]);
  // The database holds the same amounts.
  const saved = await one(
    "SELECT final_price, received_amount, remaining_amount, rent_discount_amount, state_tax_amount FROM reservations WHERE id = $1",
    [r.id],
  );
  expect(num(saved.final_price)).toBe(m.final);
  expect(num(saved.received_amount)).toBe(m.received);
  expect(num(saved.remaining_amount)).toBe(m.remaining);
  expect(num(saved.rent_discount_amount)).toBe(m.discount);
  expect(num(saved.state_tax_amount)).toBe(m.tax);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await openDb();
  owner = await businessToken(OWNER);
  await seedOwner();
  // Night booking: 17 nights from a Thursday-or-earlier day, so the weekend groups show; cleaning,
  // 10% discount, VAT 15%, 200 paid in cash (partial), the contract.
  const first = await book(
    {
      unit_ids: [ids.night],
      additional_services: [ids.service],
      from: plusDays(10),
      to: plusDays(27),
      rent_discount_type: "percent",
      rent_discount_value: 10,
      tax_rate: true,
    },
    [{ id: ids.cash, amount: 200 }],
    CONTRACT,
  );
  ids.first = first.id;
  codes.first = first.code;
  // Day-use booking: 3 days, no discount, no VAT, nothing paid.
  const second = await book({ unit_ids: [ids.day], from: plusDays(40), to: plusDays(43) }, [], null);
  ids.second = second.id;
  codes.second = second.code;
});

test.afterAll(async () => {
  await closeDb();
});

test("1. the booking page v2: header, parties, unit, chips, grouped rent, money card, policy", async ({ page }) => {
  await signIn(page, OWNER, `/ar/business/bookings/${ids.first}`);
  const a = article(page);
  await expect(a).toBeVisible();
  const r = await reservation(ids.first);

  // Header: "الحجوزات" + breadcrumb; print (primary) then the outline "تعديل" beside it (RTL).
  await expect(page.getByRole("heading", { level: 1, name: "الحجوزات" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "الحجوزات" })).toContainText("تفاصيل الحجز");
  const print = page.getByRole("button", { name: "طباعة" });
  const edit = page.locator('[data-edit-booking="true"]');
  await expect(print).toBeVisible();
  await expect(edit).toHaveText("تعديل");
  const [printBox, editBox] = [await print.boundingBox(), await edit.boundingBox()];
  expect(printBox!.x).toBeGreaterThan(editBox!.x); // print on the right, edit on its left
  expect(await edit.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("1px");
  expect(await edit.locator("svg").count()).toBe(1);

  // Number card: number, status badge kept, logo, QR, purple accent bar.
  await expect(a.locator("#booking-number")).toHaveText(`#${codes.first}`);
  await expect(a.locator('[data-status-badge] [data-status="accept"]')).toHaveText("مقبول");
  await expect(a.locator('svg[role="img"][aria-label*="QR"]')).toBeVisible();
  const accent = await a.locator('header[data-accent="true"]').evaluate((el) => {
    const bar = getComputedStyle(el, "::before");
    return { colour: bar.backgroundColor, width: parseFloat(bar.width), height: parseFloat(bar.height) };
  });
  expect(accent.colour).toBe(await colourOf(page, "var(--primary)"));
  expect(accent.width).toBeGreaterThan(0);
  expect(accent.height).toBeGreaterThan(20);

  // Lessor and guest.
  const lessor = a.locator('[data-party="lessor"]');
  await expect(lessor.locator('[data-field="name"]')).toHaveText(LESSOR);
  await expect(lessor.locator('[data-field="cr"]')).toHaveText("11111111");
  await expect(lessor.locator('[data-field="tax-number"]')).toHaveText("741");
  await expect(lessor.locator('[data-field="phone"]')).toHaveText(String((await one("SELECT phone FROM users WHERE id = $1", [owner.id])).phone));
  await expect(lessor.locator('[data-field="address"]')).toHaveText("الورود، حي الورود، السعودية");
  const guest = a.locator('[data-party="guest"]');
  await expect(guest.locator('[data-field="name"]')).toHaveText(GUEST);
  await expect(guest.locator('[data-field="nationality"]')).toHaveText("سعودي");
  await expect(guest.locator('[data-field="phone"]')).toHaveText(GUEST_PHONE);
  // The old full address "null-صقلية-سعودية" without its empty part.
  expect((await one("SELECT full_address FROM business_tenants WHERE user_ordinary_id = $1", [ids.guest])).full_address).toBe(
    "null-صقلية-سعودية",
  );
  await expect(guest.locator('[data-field="address"]')).toHaveText("صقلية-سعودية");

  // Unit info (no "نوع الحجز"), the period with nights.
  await expect(a.locator('[data-field="property"]')).toHaveText(PROPERTY);
  await expect(a.locator('[data-field="unit"]')).toHaveText(UNIT_NIGHT);
  await expect(a.locator('[data-field="unit-number"]')).toHaveText("9");
  await expect(a.locator('[data-field="source"]')).toHaveText("استقبال"); // reception-booking-v2 renamed the source «حجز استقبال» -> «استقبال»
  await expect(a.locator('[data-field="unit-address"]')).toHaveText("الرياض، شارع العليا");
  await expect(a).not.toContainText("نوع الحجز");
  await expect(a.locator('[data-field="check-in"]')).toHaveText(plusDays(10));
  await expect(a.locator('[data-field="check-out"]')).toHaveText(plusDays(27));
  await expect(a.locator('[data-field="stay"]')).toHaveText("17 ليلة");
  expect(r.num_days).toBe(17);

  // Features: bordered chips with a check, 3 per row.
  const chips = a.locator("[data-features] > li");
  await expect(chips).toHaveCount(FEATURES.length);
  await expect(chips).toHaveText(FEATURES);
  const grid = await a.locator("[data-features]").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  expect(grid).toBe(3);
  expect(await chips.first().evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("1px");
  await expect(chips.first().locator("svg")).toHaveCount(1);

  // Every number = API and DB, and they add up; struck total with the discount.
  await expect(a.locator("[data-rent-table] thead th")).toHaveText(["الوصف", "السعر الافرادي", "الإجمالي"]);
  await checkNumbers(page, r, "ليلة");
  await expect(line(page, "discount").locator("dt")).toHaveText("قيمة الخصم 10%");
  await expect(line(page, "tax").locator("dt")).toHaveText("الضريبة 15%");
  await expect(line(page, "services").locator("dt")).toHaveText("الخدمات الإضافية");
  await expect(a.locator('[data-rent-row="service"] [data-cell="label"]')).toHaveText(SERVICE);
  expect(await line(page, "received").locator("dd").evaluate((el) => getComputedStyle(el).color)).toBe(
    await colourOf(page, "var(--success)"),
  );
  expect(await line(page, "remaining").locator("dd").evaluate((el) => getComputedStyle(el).color)).toBe(
    await colourOf(page, "var(--destructive)"),
  );
  // The insurance row is gone (the backend keeps insurance out of the total).
  await expect(a).not.toContainText("التأمين");

  // The full cancellation policy, formatted; the terms and the contract.
  const policy = a.locator('[data-rich-html="cancel-policy"]');
  await expect(policy.locator("h2")).toHaveText("سياسة الإلغاء للعقارات المؤجرة");
  await expect(policy.locator("h3")).toHaveText("أولاً: التعريفات");
  await expect(policy.locator("li")).toHaveCount(6);
  await expect(policy.locator("li strong")).toHaveText(["المنصة:", "المؤجر:", "المستأجر:", "الحجز:", "المبلغ المحجوز:", "المبلغ المدفوع:"]);
  expect(await policy.locator("ul").evaluate((el) => getComputedStyle(el).listStyleType)).toBe("disc");
  await expect(a.locator('[data-rich-html="conditions"] p')).toHaveText([
    "الحفاظ على أثاث العقار.",
    "عدم التسبب بالضجيج في الساعات المسائية.",
    "الحفاظ على نظافة المرافق الخاصة بالعقار.",
  ]);
  await expect(a.locator('[data-rich-html="contract"]')).toContainText("عقد إيجار مخصص للاختبار");
  await expect(a).not.toContainText("<p>");
  // No "null" anywhere, no inline style attribute.
  expect(await page.locator("body").innerText()).not.toMatch(/\bnull\b/i);
  expect(await a.locator("[style]").count()).toBe(0);

  await snap(page, "booking-page-desktop");
  await snapOf(a.locator("header[data-accent]"), "number-card-status-qr");
  await snapOf(a.locator("[data-party]").first().locator(".."), "lessor-and-guest");
  await snapOf(a.locator('section[aria-labelledby="unit-info"]'), "unit-info-period");
  await snapOf(a.locator('aside[aria-labelledby="money-summary"]'), "money-card-struck-total", a.locator("[data-summary]"));
  await snapOf(a.locator('section[aria-labelledby="rent-details"]'), "rent-table-grouped");
  await snapOf(a.locator('section[aria-labelledby="unit-features"]'), "feature-chips");
  await snapOf(a.locator('section[aria-labelledby="terms"]'), "cancellation-policy-terms-contract");
});

test("2. تعديل opens the existing edit dialog; the saved edit shows on the page", async ({ page }) => {
  await freshMinute(page);
  await signIn(page, OWNER, `/ar/business/bookings/${ids.first}`);
  const a = article(page);
  const before = await one("SELECT final_price, received_amount, num_days FROM reservations WHERE id = $1", [ids.first]);
  await page.locator('[data-edit-booking="true"]').click();
  const dialog = page.locator('dialog[data-dialog="edit-booking"]');
  await expect(dialog).toBeVisible();
  await expect(page.locator("#edit-from")).toHaveValue(plusDays(10));
  await expect(page.locator("#edit-to")).toHaveValue(plusDays(27));
  await page.locator("#edit-to").fill(plusDays(28));
  await page.locator("#edit-note").fill("وصول متأخر بعد العاشرة");
  await snap(page, "edit-dialog", false);
  await page.locator('[data-save-edit="true"]').click();
  await expect(dialog).toBeHidden();
  await expect(a.locator('[data-field="check-out"]')).toHaveText(plusDays(28));
  await expect(a.locator('[data-field="stay"]')).toHaveText("18 ليلة");
  await expect(a.locator('[data-rich-html="notes"], section[aria-labelledby="notes"]')).toContainText("وصول متأخر بعد العاشرة");

  const after = await one("SELECT final_price, received_amount, num_days FROM reservations WHERE id = $1", [ids.first]);
  expect(after.num_days).toBe(18);
  expect(num(after.final_price)).toBeGreaterThan(num(before.final_price) ?? 0);
  expect(num(after.received_amount)).toBe(200);
  await checkNumbers(page, await reservation(ids.first), "ليلة");
  await snap(page, "booking-page-after-edit");
  await snapOf(a.locator('aside[aria-labelledby="money-summary"]'), "money-card-after-edit", a.locator("[data-summary]"));
});

test("3. the print view follows the new layout (and saves a PDF)", async ({ page }) => {
  await freshMinute(page);
  await signIn(page, OWNER, `/ar/business/bookings/${ids.first}`);
  const a = article(page);
  await expect(a).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("aside.sticky")).toBeHidden();
  await expect(page.locator("header.sticky")).toBeHidden();
  await expect(page.getByRole("button", { name: "طباعة" })).toBeHidden();
  await expect(page.locator('[data-edit-booking="true"]')).toBeHidden();
  await expect(a).toBeVisible();
  // The same layout as on screen: money card beside the unit column, chips 3 per row, logo shown.
  const main = await a.locator('section[aria-labelledby="unit-info"]').boundingBox();
  const money = await a.locator('aside[aria-labelledby="money-summary"]').boundingBox();
  expect(money!.x + money!.width).toBeLessThanOrEqual(main!.x + 1);
  expect(Math.abs(money!.y - main!.y)).toBeLessThan(80);
  expect(await a.locator("[data-features]").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(3);
  await expect(a.locator('header[data-accent] svg[role="img"]').first()).toBeVisible();
  await snap(page, "print-view");
  await page.pdf({ path: path.join(SHOTS, "print-view.pdf"), format: "A4", printBackground: true });
  await page.emulateMedia({ media: "screen" });
});

test("4. a day-use booking counts days; without a discount there is no struck total", async ({ page }) => {
  await signIn(page, OWNER, `/ar/business/bookings/${ids.second}`);
  const a = article(page);
  await expect(a.locator("#booking-number")).toHaveText(`#${codes.second}`);
  await expect(a.locator('[data-field="stay"]')).toHaveText("3 أيام");
  await expect(a.locator('[data-field="stay"]')).toHaveAttribute("data-stay-unit", "days");
  const r = await reservation(ids.second);
  expect(r.num_days).toBe(3);
  await checkNumbers(page, r, "أيام");
  await expect(a.locator('[data-field="before-discount"]')).toHaveCount(0);
  await expect(line(page, "discount").locator("dt")).toHaveText("قيمة الخصم");
  await expect(a).not.toContainText("التأمين");
  await snap(page, "day-booking-days-no-discount");
});

test("5. phone width 390 px, and English", async ({ page }) => {
  await freshMinute(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, OWNER, `/ar/business/bookings/${ids.first}`);
  const a = article(page);
  await expect(a).toBeVisible();
  // Nothing wider than the screen (the rent table scrolls inside its own box).
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(await a.locator("[data-features]").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(2);
  await expect(a.locator('del[data-field="before-discount"]')).toBeVisible();
  await snap(page, "booking-page-mobile");
  await snapOf(a.locator('aside[aria-labelledby="money-summary"]'), "money-card-mobile", a.locator("[data-summary]"));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/en/business/bookings/${ids.first}`);
  await expect(page.getByRole("heading", { level: 1, name: "Bookings" })).toBeVisible();
  await expect(a.locator("[data-rent-table] thead th")).toHaveText(["Description", "Unit price", "Total"]);
  await expect(line(page, "discount").locator("dt")).toHaveText("Discount 10%");
  await expect(line(page, "rent").locator("dt")).toHaveText(`${UNIT_NIGHT} × 18 nights`);
  await expect(a.locator('[data-field="stay"]')).toHaveText("18 nights");
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
  await expect(page.locator('[data-edit-booking="true"]')).toHaveText("Edit");
  await snap(page, "booking-page-en");
});

test("6. another business cannot open the booking", async ({ page }) => {
  const other = await businessToken(OTHER);
  expect((await api(other.token, "GET", `business/reservation/${ids.first}`)).status).toBe(404);
  await signIn(page, OTHER, "/ar/business");
  // The bookings segment streams (loading.tsx), so the not-found page comes with the stream's
  // status; what matters is that it is the not-found page and shows nothing of the booking.
  await page.goto(`/ar/business/bookings/${ids.first}`);
  await expect(page.getByText("404", { exact: true })).toBeVisible();
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  await expect(page.locator("[data-booking-page]")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(codes.first);
  await snap(page, "other-business-404", false);
});
