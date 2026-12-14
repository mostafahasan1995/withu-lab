import { expect, type Browser, type Page } from "@playwright/test";
import path from "node:path";
import { api, closeDb, freshBudget, type Json, openDb, rows, snap, snapOf, test, VIDEOS } from "./helpers";
import {
  ABOUT,
  HOST_NAME,
  HOST_UNITS,
  INACTIVE_TITLE,
  NEW_HOST_NAME,
  NEW_HOST_UNITS,
  REVIEWS,
  seed,
  type Seed,
  UNACCEPTED_TITLE,
} from "./seed";

/**
 * The public host profile (design A-03, /[locale]/hosts/[id]) against the real backend and web
 * app, in Arabic at 1440 px, and English at a phone width:
 * 1. a host with 3 accepted active units, 1 unit an admin never accepted and 1 the host switched
 *    off: the page shows only the 3; the host card (photo, name, the one rating and count equal to
 *    the database, «يرد خلال ساعة», «نبذة عن المضيف»); the side card with the same rating, the
 *    reviews newest first (database order), 5 then «عرض المزيد» for the other 2;
 * 2. from the stay details page, the host card opens the profile; the breadcrumb leads back;
 * 3. a new host with 8 units: 6 per page and page 2; search by a unit name narrows the grid, a name
 *    that matches nothing, clearing the search; no response time, «لا توجد تقييمات بعد», no about;
 * 4. an unknown host id, a deactivated host and a bad id are 404; the profile and units answers
 *    (and the page) carry no private field of the host or the reviewers;
 * 5. English on a phone (390 px): LTR, the English labels, the cards in one column, «Show more».
 */

let s: Seed;
const here = (id: string, locale = "ar", query = "") => `/${locale}/hosts/${id}${query}`;
const card = (page: Page) => page.locator("[data-host-card]");
const side = (page: Page) => page.locator("[data-host-reviews]");
const unitTitles = (page: Page) => page.locator("[data-host-unit] h3");

/** Count and average of the reviews about a host, and the guests' names newest first (database). */
async function dbReviews(hostId: string) {
  const [stats] = await rows(
    "SELECT count(*)::int AS count, avg(rating)::float AS average FROM business_reviews WHERE user_id = $1",
    [hostId],
  );
  const names = await rows(
    `SELECT u.username FROM business_reviews r JOIN user_ordinaries u ON u.id = r.user_ordinary_id
     WHERE r.user_id = $1 ORDER BY r.created_at DESC, r.id DESC`,
    [hostId],
  );
  return {
    count: Number(stats!.count),
    average: Number(stats!.average),
    names: names.map((row) => String(row.username)),
  };
}

/** The anonymous API answers the page reads. */
async function publicAnswers(hostId: string, search = "") {
  const profile = await api("", "GET", `profile/${hostId}`);
  const query = new URLSearchParams({ owner_id: hostId, per_page: "6", ...(search ? { search } : {}) });
  const units = await api("", "GET", `displayActiveUnits?${query}`);
  return { profile, units };
}

test.beforeAll(async () => {
  await openDb();
  s = await seed();
});

test.afterAll(async () => {
  await closeDb();
});

test("1. a guest sees the host: only the public units, the one rating, newest reviews first", async ({ page }) => {
  const db = await dbReviews(s.host.id);
  expect(db.count).toBe(REVIEWS.length);
  const average = (Math.round(db.average * 10) / 10).toFixed(1);

  const res = await page.goto(here(s.host.id));
  expect(res?.status()).toBe(200);
  await expect(page).toHaveTitle(new RegExp(`^${HOST_NAME}`));
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  // Breadcrumb without a stay to go back to.
  const crumbs = page.getByRole("navigation", { name: "مسار التنقل" });
  await expect(crumbs).toContainText("الرئيسية");
  await expect(crumbs).toContainText("جميع الإقامات");
  await expect(crumbs).toContainText("ملف المضيف");
  await expect(crumbs.locator("[data-breadcrumb-stay]")).toHaveCount(0);

  // Host card: photo (through /media), name, the rating and count of the database, response time, about.
  await expect(card(page).locator("[data-host-name]")).toHaveText(HOST_NAME);
  const photo = card(page).locator("[data-host-photo]");
  await expect(photo).toBeVisible();
  expect(await photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await photo.getAttribute("src")).toContain("images%2FBusiness%2FProfile");
  await expect(card(page).locator("[data-host-rating]")).toHaveText(average);
  await expect(card(page).locator("[data-host-review-count]")).toHaveText(`${db.count} تقييمات`);
  await expect(card(page).locator("[data-host-response]")).toHaveText("يرد خلال ساعة");
  await expect(card(page).locator("[data-host-about]")).toContainText("نبذة عن المضيف");
  await expect(card(page).locator("[data-host-about]")).toContainText(ABOUT);

  // Units: only the 3 accepted, active ones.
  await expect(unitTitles(page)).toHaveCount(3);
  expect((await unitTitles(page).allInnerTexts()).sort()).toEqual(HOST_UNITS.map(([t]) => t).sort());
  await expect(page.locator("[data-host-units]")).not.toContainText(UNACCEPTED_TITLE);
  await expect(page.locator("[data-host-units]")).not.toContainText(INACTIVE_TITLE);
  for (const id of [s.unaccepted, s.inactive]) {
    await expect(page.locator(`[data-host-unit="${id}"]`)).toHaveCount(0);
  }
  const first = page.locator(`[data-host-unit="${s.hostUnits[0]}"]`);
  await expect(first).toContainText(`${HOST_UNITS[0]![1]}، ${HOST_UNITS[0]![2]}`);
  await expect(first).toContainText(String(HOST_UNITS[0]![3]));
  await expect(page.getByRole("navigation", { name: "الصفحات" })).toHaveCount(0);

  // Side card: the same rating and count, reviews newest first, 5 then «عرض المزيد».
  await expect(side(page).locator("[data-reviews-average]")).toHaveText(average);
  await expect(side(page).locator("[data-reviews-count]")).toHaveText(`${db.count} تقييمات`);
  await expect(side(page).locator("[data-review-name]")).toHaveText(db.names.slice(0, 5));
  expect(db.names[0]).toBe(REVIEWS[REVIEWS.length - 1]![0]);
  await snap(page, "ar-host-profile");
  await snapOf(card(page), "ar-host-card");
  await snapOf(side(page), "ar-reviews-first-5");

  const more = side(page).locator("[data-reviews-more]");
  await expect(more).toHaveText("عرض المزيد");
  await more.click();
  await expect(side(page).locator("[data-review-name]")).toHaveText(db.names);
  await expect(more).toHaveCount(0);
  await snapOf(side(page), "ar-reviews-all-7");

  // The page itself holds none of the private values (long ones; short codes are checked as null).
  const html = await page.content();
  for (const value of s.secrets.filter((v) => v.length >= 8)) expect(html).not.toContain(value);
});

test("2. from the stay details page, the host card opens the profile and the breadcrumb leads back", async ({ page }) => {
  const stay = s.hostUnits[0]!;
  await page.goto(`/ar/stays/${stay}`);
  const link = page.locator("[data-host-profile-link]");
  await expect(link).toHaveText(HOST_NAME);
  await link.scrollIntoViewIfNeeded();
  await snapOf(page.locator('[data-section="host"]'), "ar-stay-host-link");
  await link.click();
  await page.waitForURL((url) => url.pathname === `/ar/hosts/${s.host.id}` && url.searchParams.get("stay") === stay);
  await expect(card(page).locator("[data-host-name]")).toHaveText(HOST_NAME);
  const back = page.locator("[data-breadcrumb-stay]");
  await expect(back).toHaveText("تفاصيل الإقامة");
  await snap(page, "ar-host-from-stay", false);
  await back.click();
  await page.waitForURL((url) => url.pathname === `/ar/stays/${stay}`);
  await expect(page.locator("[data-stay-title]")).toHaveText(HOST_UNITS[0]![0]);
});

test("3. a new host: 6 units a page, page 2, search by name; no response time, no reviews", async ({ page }) => {
  await page.goto(here(s.newHost.id));
  await expect(card(page).locator("[data-host-name]")).toHaveText(NEW_HOST_NAME);
  // No photo (the initial), no reviews, not enough chats, no about.
  await expect(card(page).locator("[data-host-initial]")).toHaveText("س");
  await expect(card(page).locator('[data-host-stat="rating"]')).toHaveCount(0);
  await expect(card(page).locator('[data-host-stat="response"]')).toHaveCount(0);
  await expect(card(page).locator("[data-host-about]")).toHaveCount(0);
  await expect(side(page).locator('[data-reviews="none"]')).toHaveText("لا توجد تقييمات بعد");
  await expect(side(page).locator("[data-reviews-average]")).toHaveCount(0);

  // 8 units: 6 on page 1, 2 on page 2, all different.
  await expect(unitTitles(page)).toHaveCount(6);
  const firstPage = await unitTitles(page).allInnerTexts();
  const pages = page.getByRole("navigation", { name: "الصفحات" });
  await expect(pages).toBeVisible();
  await snap(page, "ar-new-host-page-1");
  await pages.getByRole("link", { name: "الصفحة 2" }).click();
  await page.waitForURL((url) => url.searchParams.get("page") === "2");
  await expect(unitTitles(page)).toHaveCount(2);
  const secondPage = await unitTitles(page).allInnerTexts();
  expect([...firstPage, ...secondPage].sort()).toEqual([...NEW_HOST_UNITS].sort());
  await expect(pages.locator('[aria-current="page"]')).toHaveText("2");
  await snap(page, "ar-new-host-page-2", false);

  // Search by name: back to page 1, only the villas, no pages.
  const search = page.locator("[data-host-search]");
  await expect(search).toHaveAttribute("placeholder", "البحث باسم العقار");
  await search.fill("فيلا");
  await page.waitForURL((url) => url.searchParams.get("q") === "فيلا" && !url.searchParams.has("page"));
  await expect(unitTitles(page)).toHaveCount(3);
  expect((await unitTitles(page).allInnerTexts()).sort()).toEqual(
    NEW_HOST_UNITS.filter((t) => t.startsWith("فيلا")).sort(),
  );
  await expect(pages).toHaveCount(0);
  await snap(page, "ar-new-host-search-villa");

  // One name, then a name that matches nothing, then clear.
  await search.fill("الروضة");
  await search.press("Enter");
  await page.waitForURL((url) => url.searchParams.get("q") === "الروضة");
  await expect(unitTitles(page)).toHaveText(["شقة الروضة"]);
  await search.fill("قصر");
  await page.waitForURL((url) => url.searchParams.get("q") === "قصر");
  await expect(page.locator('[data-host-units-state="empty"]')).toHaveText("لا توجد عقارات بهذا الاسم.");
  await snap(page, "ar-new-host-search-none", false);
  await page.getByRole("button", { name: "مسح البحث" }).click();
  await page.waitForURL((url) => !url.searchParams.has("q"));
  await expect(unitTitles(page)).toHaveCount(6);
});

test("4. unknown and deactivated hosts are 404; the answers carry no private field", async ({ page }) => {
  for (const id of ["0b9d7f0e-7f3e-4d54-8c1e-6a9f1b2c3d4e", s.gone.id, "not-a-host"]) {
    const res = await page.goto(here(id));
    expect(res?.status(), id).toBe(404);
    await expect(page.locator('[data-state="not-found"]')).toContainText("هذا المضيف غير موجود");
  }
  await snap(page, "ar-host-not-found", false);

  // The deactivated host's unit left the public search too.
  const gone = await api("", "GET", `displayActiveUnits?owner_id=${s.gone.id}`);
  expect(((gone.body?.data as Json).data as Json[]).length).toBe(0);
  expect(((await rows("SELECT deleted_at FROM users WHERE id = $1", [s.gone.id]))[0] as Json).deleted_at).not.toBeNull();

  // Profile and units answers: no private value of the host or of the reviewers.
  for (const search of ["", "شقة"]) {
    const { profile, units } = await publicAnswers(s.host.id, search);
    expect(profile.status).toBe(200);
    expect(units.status).toBe(200);
    for (const body of [profile.body, units.body]) {
      const text = JSON.stringify(body);
      for (const value of s.secrets) {
        if (value.length >= 8) expect(text).not.toContain(value);
      }
    }
    const user = (profile.body?.data as Json).user as Json;
    expect(user).not.toHaveProperty("phone");
    for (const key of [
      "email",
      "identity_residence",
      "tax_number",
      "commercial_registration_no",
      "national_address_street",
      "national_address_postal_code",
      "national_address_building_num",
    ]) {
      expect(user[key], key).toBeNull();
    }
    for (const review of user.reviews as Json[]) {
      expect(Object.keys(review.user_ordinary as Json).sort()).toEqual(["company_name", "id", "image", "username"]);
    }
    for (const unit of ((units.body?.data as Json).data as Json[])) {
      expect(unit).not.toHaveProperty("property.user");
    }
  }
});

test("5. English on a phone", async ({ browser }) => {
  await freshBudget();
  const size = { width: 390, height: 844 };
  const context = await (browser as Browser).newContext({
    locale: "en-US",
    timezoneId: "Asia/Riyadh",
    viewport: size,
    isMobile: true,
    hasTouch: true,
    recordVideo: { dir: path.join(VIDEOS, "scenario-5-en-phone"), size },
  });
  const page = await context.newPage();
  await page.goto(here(s.host.id, "en"));
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page).toHaveTitle(new RegExp(`^${HOST_NAME}`));
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(crumbs).toContainText("Home");
  await expect(crumbs).toContainText("Host profile");
  await expect(card(page)).toContainText("Host");
  await expect(card(page).locator("[data-host-review-count]")).toHaveText(`${REVIEWS.length} reviews`);
  await expect(card(page).locator("[data-host-response]")).toHaveText("Responds within an hour");
  await expect(card(page)).toContainText("Average response time");
  await expect(card(page).locator("[data-host-about]")).toContainText("About the host");
  await expect(page.locator("#host-units")).toHaveText("Host's properties");
  await expect(page.locator("[data-host-search]")).toHaveAttribute("placeholder", "Search by property name");
  await expect(unitTitles(page)).toHaveCount(3);

  // One column: every card spans (almost) the whole width; the reviews come below the units.
  const widths = await page.locator("[data-host-unit]").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
  for (const width of widths) expect(width).toBeGreaterThan(330);
  const unitsBottom = await page.locator("[data-host-units]").evaluate((el) => el.getBoundingClientRect().bottom);
  const reviewsTop = await side(page).evaluate((el) => el.getBoundingClientRect().top);
  expect(reviewsTop).toBeGreaterThan(unitsBottom);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);

  await expect(side(page).locator("h2")).toHaveText("Guest reviews");
  await expect(side(page).locator("[data-review]")).toHaveCount(5);
  await snap(page, "en-phone-host-profile");
  await snap(page, "en-phone-top", false);
  await side(page).locator("[data-reviews-more]").click();
  await expect(side(page).locator("[data-review]")).toHaveCount(REVIEWS.length);
  await snapOf(side(page), "en-phone-reviews-all");

  const search = page.locator("[data-host-search]");
  await search.fill("villa");
  await page.waitForURL((url) => url.searchParams.get("q") === "villa");
  await expect(page.locator('[data-host-units-state="empty"]')).toHaveText("No properties with this name.");
  await context.close();

  // English desktop for the screenshots.
  const desktop = await (browser as Browser).newContext({
    locale: "en-US",
    timezoneId: "Asia/Riyadh",
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: path.join(VIDEOS, "scenario-5-en-desktop"), size: { width: 1440, height: 900 } },
  });
  const wide = await desktop.newPage();
  await wide.goto(here(s.newHost.id, "en"));
  await expect(wide.locator('[data-reviews="none"]')).toHaveText("No reviews yet");
  await snap(wide, "en-new-host");
  await wide.goto(here(s.host.id, "en"));
  await expect(wide.locator("[data-host-name]")).toHaveText(HOST_NAME);
  await snap(wide, "en-host-profile");
  await desktop.close();
});
