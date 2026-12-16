import { expect, type Locator, type Page } from "@playwright/test";
import { api, closeDb, type Json, one, openDb, rows, signIn, snap, snapOf, test } from "./helpers";
import { ADDRESS, seed, UNIT_TITLE, type World } from "./seed";

/**
 * «قيّم إقامتك» (design A07) against the real backend and web app, in Arabic at 1440 px, with one
 * English pass on a phone:
 * 1. «حجوزاتي»: the button only on the finished bookings not reviewed yet (the API's `can_review`
 *    agrees); the window (unit, address, the five criteria, the host); «ارسال» empty -> the 7
 *    required errors and the focus on the first; stars by click, by keyboard and the hover
 *    preview; the live «التقييم العام» (4, 2, 1, 4, 3 -> 2.8); send -> the note, the card without
 *    the button (also after a reload); in the database: the unit review linked to the booking (the
 *    5 scores, 2.8, the comment), the host review (rating, reason), the unit's rating details;
 *    through the API: a second review of the booking -> 409 (ar / en), another guest's booking ->
 *    404, a booking not finished -> 422; «تقييماتي» lists the new review;
 * 2. the window is modal: Tab stays inside, Esc closes it; the booking is reviewed meanwhile (in
 *    another tab, here the API) -> «ارسال» shows the backend's 409 text, closing drops the button;
 * 3. English on a phone (390 px): LTR, the window fits the screen, a second finished booking with
 *    the same host -> his review is replaced (one row, the new rating and reason).
 */

let w: World;
const LIST = "/ar/account/bookings";

test.beforeAll(async () => {
  await openDb();
  w = await seed();
});

test.afterAll(async () => {
  await closeDb();
});

const card = (page: Page, id: string) => page.locator(`li[data-booking="${id}"]`);
const reviewButton = (page: Page, id: string) => card(page, id).locator(`[data-review-stay="${id}"]`);
const windowOf = (page: Page) => page.locator('dialog[data-dialog="review-stay"]');
const star = (dlg: Locator, row: string, n: number) => dlg.locator(`[data-stars="${row}"] label`).nth(n - 1);
const lit = (dlg: Locator, row: string) => dlg.locator(`[data-stars="${row}"] label.text-highlight`);

/** Chooses `stars` in each row by clicking the stars. */
async function rate(dlg: Locator, scores: Record<string, number>) {
  for (const [row, n] of Object.entries(scores)) {
    await star(dlg, row, n).click();
    await expect(dlg.locator(`[data-stars-value="${row}"]`)).toHaveText(String(n));
  }
}

const unitReviewOf = (reservationId: string) =>
  rows(
    `SELECT unit_id, user_ordinary_id, reservation_id, rating::float AS rating,
       cleanliness::float AS cleanliness, accuracy::float AS accuracy, check_in::float AS check_in,
       communication::float AS communication, value::float AS value, reason, deleted_at
     FROM unit_reviews WHERE reservation_id = $1`,
    [reservationId],
  );
const hostReviews = () =>
  rows(
    `SELECT rating::float AS rating, reason FROM business_reviews
     WHERE user_id = $1 AND user_ordinary_id = $2`,
    [w.host.id, w.guest.id],
  );

const REVIEW = {
  cleanliness: 4,
  accuracy: 2,
  check_in: 1,
  communication: 4,
  value: 3,
  reason: "شقة نظيفة وهادئة",
  host_rating: 4,
  host_reason: "تجاوب سريع وتسليم المفتاح في الموعد",
};

test("1. «حجوزاتي»: rate a finished stay, the unit and the host, in Arabic", async ({ page }) => {
  await signIn(page, w.guest.phone, LIST);
  const { b } = w;

  // The button: only on the finished bookings not reviewed yet, as the API says.
  for (const id of [b.finished, b.raced, b.second]) await expect(reviewButton(page, id)).toBeVisible();
  for (const id of [b.upcoming, b.waiting, b.cancelled]) {
    await expect(card(page, id)).toBeVisible();
    await expect(card(page, id).locator("[data-review-stay]")).toHaveCount(0);
  }
  const list = await api(w.guest.token, "GET", "ordinaries/reservation?per_page=50");
  expect(list.status).toBe(200);
  const flags = new Map(
    ((list.body?.data as Json).data as Json[]).map((r) => [r.id, [r.can_review, r.reviewed]]),
  );
  expect(flags.get(b.finished)).toEqual([true, false]);
  expect(flags.get(b.upcoming)).toEqual([false, false]);
  expect(flags.get(b.waiting)).toEqual([false, false]);
  expect(flags.get(b.cancelled)).toEqual([false, false]);
  expect(flags.has(b.theirs)).toBe(false);
  await expect(reviewButton(page, b.finished)).toHaveText("قيّم إقامتك");
  await snap(page, "ar-bookings-list");
  await snapOf(card(page, b.finished), "ar-finished-card");

  // The window.
  await reviewButton(page, b.finished).click();
  const dlg = windowOf(page);
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole("heading", { name: "قيّم إقامتك" })).toBeVisible();
  await expect(dlg).toContainText("شاركنا رأيك في الاقامة");
  await expect(dlg.locator("[data-review-unit-title]")).toHaveText(UNIT_TITLE);
  await expect(dlg).toContainText(ADDRESS);
  for (const label of ["النظافة", "دقة الوصف", "تسجيل الوصول", "التواصل", "القيمة مقابل السعر"]) {
    await expect(dlg.getByRole("radiogroup", { name: label })).toBeVisible();
  }
  await expect(dlg.getByRole("radiogroup", { name: "تقييم المضيف" })).toBeVisible();
  await expect(dlg.locator("[data-overall]")).toHaveAttribute("data-overall", "–");
  await snap(page, "ar-window-empty", false);

  // «ارسال» with nothing chosen: every required field says so, the focus goes to the first.
  await dlg.locator("[data-review-submit]").click();
  await expect(dlg.locator("[data-field-error]")).toHaveCount(7);
  await expect(dlg.locator('[data-field-error="cleanliness"]')).toHaveText("اختر عدد النجوم.");
  await expect(dlg.locator('[data-field-error="host_reason"]')).toHaveText("اكتب سبب التقييم.");
  await expect(dlg.locator('[name="cleanliness"]').first()).toBeFocused();
  await snap(page, "ar-window-required", false);
  expect(await unitReviewOf(b.finished)).toHaveLength(0);

  // Stars by click, the live overall rating after each.
  await rate(dlg, { cleanliness: 4 });
  await expect(dlg.locator("[data-overall]")).toHaveAttribute("data-overall", "4.0");
  await rate(dlg, { accuracy: 2, check_in: 1, communication: 4 });
  await expect(dlg.locator("[data-overall]")).toHaveAttribute("data-overall", "2.8");
  // By keyboard: 2, then → gives 3 (the stars run from the left in both directions).
  await dlg.locator('[name="value"][value="2"]').focus();
  await page.keyboard.press("Space");
  await expect(dlg.locator('[data-stars-value="value"]')).toHaveText("2");
  await page.keyboard.press("ArrowRight");
  await expect(dlg.locator('[data-stars-value="value"]')).toHaveText("3");
  await expect(dlg.locator('[name="value"][value="3"]')).toBeChecked();
  // 4, 2, 1, 4, 3 -> 2.8 (the design's example).
  await expect(dlg.locator("[data-overall]")).toHaveAttribute("data-overall", "2.8");
  await expect(dlg.locator("[data-overall]")).toContainText("2.8");
  await expect(dlg.locator("[data-field-error]")).toHaveCount(2);

  // The hover preview, then the host's 4 stars.
  await star(dlg, "host_rating", 5).hover();
  await expect(lit(dlg, "host_rating")).toHaveCount(5);
  await dlg.locator("[data-overall]").hover();
  await expect(lit(dlg, "host_rating")).toHaveCount(0);
  await rate(dlg, { host_rating: 4 });
  await expect(lit(dlg, "host_rating")).toHaveCount(4);
  await dlg.locator('textarea[name="reason"]').fill(REVIEW.reason);
  await dlg.locator('textarea[name="host_reason"]').fill(REVIEW.host_reason);
  await expect(dlg.locator("[data-field-error]")).toHaveCount(0);
  await snap(page, "ar-window-filled", false);
  await snapOf(dlg, "ar-window");

  // Send: the window closes, the note shows, the card has no button any more.
  await dlg.locator("[data-review-submit]").click();
  await expect(page.locator('[data-notice="reviewed"]')).toHaveText(
    "شكرًا لك، تم إرسال تقييمك للوحدة والمضيف.",
  );
  await expect(dlg).toHaveCount(0);
  await expect(page).toHaveURL(/notice=reviewed/);
  await expect(reviewButton(page, b.finished)).toHaveCount(0);
  await expect(reviewButton(page, b.raced)).toBeVisible();
  await snap(page, "ar-sent");

  // What was saved.
  const [unitReview, ...more] = await unitReviewOf(b.finished);
  expect(more).toHaveLength(0);
  expect(unitReview).toMatchObject({
    unit_id: w.unit,
    user_ordinary_id: w.guest.id,
    reservation_id: b.finished,
    rating: 2.8,
    cleanliness: 4,
    accuracy: 2,
    check_in: 1,
    communication: 4,
    value: 3,
    reason: REVIEW.reason,
    deleted_at: null,
  });
  expect(await hostReviews()).toEqual([{ rating: 4, reason: REVIEW.host_reason }]);
  const unit = await one(
    `SELECT rating_details->>'total_reviewers' AS total, rating_details->>'current_overall_rating' AS overall
     FROM units WHERE id = $1`,
    [w.unit],
  );
  expect(unit).toEqual({ total: "1", overall: "2.8" });
  const shown = await api(w.guest.token, "GET", `ordinaries/reservation/${b.finished}`);
  expect(shown.body?.data).toMatchObject({ reviewed: true, can_review: false });

  // After a reload the button stays gone.
  await page.goto(LIST);
  await expect(card(page, b.finished)).toBeVisible();
  await expect(reviewButton(page, b.finished)).toHaveCount(0);
  await expect(reviewButton(page, b.second)).toBeVisible();

  // The API refuses a second review (409), another guest's booking (404), an unfinished one (422).
  const again = await api(w.guest.token, "POST", `ordinaries/reservation/${b.finished}/review`, REVIEW);
  expect(again.status).toBe(409);
  expect(again.body?.message).toBe("تم تقييم هذا الحجز من قبل.");
  const againEn = await api(
    w.guest.token,
    "POST",
    `ordinaries/reservation/${b.finished}/review`,
    REVIEW,
    "en",
  );
  expect(againEn.status).toBe(409);
  expect(againEn.body?.message).toBe("This booking has already been reviewed.");
  const theirs = await api(w.guest.token, "POST", `ordinaries/reservation/${b.theirs}/review`, REVIEW);
  expect(theirs.status).toBe(404);
  expect(await unitReviewOf(b.theirs)).toHaveLength(0);
  const early = await api(w.guest.token, "POST", `ordinaries/reservation/${b.upcoming}/review`, REVIEW);
  expect(early.status).toBe(422);
  expect(early.body?.message).toBe("يمكنك تقييم إقامتك بعد انتهائها.");
  expect(await unitReviewOf(b.finished)).toHaveLength(1);
  expect(await hostReviews()).toEqual([{ rating: 4, reason: REVIEW.host_reason }]);

  // «تقييماتي» lists it.
  await page.goto("/ar/account/reviews");
  await expect(page.locator("main")).toContainText(UNIT_TITLE);
  await expect(page.locator("main")).toContainText(REVIEW.reason);
  await snap(page, "ar-my-reviews");
});

test("2. the window is modal; reviewed meanwhile -> the backend's 409 text", async ({ page }) => {
  await signIn(page, w.guest.phone, LIST);
  const { b } = w;
  await reviewButton(page, b.raced).click();
  const dlg = windowOf(page);
  await expect(dlg).toBeVisible();

  // Tab never leaves the window (the page behind is inert).
  for (let i = 0; i < 45; i += 1) {
    await page.keyboard.press("Tab");
    expect(
      await dlg.evaluate((el) => el.contains(document.activeElement)),
      `Tab ${i + 1}`,
    ).toBe(true);
  }
  // Esc closes it; nothing was sent.
  await page.keyboard.press("Escape");
  await expect(dlg).toHaveCount(0);
  await expect(reviewButton(page, b.raced)).toBeVisible();
  expect(await unitReviewOf(b.raced)).toHaveLength(0);

  // Open again and fill it; meanwhile the same booking is reviewed elsewhere (the API).
  await reviewButton(page, b.raced).click();
  await expect(dlg).toBeVisible();
  await rate(dlg, { cleanliness: 5, accuracy: 5, check_in: 4, communication: 5, value: 4, host_rating: 5 });
  await dlg.locator('textarea[name="host_reason"]').fill("مضيف ممتاز");
  const elsewhere = await api(w.guest.token, "POST", `ordinaries/reservation/${b.raced}/review`, {
    ...REVIEW,
    host_rating: 3,
    host_reason: "من تبويب آخر",
  });
  expect(elsewhere.status).toBe(201);
  await dlg.locator("[data-review-submit]").click();
  const alert = dlg.locator('[data-review-error="already"]');
  await expect(alert).toHaveText("تم تقييم هذا الحجز من قبل.");
  await expect(alert).toHaveAttribute("role", "alert");
  await snap(page, "ar-window-409", false);

  // Closing brings the list back without the button; only the first review was kept.
  await dlg.getByRole("button", { name: "إلغاء" }).click();
  await expect(dlg).toHaveCount(0);
  await expect(reviewButton(page, b.raced)).toHaveCount(0);
  const kept = await unitReviewOf(b.raced);
  expect(kept).toHaveLength(1);
  expect(kept[0]).toMatchObject({ rating: 2.8, cleanliness: 4 });
  expect(await hostReviews()).toEqual([{ rating: 3, reason: "من تبويب آخر" }]);
});

test.describe("English on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, locale: "en-US" });

  test("3. a second stay with the same host replaces his review", async ({ page }) => {
    await signIn(page, w.guest.phone, "/en/account/bookings", "en");
    const { b } = w;
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(reviewButton(page, b.second)).toHaveText("Rate your stay");
    await expect(page.locator("[data-review-stay]")).toHaveCount(1);
    await card(page, b.second).scrollIntoViewIfNeeded();
    await snap(page, "en-phone-bookings");

    await reviewButton(page, b.second).click();
    const dlg = windowOf(page);
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole("heading", { name: "Rate your stay" })).toBeVisible();
    await expect(dlg).toContainText("All criteria are required");
    const box = await dlg.boundingBox();
    expect(box && box.width <= 390 && box.x >= 0 && box.y >= 0 && box.y + box.height <= 844).toBe(
      true,
    );
    await snap(page, "en-phone-window", false);

    await rate(dlg, { cleanliness: 5, accuracy: 5, check_in: 5, communication: 5, value: 5 });
    await expect(dlg.locator("[data-overall]")).toHaveAttribute("data-overall", "5.0");
    await dlg.locator('textarea[name="reason"]').fill("Great flat");
    await rate(dlg, { host_rating: 5 });
    await dlg.locator('textarea[name="host_reason"]').scrollIntoViewIfNeeded();
    await dlg.locator('textarea[name="host_reason"]').fill("Much better host this time");
    await snap(page, "en-phone-window-filled", false);
    await dlg.getByRole("button", { name: "Send" }).click();
    await expect(page.locator('[data-notice="reviewed"]')).toHaveText(
      "Thank you, your review of the unit and the host was sent.",
    );
    await expect(page.locator("[data-review-stay]")).toHaveCount(0);
    await snap(page, "en-phone-sent");

    // One review of the host by this guest, with the new rating and reason.
    expect(await hostReviews()).toEqual([{ rating: 5, reason: "Much better host this time" }]);
    // Each booking keeps its own unit review.
    const mine = await rows(
      "SELECT reservation_id, rating::float AS rating FROM unit_reviews WHERE user_ordinary_id = $1 ORDER BY created_at",
      [w.guest.id],
    );
    expect(mine).toEqual([
      { reservation_id: b.finished, rating: 2.8 },
      { reservation_id: b.raced, rating: 2.8 },
      { reservation_id: b.second, rating: 5 },
    ]);
  });
});
