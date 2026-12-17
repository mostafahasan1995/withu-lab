import { expect, type Page } from "@playwright/test";
import {
  addDays,
  api,
  atGateway,
  closeDb,
  fakeGateway,
  type Json,
  localInstant,
  localToday,
  mobile,
  num,
  one,
  openDb,
  ordinaryToken,
  providerSays,
  rows,
  signInUser,
  snap,
  snapOf,
  test,
} from "./helpers";
import {
  COUPON,
  INSURANCE,
  MAIN_TITLE,
  OLD_COUPON,
  REQUEST_TITLE,
  seed,
  type Seed,
  USED_COUPON,
} from "./seed";

/**
 * The web booking journey (designs "booking checkout", "booking request", "payment") against the
 * real backend and web app, in Arabic at 1440 px (and 390 px), one English pass. The fake payment
 * provider's page is played by the test: it signs the provider's webhook and follows the return URL.
 * 1. instant day checkout: a guest signs in first; every price line equals the API quote, the
 *    insurance is outside the total; expired and used-up coupons are refused, a valid coupon comes
 *    before the fee and VAT; editing the dates and an optional service quote again; the terms
 *    dialog; the deposit -> provider -> pending page -> paid webhook -> success; the database has
 *    the booking accepted with the deposit received and the rest remaining; My Bookings shows paid
 *    and remaining with the arrival note;
 * 2. hour mode: the hours and the hour quote; the full amount; a failed payment -> failed page with
 *    its reason -> "إعادة المحاولة" -> paid -> success, everything received;
 * 3. on request: no payment choice, "طلب حجز" -> "request sent" page, the booking pending in the
 *    database; the host accepts (business API) -> My Bookings "ادفع الآن" -> deposit -> success;
 * 4. book for someone else: the gift form's errors, then the gift row in the database; a payment
 *    the provider cancels -> failed page;
 * 5. errors: an expired price ("تحديث السعر" quotes again) and a unit someone else just booked;
 * 6. phone width (summary first, sticky pay bar) and English.
 */

let s: Seed;
const today = localToday();
const phones = { a: mobile("5"), b: mobile("6"), c: mobile("7"), d: mobile("8"), e: mobile("9") };
const STAMP = phones.a.slice(2, 9);
/** The first scenario's paid booking (shown again at phone width and in English). */
let paid = { reservationId: "", paymentId: "" };

type Choice = {
  mode: "day" | "hour";
  from: string;
  to: string;
  adults: number;
  children?: number;
  services?: string[];
};

/** The stay page's checkout link (see `checkoutHref` of the web app). */
function checkoutPath(unitId: string, c: Choice, locale = "ar") {
  const query = new URLSearchParams({
    mode: c.mode,
    from: c.from,
    to: c.to,
    adults: String(c.adults),
    children: String(c.children ?? 0),
  });
  if (c.services?.length) query.set("services", c.services.join(","));
  return `/${locale}/stays/${unitId}/checkout?${query.toString()}`;
}

/** The quote the API gives for the same choice (anonymous: the numbers do not depend on the user). */
async function apiQuote(unitId: string, c: Choice, coupon?: string): Promise<Json> {
  const res = await api("", "POST", "reservation/CalculateTheReservationPrice", {
    reservation_source: "with_u",
    status: c.mode,
    unit_ids: [unitId],
    additional_services: c.services ?? [],
    from: c.from,
    to: c.to,
    escorts: c.adults,
    escorts_child: c.children ?? 0,
    ...(coupon ? { code_coupon: coupon } : {}),
  });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body?.data as Json;
}

const price = (page: Page) => page.locator('[data-card="price"]');
const cents = (n: number) => Math.round(n * 100) / 100;

/** The price card's lines (kind and amount, in the page's order). */
async function lines(page: Page) {
  const found = price(page).locator("[data-price] [data-price-line]");
  return found.evaluateAll((els) =>
    els.map((el) => ({
      kind: el.getAttribute("data-price-line") ?? "",
      amount: Number(el.getAttribute("data-amount")),
    })),
  );
}

/** Waits until the price card shows the quote of `quote` (its total), then checks every line. */
async function expectPrice(page: Page, quote: Json) {
  await expect(price(page).locator('[data-price-line="total"]')).toHaveAttribute(
    "data-amount",
    String(num(quote.final_price)),
  );
  const unit = (quote.details_unit_prices as Json[])[0]!;
  const shown = await lines(page);
  const of = (kind: string) => shown.filter((l) => l.kind === kind).map((l) => l.amount);
  const rent = unit.days
    ? Object.values(unit.days as Record<string, Json>).map((g) => num(g.total_price_before)!)
    : [num(unit.total_unit_price_before)!];
  expect(of("rent").sort()).toEqual(rent.sort());
  const discount = cents(num(unit.total_unit_price_before)! - num(unit.total_unit_price_after)!);
  if (discount > 0) expect(of("discount")).toEqual([discount]);
  else expect(of("discount")).toEqual([]);
  expect(of("service").sort()).toEqual((unit.services as Json[]).map((x) => num(x.price)!).sort());
  const coupon = cents(num(unit.total_unit_price)! - num(unit.price_after_coupon)!);
  if (coupon > 0) expect(of("coupon")).toEqual([coupon]);
  else expect(of("coupon")).toEqual([]);
  expect(of("fee")).toEqual([num(quote.tenant_commission_amount)]);
  expect(of("vat")).toEqual([num(quote.state_tax_amount)]);
  expect(of("total")).toEqual([num(quote.final_price)]);
  // Backend order: rent, automatic discounts, services, coupon, WithU fee, VAT, total.
  const order = shown.map((l) => l.kind).filter((k, i, all) => all.indexOf(k) === i);
  expect(order).toEqual(
    ["rent", "discount", "service", "coupon", "fee", "vat", "total"].filter((k) => order.includes(k)),
  );
  // The total is the price + WithU fee + VAT: the refundable insurance is not in it.
  const sum = num(quote.total_price)! + num(quote.tenant_commission_amount)! + num(quote.state_tax_amount)!;
  expect(Math.abs(sum - num(quote.final_price)!)).toBeLessThan(0.02);
}

/** The reservation row as the database has it. */
const reservation = (id: string) =>
  one(
    `SELECT status, received_amount, remaining_amount, final_price, gifted_to_user_ordinary_id,
       price_calculation_details->>'partial_amount' AS partial
     FROM reservations WHERE id = $1`,
    [id],
  );

/** Visible submit button of the checkout (the price card's on wide screens, the bar's on phones). */
const submit = (page: Page) => page.locator("[data-submit]:visible");

test.beforeAll(async () => {
  await openDb();
  s = await seed();
  // The guest accounts exist before the browser signs in with them.
  for (const phone of Object.values(phones)) await ordinaryToken(phone);
});

test.afterAll(async () => {
  await closeDb();
});

test("1. instant day checkout: API numbers, coupons, edits, terms, deposit -> provider -> success", async ({ page }) => {
  const choice: Choice = {
    mode: "day",
    from: addDays(today, 20),
    to: addDays(today, 23),
    adults: 2,
    children: 1,
    services: [s.services.optional],
  };
  // A guest is sent to the user sign-in and comes back to the same checkout.
  await page.goto(checkoutPath(s.main, choice));
  await expect(page).toHaveURL(/\/ar\/login\/user\?next=/);
  await signInUser(page, phones.a, checkoutPath(s.main, choice));
  await expect(page).toHaveURL(new RegExp(`/ar/stays/${s.main}/checkout\\?`));

  const quote = await apiQuote(s.main, choice);
  await expectPrice(page, quote);
  await expect(page.locator('[data-card="unit"] [data-unit-title]')).toHaveText(MAIN_TITLE);
  await expect(page.locator("[data-trip-guests]")).toHaveText("3 ضيوف · 2 بالغ · 1 طفل");
  await expect(price(page).locator("[data-insurance]")).toHaveAttribute("data-insurance", String(INSURANCE));
  await expect(page.locator(`[data-service="${s.services.required}"]`)).toBeDisabled();
  await expect(page.locator(`[data-service="${s.services.optional}"]`)).toBeChecked();
  await expect(page.locator('[data-pay-choice="deposit"] [data-amount]')).toHaveAttribute(
    "data-amount",
    String(num(quote.partial_amount)),
  );
  await expect(page.locator('[data-pay-choice="full"] [data-amount]')).toHaveAttribute(
    "data-amount",
    String(num(quote.final_price)),
  );
  await expect(page.locator("[data-pay-later]")).toHaveAttribute("data-amount", String(num(quote.balance)));
  await snap(page, "checkout-day-ar");
  await snapOf(price(page), "checkout-price-card");

  // Coupons: an expired one and one without uses left are refused; WINTER10 applies.
  const couponInput = page.locator("[data-coupon-input]");
  for (const code of [OLD_COUPON, USED_COUPON]) {
    await couponInput.fill(code);
    await page.locator('[data-coupon-action="apply"]').click();
    await expect(page.locator('[data-coupon-state="invalid"]')).toBeVisible();
  }
  await snapOf(page.locator('[data-card="coupon"]'), "coupon-invalid");
  await couponInput.fill(COUPON);
  await page.locator('[data-coupon-action="apply"]').click();
  await expect(page.locator('[data-coupon-state="applied"]')).toBeVisible();
  const withCoupon = await apiQuote(s.main, choice, COUPON);
  await expectPrice(page, withCoupon);
  expect(num(withCoupon.final_price)!).toBeLessThan(num(quote.final_price)!);
  await snap(page, "checkout-coupon-applied");

  // Every edit quotes again: no optional service, then dates one day later.
  await page.locator(`[data-service="${s.services.optional}"]`).uncheck();
  const noService = { ...choice, services: [] };
  await expectPrice(page, await apiQuote(s.main, noService, COUPON));
  await page.locator("[data-trip-edit]").click();
  const editor = page.locator('[data-dialog="trip"]');
  await expect(editor).toBeVisible();
  const moved = { ...noService, from: addDays(choice.from, 1), to: addDays(choice.to, 1) };
  await editor.locator(`[data-day="${moved.from}"]`).click();
  await editor.locator(`[data-day="${moved.to}"]`).click();
  await snapOf(editor, "trip-editor");
  await editor.locator("[data-trip-apply]").click();
  await expect(editor).toBeHidden();
  const final = await apiQuote(s.main, moved, COUPON);
  await expectPrice(page, final);
  await expect(page).toHaveURL(new RegExp(`from=${moved.from}&to=${moved.to}`));

  // Terms: required, and readable in a dialog.
  await submit(page).click();
  await expect(page.locator("[data-terms-error]")).toBeVisible();
  await page.locator('[data-terms-link="terms"]').click();
  const terms = page.locator('[data-dialog="terms"]');
  await expect(terms).toContainText("الحفاظ على أثاث الوحدة ونظافتها.");
  await expect(terms).toContainText("يسترد المبلغ كاملا عند الإلغاء");
  await snapOf(terms, "terms-dialog");
  await terms.getByRole("button", { name: "إغلاق" }).last().click();
  await page.locator("[data-terms-agree]").check();
  await page.locator("[data-note]").fill("سنصل بعد العاشرة مساءً");
  await expect(page.locator('[data-pay-choice="deposit"] input')).toBeChecked();

  // Deposit -> the provider's page -> back while it is still pending -> paid -> success.
  await fakeGateway(page);
  await submit(page).click();
  const gw = await atGateway(page);
  await snap(page, "provider-page");
  const pending = await reservation(gw.reservationId);
  expect(pending.status).toBe("payment_pending");
  const payment = await one("SELECT status, amount FROM reservation_payments WHERE id = $1", [gw.paymentId]);
  expect(payment.status).toBe("pending");
  expect(num(payment.amount)).toBe(num(final.partial_amount));
  const note = await one("SELECT note FROM reservation_notes WHERE reservation_id = $1", [gw.reservationId]);
  expect(note.note).toBe("سنصل بعد العاشرة مساءً");
  expect(gw.back.searchParams.get("choice")).toBe("deposit");

  await page.locator("#back").click();
  await expect(page.locator('[data-result="pending"]')).toBeVisible();
  await expect(page.locator("[data-booking-code]")).not.toBeEmpty();
  await snap(page, "payment-pending");
  await providerSays(gw.providerId, "paid", { amount: Number(payment.amount).toFixed(2) });
  await expect(page.locator('[data-result="success"]')).toBeVisible({ timeout: 30_000 });
  const done = await reservation(gw.reservationId);
  expect(done.status).toBe("accept");
  expect(num(done.received_amount)).toBe(num(final.partial_amount));
  expect(num(done.remaining_amount)).toBe(cents(num(done.final_price)! - num(final.partial_amount)!));
  await expect(page.locator('[data-amount-of="paid"]')).toHaveAttribute("data-amount", String(num(done.received_amount)));
  await expect(page.locator('[data-amount-of="remaining"]')).toHaveAttribute(
    "data-amount",
    String(num(done.remaining_amount)),
  );
  await expect(page.locator("[data-remaining-note]")).toBeVisible();
  await snap(page, "payment-success");
  paid = { reservationId: gw.reservationId, paymentId: gw.paymentId };

  // My Bookings: confirmed, paid and remaining with the arrival note.
  await page.locator("[data-my-bookings]").click();
  await expect(page).toHaveURL(/\/ar\/account\/bookings$/);
  await expect(page.locator(`[data-booking="${gw.reservationId}"] [data-status="accept"]`)).toHaveText("مؤكد");
  await page.goto(`/ar/account/bookings/${gw.reservationId}`);
  await expect(page.locator('[data-booking-payment="paid"]')).toBeVisible();
  await expect(page.locator('[data-money-of="remaining"]')).toHaveAttribute("data-amount", String(num(done.remaining_amount)));
  await expect(page.locator("[data-remaining-note]")).toHaveText("المتبقي يُدفع للمؤجر عند الوصول.");
  await snap(page, "my-booking-paid");
});

test("2. hour mode: hour quote, full amount, failed payment -> retry -> success", async ({ page }) => {
  const day = addDays(today, 30);
  const choice: Choice = { mode: "hour", from: `${day} 16:00:00`, to: `${day} 19:00:00`, adults: 1 };
  await signInUser(page, phones.b, checkoutPath(s.main, choice));
  const quote = await apiQuote(s.main, choice);
  await expectPrice(page, quote);
  await expect(page.locator("[data-checkout]")).toHaveAttribute("data-mode", "hour");
  await expect(page.locator("[data-trip-hours]")).toHaveText("4:00 م - 7:00 م");
  await expect(price(page).locator('[data-price-line="rent"]')).toHaveCount(1);
  await page.locator('[data-pay-choice="full"]').click();
  await expect(page.locator("[data-pay-later]")).toHaveCount(0);
  await snap(page, "checkout-hour");

  await page.locator("[data-terms-agree]").check();
  await fakeGateway(page);
  await submit(page).click();
  const gw = await atGateway(page);
  expect(gw.back.searchParams.get("choice")).toBe("full");
  const first = await one("SELECT amount FROM reservation_payments WHERE id = $1", [gw.paymentId]);
  expect(num(first.amount)).toBe(num(quote.final_price));
  const booked = await one("SELECT rent_type, num_hours FROM reservations WHERE id = $1", [gw.reservationId]);
  expect(booked).toMatchObject({ rent_type: "hour", num_hours: 3 });

  // The provider refuses the card: the failed page names the reason and offers a retry.
  await providerSays(gw.providerId, "failed", { reason: "card_declined" });
  await page.locator("#back").click();
  await expect(page.locator('[data-result="failed"]')).toBeVisible();
  await expect(page.locator('[data-failure-reason="card_declined"]')).toBeVisible();
  await expect(page.locator("[data-result-notice]")).toContainText("لديك 24 ساعة لإتمام الدفع.");
  expect((await reservation(gw.reservationId)).status).toBe("payment_pending");
  await snap(page, "payment-failed");

  await page.locator('[data-retry="full"]').click();
  const again = await atGateway(page);
  expect(again.paymentId).not.toBe(gw.paymentId);
  expect(again.reservationId).toBe(gw.reservationId);
  await providerSays(again.providerId, "paid");
  await page.locator("#back").click();
  await expect(page.locator('[data-result="success"]')).toBeVisible();
  const done = await reservation(gw.reservationId);
  expect(done.status).toBe("accept");
  expect(num(done.received_amount)).toBe(num(done.final_price));
  expect(num(done.remaining_amount)).toBe(0);
  await expect(page.locator("[data-remaining-note]")).toHaveCount(0);
  const payments = await rows(
    "SELECT status FROM reservation_payments WHERE reservation_id = $1 ORDER BY created_at",
    [gw.reservationId],
  );
  expect(payments.map((p) => p.status)).toEqual(["failed", "paid"]);
  await snap(page, "retry-success");
});

test("3. on request: request sent, the host accepts, pay now from My Bookings", async ({ page }) => {
  const choice: Choice = { mode: "day", from: addDays(today, 40), to: addDays(today, 42), adults: 2 };
  await signInUser(page, phones.c, checkoutPath(s.request, choice));
  await expectPrice(page, await apiQuote(s.request, choice));
  await expect(page.locator("[data-pay-choices]")).toHaveCount(0);
  await expect(page.locator("[data-request-note]")).toBeVisible();
  await expect(price(page).locator("[data-insurance]")).toHaveCount(0);
  await expect(submit(page)).toHaveText(/طلب حجز/);
  await snap(page, "checkout-request");

  await page.locator("[data-terms-agree]").check();
  await submit(page).click();
  await page.waitForURL(/\/ar\/booking\/requested\?reservation_id=/);
  const id = new URL(page.url()).searchParams.get("reservation_id") ?? "";
  await expect(page.locator('[data-result="requested"]')).toBeVisible();
  await expect(page.locator("h1")).toHaveText("تم إرسال طلبك للمضيف");
  await expect(page.locator("[data-result-badge]")).toHaveText("بانتظار موافقة المضيف");
  await expect(page.locator("[data-result-unit]")).toHaveText(REQUEST_TITLE);
  await snap(page, "request-sent");
  const waiting = await reservation(id);
  expect(waiting.status).toBe("pending");
  expect(num(waiting.received_amount)).toBe(0);
  expect((await rows("SELECT id FROM reservation_payments WHERE reservation_id = $1", [id])).length).toBe(0);

  // The host accepts the request through the business API.
  const accepted = await api(s.owner2.token, "GET", `business/reservation/accept/${id}`);
  expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
  expect((await reservation(id)).status).toBe("payment_pending");

  await page.locator("[data-my-bookings]").click();
  const card = page.locator(`[data-booking="${id}"]`);
  await expect(card.locator('[data-status="payment_pending"]')).toHaveText("بانتظار الدفع");
  await expect(card.locator(`[data-pay-now="${id}"]`)).toHaveText("ادفع الآن");
  await snap(page, "my-bookings-pay-now");
  await card.locator(`[data-pay-now="${id}"]`).click();
  const dialog = page.locator('[data-dialog="pay-now"]');
  await expect(dialog.locator("[data-pay-choice]")).toHaveCount(2);
  const partial = num(waiting.partial)!;
  await expect(dialog.locator('[data-pay-choice="deposit"] [data-amount]')).toHaveAttribute("data-amount", String(partial));
  await snapOf(dialog, "pay-now-dialog");
  await fakeGateway(page);
  await dialog.locator("[data-pay-submit]").click();
  const gw = await atGateway(page);
  expect(gw.reservationId).toBe(id);
  await providerSays(gw.providerId, "paid");
  await page.locator("#back").click();
  await expect(page.locator('[data-result="success"]')).toBeVisible();
  const done = await reservation(id);
  expect(done.status).toBe("accept");
  expect(num(done.received_amount)).toBe(partial);
  expect(num(done.remaining_amount)).toBeGreaterThan(0);
  await snap(page, "request-paid-success");
  await page.goto(`/ar/account/bookings/${id}`);
  await expect(page.locator('[data-status-badge] [data-status="accept"]')).toHaveText("مؤكد");
  await expect(page.locator("[data-remaining-note]")).toBeVisible();
  await snap(page, "request-booking-details");
});

test("4. book for someone else: the gift form, the gift in the database, a cancelled payment", async ({ page }) => {
  const choice: Choice = { mode: "day", from: addDays(today, 50), to: addDays(today, 51), adults: 1 };
  await signInUser(page, phones.d, checkoutPath(s.main, choice));
  await expectPrice(page, await apiQuote(s.main, choice));
  await page.locator("[data-gift-toggle]").check();
  await page.locator("[data-terms-agree]").check();
  await submit(page).click();
  const form = page.locator("[data-gift-form]");
  await expect(form.locator("[data-field-error]")).toHaveCount(2);
  await snapOf(page.locator('[data-card="gift"]'), "gift-errors");

  // Not phones.e (05…9): since QA batch 2 both are stored as 9665…, the gift would find that account.
  const giftPhone = `5${STAMP}4`;
  const identity = `1${STAMP}12`;
  await form.locator('input[name="gift-name"]').fill("محمد علي");
  await form.locator('input[name="gift-company"]').fill("شركة النخيل");
  await form.locator('input[name="gift-phone"]').fill(giftPhone);
  await form.locator('input[name="gift-identity"]').fill(identity);
  await page.locator('[data-pay-choice="full"]').click();
  await snap(page, "checkout-gift");
  await fakeGateway(page);
  await submit(page).click();
  const gw = await atGateway(page);
  const receiver = await one(
    "SELECT id, username, company_name, identity_residence FROM user_ordinaries WHERE phone = $1",
    [`966${giftPhone}`],
  );
  expect(receiver).toMatchObject({ username: "محمد علي", company_name: "شركة النخيل", identity_residence: identity });
  expect((await reservation(gw.reservationId)).gifted_to_user_ordinary_id).toBe(receiver.id);

  await providerSays(gw.providerId, "cancelled");
  await page.locator("#back").click();
  await expect(page.locator('[data-result="failed"]')).toBeVisible();
  await expect(page.locator('[data-retry="full"]')).toBeVisible();
  await snap(page, "payment-cancelled");
});

test("5. errors: an expired price is refreshed, a unit someone else just booked", async ({ page }) => {
  const choice: Choice = { mode: "day", from: addDays(today, 60), to: addDays(today, 62), adults: 2 };
  await signInUser(page, phones.e, checkoutPath(s.main, choice));
  await expectPrice(page, await apiQuote(s.main, choice));
  const guest = await one("SELECT id FROM user_ordinaries WHERE phone = $1", [`966${phones.e.slice(1)}`]);
  const latest = () =>
    one("SELECT id FROM reservation_prices WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 1", [guest.id]);
  const snapshot = await latest();
  // More than 30 minutes later: the price snapshot has expired.
  await rows("UPDATE reservation_prices SET expires_at = now() - interval '1 minute' WHERE id = $1", [snapshot.id]);
  await page.locator("[data-terms-agree]").check();
  await submit(page).click();
  await expect(page.locator('[data-problem="expired"]')).toBeVisible();
  await snap(page, "error-expired");
  await page.locator("[data-refresh-price]").click();
  await expect(page.locator("[data-problem]")).toHaveCount(0);
  await expect.poll(async () => (await latest()).id).not.toBe(snapshot.id);
  await expect(submit(page)).toBeEnabled();

  // Someone else books the same nights now.
  const other = await one(
    "INSERT INTO reservations (id, status, booking_status, updated_at) VALUES (gen_random_uuid(), 'accept', 'confirmed', now()) RETURNING id",
  );
  await rows(
    `INSERT INTO reserved_units (id, reservation_id, unit_id, "from", "to", day_hour, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, now())`,
    [
      other.id,
      s.main,
      localInstant(choice.from),
      localInstant(addDays(choice.from, 1)),
      JSON.stringify([
        { day: choice.from, hours: [] },
        { day: addDays(choice.from, 1), hours: [] },
      ]),
    ],
  );
  await submit(page).click();
  await expect(page.locator('[data-problem="taken"]')).toBeVisible();
  await expect(page.locator('[data-problem="taken"] a')).toHaveAttribute("href", new RegExp(`/stays/${s.main}$`));
  await snap(page, "error-taken");
  const mine = await rows("SELECT id FROM reservations WHERE user_ordinary_id = $1", [guest.id]);
  expect(mine).toHaveLength(0);
});

test.describe("phone width", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("6. phone width and English: summary first, sticky pay bar, result pages", async ({ page }) => {
    const choice: Choice = { mode: "day", from: addDays(today, 70), to: addDays(today, 72), adults: 2, children: 1 };
    await signInUser(page, phones.a, checkoutPath(s.main, choice));
    await expectPrice(page, await apiQuote(s.main, choice));
    const bar = page.locator("[data-pay-bar]");
    await expect(bar).toBeVisible();
    await expect(bar.locator('[data-submit="pay"]')).toBeVisible();
    // The price card comes before the unit card on phones.
    const top = async (name: string) => (await page.locator(`[data-card="${name}"]`).boundingBox())!.y;
    expect(await top("price")).toBeLessThan(await top("unit"));
    await snap(page, "phone-checkout", false);
    await snap(page, "phone-checkout-full");

    await page.goto(`/ar/booking/payment?reservation_id=${paid.reservationId}&payment_id=${paid.paymentId}&choice=deposit`);
    await expect(page.locator('[data-result="success"]')).toBeVisible();
    await snap(page, "phone-payment-success");

    // English.
    await page.goto(checkoutPath(s.main, choice, "en"));
    await expect(page.locator("h1")).toHaveText("Review your booking details");
    await expect(page.locator("[data-trip-guests]")).toHaveText("3 guests · 2 adults · 1 child");
    await expectPrice(page, await apiQuote(s.main, choice));
    await snap(page, "phone-checkout-en");
    await page.setViewportSize({ width: 1440, height: 900 });
    await snap(page, "checkout-en");
    await page.goto(`/en/booking/payment?reservation_id=${paid.reservationId}&payment_id=${paid.paymentId}&choice=deposit`);
    await expect(page.locator("h1")).toHaveText("Your booking is confirmed!");
    await snap(page, "payment-success-en");
    await page.goto(`/en/account/bookings/${paid.reservationId}`);
    await expect(page.locator('[data-booking-payment="paid"]')).toContainText("Paid");
    await snap(page, "my-booking-en");
  });
});
