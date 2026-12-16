import { expect, type Page } from "@playwright/test";
import {
  api,
  businessRows,
  closeDb,
  codesSince,
  cspErrors,
  logMark,
  OTP,
  openDb,
  pill,
  rows,
  sleep,
  snap,
  stored,
  test,
  typeCode,
} from "./helpers";
import {
  APARTMENTS,
  CHALETS,
  HOST_COMPANY,
  HOST_PHONE,
  NEW_PHONE,
  NEW_PHONE_EN,
  seed,
  type Seed,
} from "./seed";

/**
 * Design job 1 (2026-12-16) against the real backend and web app, Arabic at 1440 px, English,
 * and a phone:
 * 1. the new header (B01) on the home page, the stays list and a stay page: logo, the search pill
 *    opens today's popups (cities, dates, guests) and searches the stays list, the language
 *    switch, the «تسجيل الدخول» menu (أفراد / مزود خدمة), «اشترك كمزود خدمة» opens the business
 *    flow;
 * 2. the categories row: «الكل» + the API's property types; a chip filters the stays list to that
 *    type only (equal to GET displayActiveUnits?category_id and the database), «الكل» clears it,
 *    the arrows scroll the row, «عوامل التصفية» opens the filters;
 * 3. an existing business phone by SMS: the code box says SMS (the backend sent `sms`), the
 *    countdown runs, a wrong code is refused, 0000 opens the business dashboard, no account made;
 * 4. by WhatsApp: the backend got `type_message` whatsapp, «تعديل» goes back to the phone, a new
 *    code before a minute is refused, at 0 the countdown offers a resend, then the dashboard;
 * 5. a new phone: the old /register/provider and /login/business URLs land in the flow; code ->
 *    the sign-up form (B04): required fields, a bad email, the CR is optional -> the dashboard;
 *    the database row has every field;
 * 6. English on a phone: the header, its menu, the flow and the sign-up form.
 */

let data: Seed;

test.beforeAll(async () => {
  await openDb();
  data = await seed();
});
test.afterAll(closeDb);
// The business flow's pages refuse nothing under the CSP (no inline style anywhere on them).
test.afterEach(() => {
  const flow = cspErrors.filter((e) => /\/(login\/business|register\/provider)/.test(e.url));
  expect(flow, "no Content-Security-Policy violation on the business flow").toEqual([]);
});

/** Titles of the stay cards on the page. */
const cardTitles = async (page: Page) =>
  (await page.locator("section[aria-labelledby='stays-results'] h3").allTextContents())
    .map((t) => t.trim())
    .sort();

/** Titles of GET displayActiveUnits for a category (the API the page reads). */
async function apiTitles(categoryId: string | null): Promise<string[]> {
  const query = categoryId ? `&category_id=${categoryId}` : "";
  const res = await api("", "GET", `displayActiveUnits?per_page=50${query}`);
  expect(res.status).toBe(200);
  const pager = res.body?.data as { data: Array<{ title: string }> };
  return pager.data.map((u) => u.title).sort();
}

test("1. header: logo, search pill with today's popups, language, sign-in menu, provider", async ({
  page,
}) => {
  await page.goto("/ar");
  const header = page.locator("[data-site-header]");
  await expect(header.locator("[data-header-logo]")).toBeVisible();
  const search = pill(page);
  for (const label of ["أي مكان", "أي اسبوع", "الضيوف"]) await expect(search).toContainText(label);
  await expect(header.locator("[data-header-provider]:visible")).toHaveText("اشترك كمزود خدمة");
  await expect(header.getByRole("button", { name: "تسجيل الدخول" })).toBeVisible();
  await expect(header.locator("[data-header-language]")).toBeVisible();
  await snap(page, "b01", "header-home-ar-1440", { target: page.locator("[data-site-header]") });
  await snap(page, "b01", "home-ar-1440", { full: false });

  // «أي مكان»: today's city list; a city leads on to the dates popup, then the guests.
  await search.locator('[data-pill="city"]').click();
  await expect(search.getByText("البحث حسب المدينة")).toBeVisible();
  await snap(page, "b01", "pill-cities", { full: false });
  await search.getByRole("option", { name: "الرياض" }).click();
  await expect(search.getByRole("dialog", { name: "اختر تواريخ الإقامة" })).toBeVisible();
  await snap(page, "b01", "pill-dates", { full: false });
  await search.locator('[data-pill="guests"]').click();
  const guests = search.getByRole("dialog", { name: "عدد الضيوف" });
  await expect(guests).toBeVisible();
  await guests.getByRole("button", { name: "زيادة البالغون" }).click();
  await snap(page, "b01", "pill-guests", { full: false });
  await expect(search.locator('[data-pill="city"]')).toContainText("الرياض");
  await search.getByRole("button", { name: "ابحث الآن" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/stays");
  const url = new URL(page.url());
  expect(url.searchParams.get("city")).toBe("الرياض");
  expect(url.searchParams.get("adults")).toBe("2");
  // The pill on the stays page shows the search it made.
  await expect(pill(page).locator('[data-pill="city"]')).toContainText("الرياض");
  await expect(pill(page).locator('[data-pill="guests"]')).toContainText("ضيفان");
  await snap(page, "b01", "stays-after-pill-search", { full: false });

  // A stay page has the same header; the logo leads home.
  await page.goto(`/ar/stays/${data.units[CHALETS[0]!]}`);
  await expect(page.locator("[data-site-header] [data-header-logo]")).toBeVisible();
  await expect(pill(page)).toContainText("أي مكان");
  await snap(page, "b01", "header-stay-page", { full: false });
  await page.locator("[data-header-logo]").click();
  await page.waitForURL((u) => u.pathname === "/ar");

  // «تسجيل الدخول»: the small menu, أفراد / مزود خدمة.
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem")).toHaveText(["أفراد", "مزود خدمة"]);
  await expect(menu.getByRole("menuitem", { name: "أفراد" })).toHaveAttribute("href", "/ar/login/user");
  await expect(menu.getByRole("menuitem", { name: "مزود خدمة" })).toHaveAttribute(
    "href",
    "/ar/login/business",
  );
  await snap(page, "b01", "sign-in-menu", { full: false });
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  // Language: the same page in English, then back.
  await page.locator("[data-header-language]").click();
  await page.waitForURL((u) => u.pathname === "/en");
  await expect(pill(page)).toContainText("Anywhere");
  await expect(page.locator("[data-header-provider]:visible")).toHaveText("Join as a service provider");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await snap(page, "b01", "header-home-en-1440", { target: page.locator("[data-site-header]") });
  await snap(page, "b01", "home-en-1440", { full: false });
  await page.locator("[data-header-language]").click();
  await page.waitForURL((u) => u.pathname === "/ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  // «اشترك كمزود خدمة» opens the business flow (phone + code).
  await page.locator("[data-header-provider]:visible").click();
  await page.waitForURL((u) => u.pathname === "/ar/login/business");
  await expect(page.locator('[data-auth-form="business"] [data-step="phone"]')).toBeVisible();
});

test("2. categories row: chips filter the stays list, «الكل» clears, arrows, filters", async ({
  page,
}) => {
  // The chips are the API's property types, in its order.
  const config = await api("", "GET", "translatedConfig");
  const types = (config.body?.data as { categories: Array<{ id: string; name: string }> }).categories;
  await page.goto("/ar");
  const row = page.locator("[data-categories-row]");
  await expect(row.locator("[data-category]")).toHaveText(["الكل", ...types.map((t) => t.name)]);
  await expect(row.locator('[data-category="all"]')).toHaveAttribute("aria-current", "true");
  await snap(page, "b01", "categories-row-home", { target: page.locator("[data-categories-row]") });

  // Home -> a type: the stays list of that type only (URL ?type=, equal to the API and the DB).
  await row.locator(`[data-category="${data.chalet}"]`).click();
  await page.waitForURL((u) => u.pathname === "/ar/stays" && u.searchParams.get("type") === data.chalet);
  const chalets = await apiTitles(data.chalet);
  // (A retried scenario seeds again: the same titles may come twice.)
  expect([...new Set(chalets)].sort()).toEqual([...CHALETS].sort());
  await expect.poll(() => cardTitles(page)).toEqual(chalets);
  const inDb = await businessRowsOfCategory(data.chalet);
  expect(inDb).toEqual(chalets);
  await expect(page.locator(`[data-categories-row] [data-category="${data.chalet}"]`)).toHaveAttribute(
    "aria-current",
    "true",
  );
  await snap(page, "b01", "stays-chalets");

  // Another type on the stays page keeps the rest of the URL.
  await page.goto(`/ar/stays?type=${data.chalet}&view=grid&sort=priceAsc`);
  await page.locator(`[data-categories-row] [data-category="${data.apartment}"]`).click();
  await page.waitForURL((u) => u.searchParams.get("type") === data.apartment);
  expect(new URL(page.url()).searchParams.get("sort")).toBe("priceAsc");
  await expect.poll(() => cardTitles(page)).toEqual(await apiTitles(data.apartment));
  expect([...new Set(await cardTitles(page))].sort()).toEqual([...APARTMENTS].sort());

  // «الكل» clears the type: every stay again.
  await page.locator('[data-categories-row] [data-category="all"]').click();
  await page.waitForURL((u) => u.pathname === "/ar/stays" && !u.searchParams.has("type"));
  await expect.poll(() => cardTitles(page)).toEqual(await apiTitles(null));
  await snap(page, "b01", "stays-all");

  // «عوامل التصفية» opens today's filter panel.
  await page.locator("[data-categories-filters]").click();
  const drawer = page.getByRole("dialog", { name: "تصفية النتائج" });
  await expect(drawer).toBeVisible();
  await snap(page, "b01", "filters-from-row", { full: false });
  await drawer.getByRole("button", { name: "إغلاق" }).first().click();
  await expect(drawer).toBeHidden();

  // The arrows scroll the row (10 types: wider than the screen).
  const list = page.locator("[data-categories-row] ul");
  const next = page.locator('[data-categories-scroll="next"]');
  const previous = page.locator('[data-categories-scroll="previous"]');
  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();
  await next.click();
  await expect.poll(() => list.evaluate((el) => Math.abs(el.scrollLeft))).toBeGreaterThan(20);
  await expect(previous).toBeEnabled();
  await snap(page, "b01", "categories-row-scrolled", { target: page.locator("[data-categories-row]") });
  await previous.click();
  await expect.poll(() => list.evaluate((el) => Math.abs(el.scrollLeft))).toBeLessThan(2);
});

/** Titles of the active, accepted units of a category in the database. */
async function businessRowsOfCategory(categoryId: string): Promise<string[]> {
  return (
    await rows(
      `SELECT title FROM units WHERE unit_category_id = $1 AND status = 'active'
         AND accept_by_admin = 'accepted' AND deleted_at IS NULL`,
      [categoryId],
    )
  )
    .map((r) => String(r.title))
    .sort();
}

test("3. existing business phone by SMS: code box, countdown, wrong code, 0000 -> dashboard", async ({
  page,
}) => {
  await page.goto("/ar");
  await page.locator("[data-header-provider]:visible").click();
  await page.waitForURL((u) => u.pathname === "/ar/login/business");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("مرحباً بك في نظام WithU السحابي");
  await expect(page.getByText("مساحة دخول مخصصة لمزودي الخدمة")).toBeVisible();
  await expect(page.locator("[data-auth-back]")).toHaveText("العودة إلى الموقع");
  await snap(page, "b03-b04", "login-phone-ar-1440", { full: false });

  // Empty and bad phones are refused before anything is sent.
  await page.locator('[data-send="sms"]').click();
  await expect(page.locator('[data-auth-error="phoneRequired"]')).toBeVisible();
  await page.locator("#business-phone").fill("12345");
  await page.locator('[data-send="sms"]').click();
  await expect(page.locator('[data-auth-error="phoneInvalid"]')).toBeVisible();

  const mark = logMark();
  await page.locator("#business-phone").fill(HOST_PHONE);
  await page.locator('[data-send="sms"]').click();
  const code = page.locator('[data-step="code"]');
  await expect(code).toBeVisible();
  await expect(code.locator('[data-sent-channel="sms"]')).toHaveText("SMS");
  await expect(code.locator("[data-sent-to]")).toHaveText(`+966 ${HOST_PHONE}`);
  expect(codesSince(mark)).toEqual([["sms", stored(HOST_PHONE)]]);

  // The countdown starts at 3 minutes and runs.
  const countdown = code.locator("[data-countdown]");
  await expect(countdown).toContainText("ينتهي خلال 0");
  const first = Number(await countdown.getAttribute("data-countdown"));
  expect(first).toBeGreaterThan(170);
  await page.waitForTimeout(2500);
  expect(Number(await countdown.getAttribute("data-countdown"))).toBeLessThan(first);
  await snap(page, "b03-b04", "login-code-sms-ar-1440", { full: false });

  // A wrong code is refused; the boxes start empty again.
  await typeCode(page, "1111");
  await expect(page.locator('[data-auth-error="codeWrong"]')).toHaveText(
    "رمز التحقق غير صحيح أو انتهت صلاحيته.",
  );
  await expect(page.locator('input[name="code_1"]')).toHaveValue("");
  await snap(page, "b03-b04", "login-code-wrong", { full: false });

  // 0000: signed in, the dashboard of the account (no new account made).
  await typeCode(page, OTP);
  await page.waitForURL((u) => u.pathname === "/ar/business");
  await expect(page.getByText(HOST_COMPANY).first()).toBeVisible();
  expect(await businessRows(HOST_PHONE)).toHaveLength(1);
  await snap(page, "b03-b04", "dashboard-existing", { full: false });
});

test("4. WhatsApp: the API got whatsapp, «تعديل», too-early resend, resend at 0, dashboard", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await page.clock.install();
  await page.goto("/ar/login/business");
  let mark = logMark();
  await page.locator("#business-phone").fill(`0${HOST_PHONE}`);
  await page.locator('[data-send="whatsapp"]').click();
  const code = page.locator('[data-step="code"]');
  await expect(code.locator('[data-sent-channel="whatsapp"]')).toHaveText("واتساب");
  await expect(code).toContainText("تم إرسال رمز التحقق برسالة واتساب إلى رقم الجوال");
  expect(codesSince(mark)).toEqual([["whatsapp", stored(HOST_PHONE)]]);
  await snap(page, "b03-b04", "login-code-whatsapp", { full: false });

  // «تعديل»: back to the phone, as typed.
  await code.locator("[data-auth-edit]").click();
  await expect(page.locator('[data-step="phone"]')).toBeVisible();
  await expect(page.locator("#business-phone")).toHaveValue(`0${HOST_PHONE}`);
  // A new code within the minute is refused by the backend and said so.
  await page.locator('[data-send="whatsapp"]').click();
  await expect(page.locator('[data-auth-error="rate_limited"]')).toHaveText(
    "انتظر دقيقة قبل طلب رمز جديد.",
  );
  await snap(page, "b03-b04", "login-edit-too-early", { full: false });

  await sleep(61_000);
  mark = logMark();
  await page.locator('[data-send="whatsapp"]').click();
  await expect(code.locator('[data-sent-channel="whatsapp"]')).toBeVisible();
  expect(codesSince(mark)).toEqual([["whatsapp", stored(HOST_PHONE)]]);

  // At 0 the code is gone: the countdown offers a new one.
  await page.clock.fastForward("03:01");
  await expect(code.locator('[data-countdown="0"]')).toContainText("انتهت صلاحية الرمز.");
  await expect(code.locator("[data-auth-resend]")).toHaveText("إعادة إرسال الرمز");
  await snap(page, "b03-b04", "login-code-expired", { full: false });
  await sleep(61_000);
  mark = logMark();
  await code.locator("[data-auth-resend]").click();
  await expect(code.locator("[data-countdown]")).not.toHaveAttribute("data-countdown", "0");
  expect(codesSince(mark)).toEqual([["whatsapp", stored(HOST_PHONE)]]);

  await typeCode(page, OTP);
  await page.waitForURL((u) => u.pathname === "/ar/business");
  await expect(page.getByText(HOST_COMPANY).first()).toBeVisible();
});

test("5. new phone: old URLs land in the flow; code -> sign-up form -> dashboard; DB row", async ({
  page,
}) => {
  // The old URLs land in the flow (the sign-up form needs the phone's code first).
  await page.goto("/ar/register/provider");
  await page.waitForURL((u) => u.pathname === "/ar/login/business");
  await expect(page.locator('[data-step="phone"]')).toBeVisible();
  await page.goto("/ar/login/business");
  await expect(page.locator('[data-auth-form="business"]')).toBeVisible();

  await page.locator("#business-phone").fill(NEW_PHONE);
  await page.locator('[data-send="sms"]').click();
  await typeCode(page, OTP);
  await page.waitForURL((u) => u.pathname === "/ar/register/provider");
  const form = page.locator('[data-auth-form="provider-signup"]');
  await expect(form.getByRole("heading", { level: 1 })).toHaveText("التسجيل كمزود خدمة");
  await expect(form.getByText("مساحة الأعمال")).toBeVisible();
  await expect(form.locator('input[name="phone"]')).toHaveCount(0);
  await expect(page.locator("#signup-city option")).toContainText(["اختر المدينة", "الرياض", "جدة"]);
  await snap(page, "b03-b04", "signup-form-ar-1440", { full: false });

  // Required fields (the CR is optional), then a bad email.
  await page.locator("[data-signup-submit]").click();
  for (const [field, text] of [
    ["fullName", "أدخل الاسم الكامل."],
    ["establishment", "أدخل اسم المنشأة."],
    ["email", "أدخل البريد الإلكتروني."],
    ["city", "اختر المدينة."],
  ] as const) {
    await expect(page.locator(`[data-field-error="${field}"]`)).toHaveText(text);
  }
  await expect(page.locator('[data-field-error="cr"]')).toHaveCount(0);
  await snap(page, "b03-b04", "signup-required", { full: false });
  await page.locator("#signup-fullName").fill("سارة الحربي");
  await page.locator("#signup-establishment").fill("نُزل الحربي");
  await page.locator("#signup-email").fill("sara@");
  await page.locator("[data-signup-submit]").click();
  await expect(page.locator('[data-field-error="email"]')).toHaveText(
    "أدخل بريدًا إلكترونيًا صحيحًا، مثل name@example.com.",
  );
  // What was typed stays.
  await expect(page.locator("#signup-fullName")).toHaveValue("سارة الحربي");
  await snap(page, "b03-b04", "signup-bad-email", { full: false });

  const email = `sara-${Date.now()}@example.com`;
  const cr = `40${String(Date.now()).slice(-8)}`;
  await page.locator("#signup-email").fill(email);
  await page.locator("#signup-city").selectOption({ label: "جدة" });
  await page.locator("#signup-cr").fill(cr);
  await page.locator("[data-signup-submit]").click();
  await page.waitForURL((u) => u.pathname === "/ar/business");
  await expect(page.getByText("نُزل الحربي").first()).toBeVisible();
  await snap(page, "b03-b04", "dashboard-new-provider", { full: false });

  const [row] = await businessRows(NEW_PHONE);
  expect(row).toMatchObject({
    phone: stored(NEW_PHONE),
    username: "سارة الحربي",
    company_name: "نُزل الحربي",
    email,
    city_id: data.cities["جدة"],
    commercial_registration_no: cr,
  });
  expect(await businessRows(NEW_PHONE)).toHaveLength(1);

  // Once the profile is set, the sign-up form is not shown again.
  await page.goto("/ar/register/provider");
  await page.waitForURL((u) => u.pathname === "/ar/business");
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("6. English on a phone: header, menu, categories, the flow and the sign-up form", async ({
    page,
  }) => {
    await page.goto("/en");
    await expect(page.locator("[data-header-logo]")).toBeVisible();
    await expect(pill(page)).toContainText("Anywhere");
    await expect(page.locator("[data-categories-row]")).toContainText("All");
    await snap(page, "b01", "home-en-phone", { full: false });
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.locator("#site-mobile-menu");
    await expect(menu.locator("[data-sign-in]")).toHaveText(["Individuals", "Service provider"]);
    await expect(menu.locator("[data-header-provider]")).toHaveText("Join as a service provider");
    await snap(page, "b01", "menu-en-phone", { full: false });
    await menu.locator("[data-header-provider]").click();
    await page.waitForURL((u) => u.pathname === "/en/login/business");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to the WithU cloud system");
    await snap(page, "b03-b04", "login-phone-en-phone");
    await page.locator("#business-phone").fill(NEW_PHONE_EN);
    await page.locator('[data-send="whatsapp"]').click();
    await expect(page.locator('[data-sent-channel="whatsapp"]')).toHaveText("WhatsApp");
    await snap(page, "b03-b04", "login-code-en-phone");
    await typeCode(page, OTP);
    await page.waitForURL((u) => u.pathname === "/en/register/provider");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign up as a service provider");
    await snap(page, "b03-b04", "signup-form-en-phone");
    await page.locator("[data-signup-submit]").click();
    await expect(page.locator('[data-field-error="fullName"]')).toHaveText("Enter your full name.");
    await page.locator("#signup-fullName").fill("Omar Saleh");
    await page.locator("#signup-establishment").fill("Saleh Stays");
    await page.locator("#signup-email").fill(`omar-${Date.now()}@example.com`);
    await page.locator("#signup-city").selectOption({ label: "Riyadh" });
    await page.locator("[data-signup-submit]").click();
    await page.waitForURL((u) => u.pathname === "/en/business");
    const [row] = await businessRows(NEW_PHONE_EN);
    expect(row).toMatchObject({
      username: "Omar Saleh",
      company_name: "Saleh Stays",
      city_id: data.cities["الرياض"],
      commercial_registration_no: null,
    });
  });
});

test("7. English at 1440: the business flow by SMS, then the stays list header and row", async ({ page }) => {
  await page.goto("/en/login/business");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await snap(page, "b03-b04", "login-phone-en-1440", { full: false });
  await page.locator("#business-phone").fill(HOST_PHONE);
  await page.locator('[data-send="sms"]').click();
  await expect(page.locator('[data-sent-channel="sms"]')).toHaveText("SMS");
  await snap(page, "b03-b04", "login-code-en-1440", { full: false });
  await typeCode(page, OTP);
  await page.waitForURL((u) => u.pathname === "/en/business");
  // The categories row and the header in English at 1440.
  await page.goto("/en/stays");
  await expect(page.locator("[data-categories-row]")).toContainText("Filters");
  await snap(page, "b01", "stays-en-1440", { full: false });
});
