import { expect, test, type Page } from "@playwright/test";
import {
  acceptByApi,
  addDays,
  atGateway,
  closeDb,
  fakeGateway,
  localToday,
  newPage,
  num,
  openDb,
  providerSays,
  requestStay,
  reservation,
  rows,
  runUnpaidJob,
  signIn,
  snap,
  snapOf,
} from "./helpers";
import { side, UNIT_TITLE, type Side } from "./seed";

/**
 * The owner's booking requests (design A-12: accept / refuse) and the guest's "حجوزاتي" (pay now,
 * the countdown, the pay window and the payment result windows, design "user bookings"), against
 * the real backend and web app, in Arabic at 1440 px, with one English and phone pass. The fake
 * payment provider's page is played by the test: it signs the provider's webhook and follows the
 * return URL, which now leads back to "حجوزاتي".
 * 1. a request -> the owner accepts (confirmation) -> the owner's card waits for the payment with
 *    its countdown -> the guest sees "ادفع الآن" and the countdown of the server's deadline ->
 *    pays the deposit -> the confirming window -> the confirmed window (paid / remaining) -> the
 *    guest's card is confirmed with the arrival note -> the owner sees «مقبول»;
 * 2. the owner refuses (the designed dialog, with a reason) -> «ملغي، تم رفض الطلب من المؤجر» ->
 *    the guest sees «ملغي»; the backend's refusals of an accept, in Arabic (arrival passed, dates
 *    taken); the ⋮ menu's cancel of a request is the same refusal; accept from the details page;
 * 3. a failed payment -> the failed window -> «اعادة المحاولة» -> paid -> the confirmed window;
 * 4. the deadline passes (moved into the past in the database, as if 24 hours went by) -> the
 *    countdown ends at 00 : 00 : 00 -> the backend's unpaid job cancels it -> the guest sees «ملغي»;
 * 5. English, the guest at phone width and the owner's card waiting for the payment.
 */

const today = localToday();
const SAR = (n: number) => Math.round(n * 100) / 100;

test.beforeAll(async () => {
  await openDb();
});

test.afterAll(async () => {
  await closeDb();
});

/** The card of a booking in a list (business or "حجوزاتي"). */
const card = (page: Page, id: string) => page.locator(`li[data-booking="${id}"]`);

/** Expands a card (its chevron link) and waits for its details. */
async function expand(page: Page, id: string) {
  await card(page, id).locator("a[aria-expanded]").click();
  await expect(card(page, id).locator(`[data-expanded-body="${id}"]`)).toBeVisible();
}

/** The `data-countdown` seconds shown, against the seconds left to the database's deadline. */
async function expectCountdownOf(page: Page, id: string) {
  const row = await reservation(id);
  const due = new Date(String(row.payment_due_at)).getTime();
  const timer = card(page, id).locator("[data-countdown]").first();
  await expect(timer).toHaveText(/^\d{2} : \d{2} : \d{2}$/);
  const shown = Number(await timer.getAttribute("data-countdown"));
  expect(Math.abs(shown - (due - Date.now()) / 1000)).toBeLessThan(15);
  return shown;
}

test("1. accept -> countdown -> pay the deposit -> confirming and confirmed windows -> «مقبول»", async ({ browser }) => {
  const s: Side = await side(1, { owner: "أحمد عبدالله", guest: "سالم السالم" });
  const id = await requestStay(s.guest, s.unit, addDays(today, 30));
  const waiting = await reservation(id);
  expect(waiting.status).toBe("pending");
  expect(waiting.payment_due_at).toBeNull();

  // ---- the owner accepts
  const owner = await newPage(browser, "1-owner");
  await signIn(owner, "business", s.owner.phone, "/ar/business/bookings");
  await expect(card(owner, id).locator('[data-status="pending"]')).toHaveText("بالانتظار");
  // The request's buttons show on its expanded card only (design A-12 00 / 01).
  await expect(owner.locator(`[data-request-actions="${id}"]`)).toHaveCount(0);
  await snap(owner, "owner-list");
  await expand(owner, id);
  const actions = owner.locator(`[data-request-actions="${id}"]`);
  await expect(actions.locator('[data-request-action="accept"]')).toHaveText("قبول");
  await expect(actions.locator('[data-request-action="refuse"]')).toHaveText("رفض");
  await snap(owner, "owner-request-expanded");
  await actions.locator('[data-request-action="accept"]').click();
  const confirm = owner.locator('[data-request-dialog="accept"]');
  await expect(confirm).toContainText("سيتم قبول الطلب وتغيير حالته إلى «بانتظار الدفع»");
  await expect(confirm.locator(`[data-request-card="${id}"]`)).toContainText("سالم السالم");
  await snapOf(confirm, "owner-accept-confirm");
  const started = Date.now();
  await confirm.locator('[data-request-confirm="accept"]').click();
  await expect(card(owner, id).locator('[data-status="payment_pending"]')).toHaveText("بانتظار الدفع");
  const accepted = await reservation(id);
  expect(accepted.status).toBe("payment_pending");
  // 24 hours from the acceptance (owner decision 1), stored with the booking.
  const due = new Date(String(accepted.payment_due_at)).getTime();
  expect(due - started).toBeGreaterThan(24 * 3_600_000 - 60_000);
  expect(due - started).toBeLessThan(24 * 3_600_000 + 60_000);
  const ownerBanner = card(owner, id).locator('[data-banner="payment_due"]');
  await expect(ownerBanner).toContainText("بانتظار الدفع");
  await expect(ownerBanner).toContainText("ويُلغى الحجز تلقائياً إذا لم يتم الدفع خلال 24 ساعة");
  await expectCountdownOf(owner, id);
  await expect(owner.locator(`[data-request-actions="${id}"]`)).toHaveCount(0);
  await snap(owner, "owner-accepted-countdown");

  // ---- the guest sees the countdown and pays the deposit
  const guest = await newPage(browser, "1-guest");
  await signIn(guest, "user", s.guest.phone, "/ar/account/bookings");
  const mine = card(guest, id);
  await expect(mine.locator('[data-status="payment_pending"]')).toHaveText("بانتظار الدفع");
  await expect(mine.locator(`[data-pay-now="${id}"]`)).toHaveText("ادفع الآن");
  const notice = mine.locator('[data-banner="payment_due"]');
  await expect(notice).toContainText("تم قبول طلب الحجز");
  await expect(notice).toContainText("أكمل الدفع قبل انتهاء المهلة لتأكيد إقامتك.");
  const first = await expectCountdownOf(guest, id);
  await expect(mine.locator("[data-countdown]")).not.toHaveAttribute("data-countdown", String(first));
  await snap(guest, "guest-pay-now-countdown");
  await expand(guest, id);
  await snap(guest, "guest-expanded-waiting");

  await mine.locator(`[data-pay-now="${id}"]`).click();
  const pay = guest.locator('[data-dialog="pay-now"]');
  await expect(pay).toContainText("اتمام الدفع");
  await expect(pay).toContainText("الدفع من اجل الحجز");
  await expect(pay.locator("[data-pay-unit-title]")).toHaveText(UNIT_TITLE);
  await expect(pay.locator("[data-pay-unit]")).toContainText("جدة · حي الشاطئ");
  await expect(pay.locator("[data-pay-unit]")).toContainText("4.6");
  const partial = num(accepted.partial)!;
  const final = num(accepted.final_price)!;
  await expect(pay.locator('[data-pay-choice="deposit"] [data-amount]')).toHaveAttribute(
    "data-amount",
    String(partial),
  );
  await expect(pay.locator('[data-pay-choice="full"] [data-amount]')).toHaveAttribute(
    "data-amount",
    String(final),
  );
  await expect(pay.locator("[data-pay-later]")).toHaveAttribute("data-amount", String(SAR(final - partial)));
  await snapOf(pay, "guest-pay-window");
  await fakeGateway(guest);
  await pay.locator("[data-pay-submit]").click();
  const gw = await atGateway(guest);
  expect(gw.reservationId).toBe(id);
  // Owner decision 3: a payment from "حجوزاتي" comes back to "حجوزاتي".
  expect(gw.back.pathname).toBe("/ar/account/bookings");
  expect(gw.back.searchParams.get("choice")).toBe("deposit");
  await snap(guest, "gateway");

  // Back before the provider confirmed: the confirming window, read again every few seconds.
  await guest.locator("#back").click();
  const result = guest.locator('[data-dialog="payment-result"]');
  await expect(result.locator('[data-result="pending"]')).toBeVisible();
  await expect(result.locator("h1")).toHaveText("جارٍ تأكيد عملية الدفع");
  await expect(result.locator("[data-booking-code]")).toHaveText(/^BN\d+$/);
  await snap(guest, "guest-window-confirming");
  await providerSays(gw.providerId, "paid");
  await expect(result.locator('[data-result="success"]')).toBeVisible();
  await expect(result.locator("h1")).toHaveText("تم تأكيد حجزك!");
  await expect(result.locator('[data-amount-of="paid"]')).toHaveAttribute("data-amount", String(partial));
  await expect(result.locator('[data-amount-of="remaining"]')).toHaveAttribute(
    "data-amount",
    String(SAR(final - partial)),
  );
  await snap(guest, "guest-window-confirmed");
  const paid = await reservation(id);
  expect(paid.status).toBe("accept");
  expect(num(paid.received_amount)).toBe(partial);
  expect(num(paid.remaining_amount)).toBe(SAR(final - partial));
  expect(paid.payment_due_at).not.toBeNull();

  // "عرض حجوزاتي" closes the window; the card is confirmed with the arrival note.
  await result.locator("[data-my-bookings]").click();
  await expect(guest.locator('[data-dialog="payment-result"]')).toHaveCount(0);
  await expect(card(guest, id).locator('[data-status="accept"]')).toHaveText("مؤكد");
  await expect(card(guest, id).locator(`[data-pay-now="${id}"]`)).toHaveCount(0);
  await expect(card(guest, id).locator('[data-banner="payment_due"]')).toHaveCount(0);
  await expand(guest, id);
  await expect(card(guest, id).locator("[data-remaining-note]")).toHaveText(
    "يتم دفع المبلغ المتبقي للمؤجر عند الوصول",
  );
  await snap(guest, "guest-confirmed-remaining-note");

  // ---- the owner sees it accepted
  await owner.reload();
  await expect(card(owner, id).locator('[data-status="accept"]')).toHaveText("مقبول");
  await expect(card(owner, id).locator('[data-banner="payment_due"]')).toHaveCount(0);
  await snap(owner, "owner-accepted-paid");
  await owner.context().close();
  await guest.context().close();
});

test("2. refuse with a reason -> «ملغي»; accept refusals in Arabic; menu cancel; details page", async ({ browser }) => {
  const s = await side(2, { owner: "سارة الشهري", guest: "محمد علي" });
  const refused = await requestStay(s.guest, s.unit, addDays(today, 20));
  const late = await requestStay(s.guest, s.unit, addDays(today, 25));
  const first = await requestStay(s.guest, s.unit, addDays(today, 40));
  const rival = await requestStay(s.guest, s.unit, addDays(today, 40));
  const viaPage = await requestStay(s.guest, s.unit, addDays(today, 50));

  const owner = await newPage(browser, "2-owner");
  await signIn(owner, "business", s.owner.phone, "/ar/business/bookings");

  // ---- refuse: the designed dialog (A-12 04) with an optional reason
  await expand(owner, refused);
  await owner.locator(`[data-request-actions="${refused}"] [data-request-action="refuse"]`).click();
  const dialog = owner.locator('[data-request-dialog="refuse"]');
  await expect(dialog.locator("h2")).toHaveText("إلغاء الحجز");
  await expect(dialog).toContainText("سيتم رفض طلب الحجز وتغيير حالته إلى «ملغي».");
  await expect(dialog.locator(`[data-request-card="${refused}"]`)).toContainText("محمد علي");
  await expect(dialog.locator('[data-request-confirm="refuse"]')).toHaveText("الغاء الحجز");
  await snapOf(dialog, "owner-refuse-dialog");
  const reason = "الوحدة مغلقة للصيانة في هذه التواريخ";
  await dialog.locator("[data-refusal-reason-input]").fill(reason);
  await snapOf(dialog, "owner-refuse-dialog-reason");
  await dialog.locator('[data-request-confirm="refuse"]').click();
  await expect(card(owner, refused).locator('[data-status="cancel"]')).toHaveText("ملغي");
  const banner = card(owner, refused).locator('[data-banner="refused"]');
  await expect(banner).toContainText("ملغي");
  await expect(banner).toContainText("تم رفض الطلب من المؤجر");
  await expect(banner.locator("[data-refusal-reason]")).toHaveText(`السبب: ${reason}`);
  await snap(owner, "owner-refused-banner");
  const saved = await reservation(refused);
  expect(saved.status).toBe("cancel");
  expect(saved.refused_at).not.toBeNull();
  expect(saved.refusal_reason).toBe(reason);
  expect((await rows("SELECT id FROM reserved_units WHERE reservation_id = $1", [refused])).length).toBe(0);

  // ---- accept refusals, translated by the backend: the arrival time passed
  await rows(`UPDATE reservations SET "from" = now() - interval '1 hour' WHERE id = $1`, [late]);
  await owner.goto("/ar/business/bookings");
  await expand(owner, late);
  await owner.locator(`[data-request-actions="${late}"] [data-request-action="accept"]`).click();
  const lateDialog = owner.locator('[data-request-dialog="accept"]');
  await lateDialog.locator('[data-request-confirm="accept"]').click();
  await expect(lateDialog.locator('[role="alert"]')).toHaveText("لا يمكن قبول الطلب لأن موعد الوصول قد مضى.");
  await snapOf(lateDialog, "owner-accept-refused-passed");
  await lateDialog.getByRole("button", { name: "رجوع" }).click();
  expect((await reservation(late)).status).toBe("pending");

  // ---- the dates are held by another accepted request
  await acceptByApi(s.owner, first);
  await owner.goto("/ar/business/bookings");
  await expand(owner, rival);
  await owner.locator(`[data-request-actions="${rival}"] [data-request-action="accept"]`).click();
  const rivalDialog = owner.locator('[data-request-dialog="accept"]');
  await rivalDialog.locator('[data-request-confirm="accept"]').click();
  await expect(rivalDialog.locator('[role="alert"]')).toHaveText("الوحدة لم تعد متاحة للحجز في هذه التواريخ.");
  await snapOf(rivalDialog, "owner-accept-refused-taken");
  await rivalDialog.getByRole("button", { name: "رجوع" }).click();
  expect((await reservation(rival)).status).toBe("pending");

  // ---- the ⋮ menu's cancel of a request is the same refusal dialog (design 00 menu)
  await card(owner, rival).getByRole("button", { name: /خيارات الحجز/ }).click();
  const menu = card(owner, rival).getByRole("menu");
  await expect(menu).toContainText("تفاصيل");
  await expect(menu).toContainText("الغاء");
  await snap(owner, "owner-row-menu", false);
  await menu.getByRole("menuitem", { name: "الغاء" }).click();
  await expect(owner.locator('[data-request-dialog="refuse"]')).toBeVisible();
  await owner.locator('[data-request-dialog="refuse"]').getByRole("button", { name: "رجوع" }).click();
  expect((await reservation(rival)).status).toBe("pending");

  // ---- accept from the booking's own page
  await owner.goto(`/ar/business/bookings/${viaPage}`);
  await expect(owner.locator(`[data-request-actions="${viaPage}"]`)).toBeVisible();
  await snap(owner, "owner-details-request");
  await owner.locator(`[data-request-actions="${viaPage}"] [data-request-action="accept"]`).click();
  await owner.locator('[data-request-confirm="accept"]').click();
  await expect(owner.locator('[data-banner="payment_due"]')).toContainText("بانتظار الدفع");
  await expect(owner.locator(`[data-request-actions="${viaPage}"]`)).toHaveCount(0);
  expect((await reservation(viaPage)).status).toBe("payment_pending");
  await snap(owner, "owner-details-accepted");

  // ---- the guest sees the refusal as «ملغي», without "ادفع الآن"
  const guest = await newPage(browser, "2-guest");
  await signIn(guest, "user", s.guest.phone, "/ar/account/bookings");
  await expect(card(guest, refused).locator('[data-status="cancel"]')).toHaveText("ملغي");
  await expect(card(guest, refused).locator(`[data-pay-now="${refused}"]`)).toHaveCount(0);
  await expect(card(guest, first).locator(`[data-pay-now="${first}"]`)).toBeVisible();
  await snap(guest, "guest-refused-cancelled");
  await owner.context().close();
  await guest.context().close();
});

test("3. a failed payment -> the failed window -> «اعادة المحاولة» -> paid -> confirmed", async ({ browser }) => {
  const s = await side(3, { owner: "خالد العتيبي", guest: "نورة القحطاني" });
  const id = await requestStay(s.guest, s.unit, addDays(today, 35), 2);
  await acceptByApi(s.owner, id);
  const accepted = await reservation(id);
  const final = num(accepted.final_price)!;

  const guest = await newPage(browser, "3-guest");
  await signIn(guest, "user", s.guest.phone, "/ar/account/bookings");
  await fakeGateway(guest);
  await card(guest, id).locator(`[data-pay-now="${id}"]`).click();
  const pay = guest.locator('[data-dialog="pay-now"]');
  await pay.locator('[data-pay-choice="full"]').click();
  await expect(pay.locator("[data-pay-later]")).toHaveCount(0);
  await snapOf(pay, "guest-pay-window-full");
  await pay.locator("[data-pay-submit]").click();
  const gw = await atGateway(guest);
  expect(gw.back.searchParams.get("choice")).toBe("full");
  await providerSays(gw.providerId, "failed", { reason: "card_declined" });
  await guest.locator("#back").click();
  const result = guest.locator('[data-dialog="payment-result"]');
  await expect(result.locator('[data-result="failed"]')).toBeVisible();
  await expect(result.locator("h1")).toHaveText("لم تكتمل عملية الدفع");
  await expect(result.locator("[data-result-badge]")).toHaveText("بانتظار الدفع");
  await expect(result.locator("[data-result-notice]")).toContainText("لديك 24 ساعة لإتمام الدفع.");
  await expect(result.locator('[data-retry="full"]')).toHaveText("إعادة المحاولة");
  await snap(guest, "guest-window-failed");
  expect((await reservation(id)).status).toBe("payment_pending");

  await result.locator('[data-retry="full"]').click();
  const again = await atGateway(guest);
  expect(again.paymentId).not.toBe(gw.paymentId);
  expect(again.back.pathname).toBe("/ar/account/bookings");
  await providerSays(again.providerId, "paid");
  await guest.locator("#back").click();
  await expect(result.locator('[data-result="success"]')).toBeVisible();
  await expect(result.locator('[data-amount-of="paid"]')).toHaveAttribute("data-amount", String(final));
  await snap(guest, "guest-window-retry-confirmed");
  const done = await reservation(id);
  expect(done.status).toBe("accept");
  expect(num(done.received_amount)).toBe(final);
  const payments = await rows(
    "SELECT status FROM reservation_payments WHERE reservation_id = $1 ORDER BY created_at",
    [id],
  );
  expect(payments.map((p) => p.status)).toEqual(["failed", "paid"]);
  await guest.context().close();
});

test("4. the deadline passes -> the countdown ends -> the unpaid job cancels -> «ملغي»", async ({ browser }) => {
  const s = await side(4, { owner: "فهد الدوسري", guest: "ريم الحربي" });
  const id = await requestStay(s.guest, s.unit, addDays(today, 45), 2);
  const other = await requestStay(s.guest, s.unit, addDays(today, 55), 2);
  await acceptByApi(s.owner, id);
  await acceptByApi(s.owner, other);

  const guest = await newPage(browser, "4-guest");
  await signIn(guest, "user", s.guest.phone, "/ar/account/bookings");
  await expectCountdownOf(guest, id);
  await snap(guest, "guest-deadline-start");

  // Time moves on: 23:59:52 of the 24 hours went by (the deadline is 8 seconds away).
  await rows(`UPDATE reservations SET payment_due_at = now() + interval '8 seconds' WHERE id = $1`, [id]);
  await guest.reload();
  await expect(card(guest, id).locator("[data-countdown]")).toHaveText(/^00 : 00 : 0\d$/);
  await expect(card(guest, id).locator("[data-countdown]")).toHaveText("00 : 00 : 00", { timeout: 30_000 });
  await snap(guest, "guest-deadline-zero");

  // The job (every 15 minutes in the API) runs now: the booking past its deadline is cancelled.
  const job = runUnpaidJob();
  expect(job.cancelled).toBeGreaterThanOrEqual(1);
  const cancelled = await reservation(id);
  expect(cancelled.status).toBe("cancel");
  expect(cancelled.refused_at).toBeNull();
  expect((await rows("SELECT id FROM reserved_units WHERE reservation_id = $1", [id])).length).toBe(0);
  // The other booking still has its hours: untouched.
  expect((await reservation(other)).status).toBe("payment_pending");

  await guest.reload();
  await expect(card(guest, id).locator('[data-status="cancel"]')).toHaveText("ملغي");
  await expect(card(guest, id).locator(`[data-pay-now="${id}"]`)).toHaveCount(0);
  await expect(card(guest, id).locator('[data-banner="payment_due"]')).toHaveCount(0);
  await expect(card(guest, other).locator(`[data-pay-now="${other}"]`)).toBeVisible();
  await snap(guest, "guest-deadline-cancelled");

  const owner = await newPage(browser, "4-owner");
  await signIn(owner, "business", s.owner.phone, `/ar/business/bookings?booking=${id}`);
  await expect(card(owner, id).locator('[data-status="cancel"]')).toHaveText("ملغي");
  // Cancelled for want of payment: no refusal note.
  await expect(card(owner, id).locator('[data-banner="refused"]')).toHaveCount(0);
  await snap(owner, "owner-deadline-cancelled");
  await owner.context().close();
  await guest.context().close();
});

test("5. English: the guest at phone width (countdown, pay window), the owner's waiting card", async ({ browser }) => {
  const s = await side(5, { owner: "Ahmed Abdullah", guest: "Salem Alsalem" });
  const id = await requestStay(s.guest, s.unit, addDays(today, 60));
  const open = await requestStay(s.guest, s.unit, addDays(today, 70));
  await acceptByApi(s.owner, id);

  const guest = await newPage(browser, "5-guest-phone-en", {
    viewport: { width: 390, height: 844 },
    locale: "en",
  });
  await signIn(guest, "user", s.guest.phone, "/en/account/bookings", "en");
  const mine = card(guest, id);
  await expect(mine.locator(`[data-pay-now="${id}"]`)).toHaveText("Pay now");
  await expect(mine.locator('[data-banner="payment_due"]')).toContainText("Your booking request was accepted");
  await expectCountdownOf(guest, id);
  await snap(guest, "en-phone-guest-countdown");
  await mine.locator(`[data-pay-now="${id}"]`).click();
  const pay = guest.locator('[data-dialog="pay-now"]');
  await expect(pay).toContainText("Complete payment");
  await expect(pay).toContainText("Unit summary");
  await snap(guest, "en-phone-guest-pay-window", false);

  const owner = await newPage(browser, "5-owner-en", { locale: "en" });
  await signIn(owner, "business", s.owner.phone, `/en/business/bookings?booking=${id}`, "en");
  await expect(card(owner, id).locator('[data-banner="payment_due"]')).toContainText("Awaiting payment");
  await snap(owner, "en-owner-waiting-countdown");
  await owner.goto(`/en/business/bookings?booking=${open}`);
  await expect(owner.locator(`[data-request-actions="${open}"] [data-request-action="accept"]`)).toHaveText("Accept");
  await owner.locator(`[data-request-actions="${open}"] [data-request-action="refuse"]`).click();
  await expect(owner.locator('[data-request-dialog="refuse"] h2')).toHaveText("Cancel booking");
  await snap(owner, "en-owner-refuse-dialog", false);
  await owner.context().close();
  await guest.context().close();
});
