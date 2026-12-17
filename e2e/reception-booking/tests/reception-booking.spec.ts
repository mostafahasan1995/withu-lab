import { expect, test, type Page } from "@playwright/test";
import {
  addDays,
  api,
  closeDb,
  localToday,
  newPage,
  num,
  one,
  openDb,
  requestStay,
  guestAccount,
  mobile,
  rows,
  signIn,
  snap,
  snapOf,
  useShots,
  type Json,
} from "./helpers";
import {
  ACCOUNT,
  BANK,
  CLEANING,
  CONTRACT,
  COUPON,
  CUSTOMER,
  MEALS,
  NIGHT,
  PROPERTY,
  receptionOwner,
  UNIT_A,
  UNIT_B,
  UNIT_HOUR,
  type Reception,
} from "./reception-seed";

/**
 * The reception booking v2 (design "إضافة حجز استقبال": the business "إضافة حجز" wizard and the
 * reception booking's «معلومات الدفع» box), against the real backend and web app, in Arabic at
 * 1440 px and in English:
 * 1. step 1 «الحجز والعميل»: booking type and source, the property, two daily units picked (the
 *    hourly unit, another booking type, is disabled), the period with its nights, the customer
 *    found by name, companions, the summary card; step 2 «العقد والتسعير»: the contract template
 *    in the rich editor (edited there), the price of each unit, the mandatory service under its
 *    unit, an additional service, a percent discount, VAT and a coupon applied; step 3
 *    «معلومات الدفع»: cash and bank transfer (with the bank) at once, the paid and remaining
 *    amounts, saved; the booking, its invoice payments, contract, coupon and services are read
 *    back from the database and the API; the expanded card lists both payments (the bank named),
 *    «استقبال», paid and remaining; a WithU request of the same owner shows «رسوم المنصة»;
 * 2. English: the expanded card and the wizard's three steps.
 */

const today = localToday();
const FROM = addDays(today, 10);
const TO = addDays(today, 12);
const SAR = (n: number) => Math.round(n * 100) / 100;
/** The amount in a money text ("1,231.65 ر.س", "SAR 200"). */
const amountOf = (text: string) => Number(/\d[\d,]*(\.\d+)?/.exec(text)?.[0]?.replace(/,/g, "") ?? NaN);

let r: Reception;
let bookingId = "";

test.beforeAll(async () => {
  await openDb();
  useShots("reception-booking");
  r = await receptionOwner("81");
});

test.afterAll(async () => {
  await closeDb();
});

const card = (page: Page, id: string) => page.locator(`li[data-booking="${id}"]`);
const toggle = (page: Page, id: string) => page.locator(`label[for="${id}"]`);
const quoteReady = (page: Page) => expect(page.locator('aside[data-summary-state="ok"]')).toBeVisible();
const line = (body: ReturnType<Page["locator"]>, field: string) => body.locator(`[data-field="${field}"]`);

test("1. reception booking: 2 units, contract, services, discount, VAT, coupon, cash + bank transfer -> «معلومات الدفع»", async ({
  browser,
}) => {
  const page = await newPage(browser, "1-owner");
  await signIn(page, "business", r.owner.phone, "/ar/business/bookings/new");
  await expect(page.getByRole("heading", { level: 1, name: "إضافة حجز" })).toBeVisible();
  await expect(page.locator('[data-step-tab="booking"]')).toHaveAttribute("aria-current", "step");

  // ---- step 1: booking type and source, property and units
  await expect(page.locator("#booking-rent-type")).toHaveValue("day");
  await expect(page.locator("#booking-source")).toHaveValue("reception");
  await expect(page.locator("#booking-source option:checked")).toHaveText("استقبال");
  // Before anything is picked, the summary has no price yet (design 05).
  await expect(page.locator('[data-summary="final"]')).toHaveCount(0);
  await page.locator("#booking-property-id").selectOption({ label: PROPERTY });
  const unitA = page.locator(`[data-unit="${r.unitA}"]`);
  const unitB = page.locator(`[data-unit="${r.unitB}"]`);
  const unitHour = page.locator(`[data-unit="${r.unitHour}"]`);
  await expect(unitA).toContainText(UNIT_A);
  await expect(unitHour).toContainText(UNIT_HOUR);
  await expect(unitHour).toContainText("بالساعة");
  // The hourly unit is another booking type: it cannot be picked with daily units.
  await expect(unitHour.locator("input")).toBeDisabled();
  await unitA.click();
  await unitB.click();
  await expect(unitA.locator("input")).toBeChecked();
  await expect(unitB.locator("input")).toBeChecked();
  await expect(page.getByText("وحدتان محددتان")).toBeVisible();
  await expect(page.getByText("يمكنك اختيار الوحدات ذات نوع الحجز المتشابه")).toBeVisible();
  await unitHour.click({ force: true });
  await expect(unitHour.locator("input")).not.toBeChecked();
  await snapOf(page.locator("#booking-property").locator(".."), "step1-units-hourly-disabled");

  // ---- the period and its nights
  await page.locator("#booking-from").fill(FROM);
  await page.locator("#booking-to").fill(TO);
  await expect(page.locator("#booking-count")).toHaveValue("2");
  await expect(page.locator('[data-period-arrow="true"]')).toBeVisible();

  // ---- the customer by name, companions
  await page.locator("#booking-customer").fill("سالم");
  await page.locator(`[data-customer-option="${r.customer}"]`).click();
  await expect(page.locator("[data-customer]")).toContainText(CUSTOMER);
  await page.getByRole("button", { name: "زيادة المرافقون" }).click();
  await page.getByRole("button", { name: "زيادة المرافقون" }).click();
  await page.getByRole("button", { name: "زيادة الأطفال المرافقون" }).click();
  await expect(page.locator("#booking-escorts")).toHaveText("02");
  await expect(page.locator("[data-guest-limit]")).toHaveText(
    `العدد الأقصى من المرافقين هو 4 (للوحدتين ${UNIT_A}، ${UNIT_B}).`,
  );
  // The summary card: the property, the units, the dates and the guest.
  const summary = page.locator("aside[data-summary-state]");
  await expect(summary).toContainText(PROPERTY);
  await expect(summary).toContainText(`${UNIT_A}، ${UNIT_B}`);
  await expect(summary.locator('[data-summary="guest"]')).toContainText(CUSTOMER);
  await quoteReady(page);
  await snap(page, "step1-booking-customer");
  await page.locator("[data-next]").click();

  // ---- step 2: the contract template in the rich editor, edited there
  await expect(page.locator('[data-step-tab="pricing"]')).toHaveAttribute("aria-current", "step");
  await page.locator("#booking-contract-id").selectOption({ label: CONTRACT });
  const editor = page.locator("[data-contract-editor]");
  await expect(editor).toContainText("عقد جديد مخصص للاختبار");
  await expect(editor.locator("strong")).toHaveText("مخصص");
  await expect(page.locator('[data-tool="bold"]')).toBeVisible();
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("البند الثالث: يلتزم المستأجر بمواعيد الدخول.");
  await expect(page.locator("[data-contract-words]")).not.toHaveText(/^0/);

  // The price of each unit; the mandatory service under its unit; the additional service.
  await expect(page.locator(`[data-unit-price="${r.unitA}"]`)).toContainText(`${NIGHT}`);
  await expect(page.locator(`[data-unit-price="${r.unitB}"]`)).toContainText(UNIT_B);
  const required = page.locator(`[data-required-services="${r.unitA}"]`);
  await expect(required).toContainText(`إجباري مع الحجز ( ${UNIT_A} )`);
  await expect(required).toContainText(`#1 ${MEALS}`);
  await expect(page.locator(`[data-required-services="${r.unitB}"]`)).toHaveCount(0);
  await page.locator(`input[data-service="${r.cleaning}"]`).check();

  // Discount 10 %, VAT, coupon applied.
  await toggle(page, "booking-discount").click();
  await page.locator("#booking-discount-type").selectOption("percent");
  await page.locator("#booking-discount-value").fill("10");
  await toggle(page, "booking-tax").click();
  await toggle(page, "booking-coupon").click();
  await page.locator("#booking-coupon-code").fill(COUPON);
  await page.locator('[data-apply-coupon="true"]').click();
  await expect(page.locator('[data-coupon-ok="true"]')).toHaveText(`تم تطبيق القسيمة ${COUPON}`);
  await quoteReady(page);
  await expect(summary.locator('[data-summary="tax"]')).toContainText("15%");
  await expect(summary).toContainText("ليلة");
  const final = amountOf(await summary.locator('[data-summary="final"] dd').innerText());
  expect(final).toBeGreaterThan(400);
  await snap(page, "step2-contract-pricing");
  await page.locator("[data-next]").click();

  // ---- step 3: cash and bank transfer at once, the paid and remaining amounts
  await expect(page.locator('[data-step-tab="payment"]')).toHaveAttribute("aria-current", "step");
  // The designed methods, in the design's order (no deferred payment chip).
  await expect(page.locator("input[data-method]")).toHaveCount(3);
  const chips = await page.locator("input[data-method]").evaluateAll((els) =>
    els.map((el) => el.getAttribute("data-method")),
  );
  expect(chips).toEqual(["Cash", "Bank", "Network"]);
  await page.locator('input[data-method="Cash"]').check();
  await page.locator('input[data-method="Bank"]').check();
  const cash = page.locator('[data-payment-line="Cash"]');
  const bank = page.locator('[data-payment-line="Bank"]');
  await expect(cash.locator("input[readonly]")).toHaveValue("نقدي · Cash");
  await cash.locator('input[inputmode="decimal"]').fill("200");
  await bank.locator("select").selectOption({ label: BANK });
  await bank.locator('input[inputmode="decimal"]').fill("150");
  const totals = page.locator('[data-payment-totals="true"]');
  await expect(totals.locator("[data-payment-paid]")).toHaveAttribute("data-payment-paid", "350");
  await expect(totals.locator("[data-payment-remaining]")).toHaveAttribute(
    "data-payment-remaining",
    String(SAR(final - 350)),
  );
  await expect(totals).toContainText("المبلغ المدفوع");
  await expect(totals).toContainText("المتبقي");
  await expect(summary.locator('[data-summary="paid"]')).toContainText("350");
  await snap(page, "step3-payment-cash-bank");
  // A row is removed with its delete button, and put back.
  await page.locator('input[data-method="Network"]').check();
  await expect(page.locator('[data-payment-line="Network"]')).toBeVisible();
  await page.getByRole("button", { name: "إزالة دفعة بطاقة" }).click();
  await expect(page.locator('[data-payment-line="Network"]')).toHaveCount(0);
  await page.locator('[data-save-booking="true"]').click();

  // ---- back on the list, the new booking expanded
  await page.waitForURL(/\/ar\/business\/bookings\?booking=/);
  bookingId = new URL(page.url()).searchParams.get("booking") ?? "";
  expect(bookingId).toMatch(/^[0-9a-f-]{36}$/);
  const body = page.locator(`[data-expanded-body="${bookingId}"]`);
  await expect(body).toBeVisible();

  // ---- the database: the booking, its units, contract, coupon, services and invoice payments
  const saved = await one(
    `SELECT status, reservation_source, received_amount, remaining_amount, final_price, contract,
       rent_discount_type, rent_discount, state_tax, escorts, escorts_child, user_ordinary_id,
       invoice_id, price_calculation_details AS details
     FROM reservations WHERE id = $1`,
    [bookingId],
  );
  expect(saved).toMatchObject({
    status: "accept",
    reservation_source: "reception",
    rent_discount_type: "percent",
    escorts: 2,
    escorts_child: 1,
    user_ordinary_id: r.customer,
  });
  expect(num(saved.rent_discount)).toBe(10);
  expect(num(saved.state_tax)).toBe(15);
  expect(num(saved.received_amount)).toBe(350);
  expect(num(saved.final_price)).toBe(final);
  expect(num(saved.remaining_amount)).toBe(SAR(final - 350));
  expect(String(saved.contract)).toContain("<strong>مخصص</strong>");
  expect(String(saved.contract)).toContain("البند الثالث: يلتزم المستأجر بمواعيد الدخول.");
  const details = saved.details as {
    code_coupon: string | null;
    details_unit_prices: { unit_id: string; services: { name: string }[] }[];
  };
  expect(details.code_coupon).toBe(COUPON);
  const services = details.details_unit_prices.flatMap((u) => u.services.map((s) => s.name)).sort();
  expect(services).toEqual([CLEANING, MEALS].sort());
  const units = await rows("SELECT unit_id FROM reserved_units WHERE reservation_id = $1", [bookingId]);
  expect(units.map((u) => u.unit_id).sort()).toEqual([r.unitA, r.unitB].sort());
  const coupon = await one("SELECT remaining_usage FROM coupons WHERE user_id = $1 AND code = $2", [
    r.owner.id,
    COUPON,
  ]);
  expect(num(coupon.remaining_usage)).toBe(1);
  const invoice = await one("SELECT payment_methods FROM electronic_invoices WHERE id = $1", [
    saved.invoice_id,
  ]);
  const paidLines = (invoice.payment_methods as Json[]).map((p) => [p.name, num(p.amount), p.bank_id ?? null]);
  expect(paidLines).toEqual([
    ["Cash", 200, null],
    ["Bank", 150, r.bank],
  ]);

  // ---- the API: each payment line with its bank
  const shown = await api(r.owner.token, "GET", `business/reservation/${bookingId}`);
  expect(shown.status).toBe(200);
  expect((shown.body?.data as Json).payment_lines).toEqual([
    { name: "Cash", amount: "200", bank_id: null, bank_name: null, account_name: null },
    { name: "Bank", amount: "150", bank_id: r.bank, bank_name: BANK, account_name: ACCOUNT },
  ]);

  // ---- the expanded card's «معلومات الدفع»: both payments, the source, paid and remaining
  await expect(line(body, "method")).toHaveText(/طريقة الدفع\s*نقدي · Cash، تحويل بنكي/);
  await expect(line(body, "source")).toContainText("استقبال");
  const payments = line(body, "payment-line");
  await expect(payments).toHaveCount(2);
  await expect(payments.nth(0)).toContainText("نقدي · Cash");
  await expect(payments.nth(0)).toContainText("200");
  await expect(payments.nth(1)).toContainText(`تحويل بنكي — ${BANK}`);
  await expect(payments.nth(1)).toContainText("150");
  await expect(line(body, "received")).toContainText("350");
  expect(amountOf(await line(body, "remaining").locator("dd").innerText())).toBe(SAR(final - 350));
  expect(amountOf(await line(body, "final").locator("dd").innerText())).toBe(final);
  // No platform fee at the reception.
  await expect(line(body, "platform-fee")).toHaveCount(0);
  await expect(card(page, bookingId).locator('[data-status="accept"]')).toContainText("مقبول");
  await snap(page, "list-expanded-reception-payments");
  await snapOf(body.locator(`#booking-${bookingId}-payment`).locator(".."), "payment-box-reception");

  // ---- a WithU request of the same owner: the same box, with «رسوم المنصة»
  const guest = await guestAccount(mobile("88"));
  await rows("UPDATE user_ordinaries SET username = $2 WHERE id = $1", [guest.id, "ضيف المنصة"]);
  const requestId = await requestStay(guest, r.unitA, addDays(today, 40), 2);
  const fee = num((await one("SELECT tenant_commission_amount AS fee FROM reservations WHERE id = $1", [requestId])).fee);
  await page.goto(`/ar/business/bookings?booking=${requestId}`);
  const withU = page.locator(`[data-expanded-body="${requestId}"]`);
  await expect(withU).toBeVisible();
  await expect(line(withU, "source")).toContainText("عبر المنصة");
  if (fee && fee > 0) {
    await expect(line(withU, "platform-fee")).toContainText("رسوم المنصة");
    expect(amountOf(await line(withU, "platform-fee").locator("dd").innerText())).toBe(fee);
  } else {
    await expect(line(withU, "platform-fee")).toHaveCount(0);
  }
  await snapOf(withU.locator(`#booking-${requestId}-payment`).locator(".."), "payment-box-withu-platform-fee");
  await page.context().close();
});

test("2. English: the expanded card and the wizard's three steps", async ({ browser }) => {
  // A fresh minute of the owner's API budget (60 requests a minute).
  await new Promise((resolve) => setTimeout(resolve, 61_000));
  const page = await newPage(browser, "2-owner-en", { locale: "en" });
  await signIn(page, "business", r.owner.phone, "/en/business/bookings", "en");
  await page.goto(`/en/business/bookings?booking=${bookingId}`);
  const body = page.locator(`[data-expanded-body="${bookingId}"]`);
  await expect(body).toBeVisible();
  await expect(line(body, "method")).toContainText("Cash, Bank transfer");
  await expect(line(body, "source")).toContainText("Reception");
  await expect(line(body, "payment-line").nth(1)).toContainText(`Bank transfer — ${BANK}`);
  await expect(line(body, "received")).toContainText("350");
  await snap(page, "en-list-expanded-reception-payments");

  await page.goto("/en/business/bookings/new");
  await expect(page.getByRole("heading", { level: 1, name: "Add booking" })).toBeVisible();
  await page.locator("#booking-property-id").selectOption({ label: PROPERTY });
  await expect(page.locator(`[data-unit="${r.unitHour}"] input`)).toBeDisabled();
  await page.locator(`[data-unit="${r.unitB}"]`).click();
  await page.locator("#booking-from").fill(addDays(today, 20));
  await page.locator("#booking-to").fill(addDays(today, 23));
  await expect(page.locator("#booking-count")).toHaveValue("3");
  await page.locator("#booking-customer").fill("سالم");
  await page.locator(`[data-customer-option="${r.customer}"]`).click();
  await expect(page.locator("[data-guest-limit]")).toHaveText(`At most 2 companions (for the unit ${UNIT_B}).`);
  await quoteReady(page);
  await snap(page, "en-step1-booking-customer");
  await page.locator("[data-next]").click();
  await page.locator("#booking-contract-id").selectOption({ label: CONTRACT });
  await expect(page.locator("[data-contract-editor]")).toContainText("عقد جديد مخصص للاختبار");
  await quoteReady(page);
  await snap(page, "en-step2-contract-pricing");
  await page.locator("[data-next]").click();
  await page.locator('input[data-method="Cash"]').check();
  await page.locator('input[data-method="Network"]').check();
  await page.locator('[data-payment-line="Cash"] input[inputmode="decimal"]').fill("100");
  await expect(page.locator('[data-payment-totals="true"]')).toContainText("Amount paid");
  await snap(page, "en-step3-payment");
  await page.context().close();
});
