import { expect, test } from "@playwright/test";
import {
  api,
  authCard,
  businessRow,
  businessToken,
  closeDb,
  fieldError,
  fillSignup,
  heading,
  mobile,
  one,
  openDb,
  rows,
  seedCities,
  sendSignupCode,
  signInButton,
  signInByPhone,
  signInMenu,
  snap,
  stamp,
  stored,
  watchCsp,
  OTP,
  type Json,
} from "./helpers";

/**
 * The web sign-in split and the service-provider sign-up at 1440 px, in Arabic (English at the
 * end), against the real backend and web app:
 * a. the header "تسجيل الدخول" menu (mouse and keyboard) with مستخدم / أعمال; /login chooser;
 * b. user form (phone + email tabs, no account-type radio) -> OTP 0000 -> /account as a user;
 * c. business form (phone only) -> OTP 0000 -> the business dashboard;
 * d. provider sign-up with every field, and without the optional commercial registration number
 *    -> signed in as business; the saved row checked in the database and the API;
 * e. sign-up with a phone that already has a business profile -> error, row unchanged;
 * f. field errors (required, email format, phone, taken email, wrong code) in Arabic;
 * g. guarded pages -> the right form with `next`, back there after sign-in (and after sign-up).
 * No Content-Security-Policy violation on any page.
 */

const P = "desktop";
const USER_PHONE = mobile("11");
const BUSINESS_PHONE = mobile("22");
const PROVIDER_PHONE = mobile("33");
const NO_CR_PHONE = mobile("44");
const TAKEN_EMAIL_PHONE = mobile("55");
const NEXT_PHONE = mobile("66");
const PROVIDER = {
  fullName: "مصطفى حسن",
  establishment: `منتجع النور ${stamp}`,
  phone: PROVIDER_PHONE,
  email: `provider${stamp}@example.com`,
  city: "الرياض",
  cr: `1010${stamp}`,
};
let cities: Record<string, string> = {};

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await openDb();
  cities = await seedCities();
});

test.afterAll(async () => {
  await closeDb();
});

test("a. header sign-in menu: user and business (mouse and keyboard); /login chooser", async ({
  page,
}) => {
  // The CSP check starts after the home page: its photo cards (next/image) already set inline
  // styles before this change; the header itself is checked on every page below.
  await page.goto("/ar");
  const button = signInButton(page);
  await expect(button).toHaveText("تسجيل الدخول");
  await expect(button).toHaveAttribute("aria-haspopup", "menu");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await snap(page, P, "home-header", { full: false });

  await button.click();
  const menu = signInMenu(page);
  await expect(menu).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("menuitem")).toHaveText(["مستخدم", "أعمال"]);
  await snap(page, P, "header-sign-in-menu", { full: false });

  // Escape closes it and gives the focus back to the button.
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  // Keyboard: ArrowDown opens on the first item, ArrowDown moves, Enter follows the link.
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "مستخدم" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "أعمال" })).toBeFocused();
  await snap(page, P, "header-menu-keyboard", { full: false });
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => url.pathname === "/ar/login/business");
  const csp = watchCsp(page);
  await expect(heading(page, "دخول الأعمال")).toBeVisible();

  // A click outside closes it.
  await signInButton(page).click();
  await expect(signInMenu(page)).toBeVisible();
  await page.locator("main").click({ position: { x: 10, y: 10 } });
  await expect(signInMenu(page)).toBeHidden();

  // /login still works: a chooser with the two forms; old ?method=email opens the user email tab.
  await page.goto("/ar/login");
  await expect(heading(page, "تسجيل الدخول")).toBeVisible();
  await expect(page.locator("[data-login-choice]")).toHaveCount(2);
  await expect(page.locator('[data-login-choice="user"]')).toHaveAttribute("href", "/ar/login/user");
  await expect(page.locator('[data-login-choice="business"]')).toHaveAttribute(
    "href",
    "/ar/login/business",
  );
  await snap(page, P, "login-chooser");
  await page.goto("/ar/login?method=email");
  await expect(page).toHaveURL(/\/ar\/login\/user\?method=email$/);
  await expect(page.locator("#password")).toBeVisible();
  expect(csp).toEqual([]);
});

test("b. user: header menu -> user form (phone + email, no account type) -> OTP -> /account", async ({
  page,
}) => {
  const csp = watchCsp(page);
  await page.goto("/ar/login");
  await signInButton(page).click();
  await signInMenu(page).getByRole("menuitem", { name: "مستخدم" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/login/user");
  const card = authCard(page, "user");
  await expect(heading(page, "دخول المستخدم")).toBeVisible();
  await expect(card.getByRole("link", { name: "رقم الجوال" })).toHaveAttribute("aria-current", "page");
  await expect(card.getByRole("link", { name: "البريد الإلكتروني" })).toBeVisible();
  // No "account type" radio any more: the form is the user's.
  await expect(card.locator('input[type="radio"][name="actor"]')).toHaveCount(0);
  await expect(card.getByText("نوع الحساب")).toHaveCount(0);
  await expect(card.locator('input[type="hidden"][name="actor"]')).toHaveValue("ordinary");
  await snap(page, P, "user-form-phone");

  await card.getByRole("link", { name: "البريد الإلكتروني" }).click();
  await expect(page.locator("#password")).toBeVisible();
  await snap(page, P, "user-form-email");
  await card.getByRole("link", { name: "رقم الجوال" }).click();
  await expect(page.locator("#phone")).toBeVisible();

  await signInByPhone(page, USER_PHONE, "/ar/account", P);
  await expect(page.getByText("مسجّل الدخول كـ مستخدم")).toBeVisible();
  await snap(page, P, "user-signed-in");
  // An ordinary account, not a business one.
  await one(`SELECT id FROM user_ordinaries WHERE phone = $1`, [USER_PHONE]);
  expect(await rows(`SELECT id FROM users WHERE phone = $1`, [stored(USER_PHONE)])).toHaveLength(0);

  await page.getByRole("button", { name: "تسجيل الخروج" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/login");
  expect(csp).toEqual([]);
});

test("c. business: header menu -> business form (phone only) -> OTP -> dashboard", async ({
  page,
}) => {
  const csp = watchCsp(page);
  await page.goto("/ar/login");
  await signInButton(page).click();
  await signInMenu(page).getByRole("menuitem", { name: "أعمال" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/login/business");
  const card = authCard(page, "business");
  await expect(heading(page, "دخول الأعمال")).toBeVisible();
  // Phone only: no email tab, no password, no account type radio.
  await expect(card.getByRole("link", { name: "البريد الإلكتروني" })).toHaveCount(0);
  await expect(card.locator("#password")).toHaveCount(0);
  await expect(card.locator('input[type="radio"][name="actor"]')).toHaveCount(0);
  await expect(card.locator('input[type="hidden"][name="actor"]')).toHaveValue("business");
  await expect(card.getByLabel("رسالة SMS")).toBeChecked();
  await expect(card.locator('[data-auth-link="provider-signup"]')).toHaveText("سجّل كمزود خدمة");
  await snap(page, P, "business-form");

  await signInByPhone(page, BUSINESS_PHONE, "/ar/business", P);
  await expect(page.getByText("مساحة المالك").first()).toBeVisible();
  await snap(page, P, "business-dashboard");
  await businessRow(BUSINESS_PHONE);
  expect(csp).toEqual([]);
});

test("d. provider sign-up: every field, OTP 0000 -> business dashboard; row and API checked", async ({
  page,
}) => {
  const csp = watchCsp(page);
  await page.goto("/ar/login/business");
  await page.locator('[data-auth-link="provider-signup"]').click();
  await page.waitForURL((url) => url.pathname === "/ar/register/provider");
  await expect(heading(page, "التسجيل كمزود خدمة")).toBeVisible();
  await expect(page.locator('label[for="signup-cr"]')).toContainText("(اختياري)");
  await expect(page.locator("#signup-city option")).toContainText(["اختر المدينة", "الرياض", "جدة"]);
  await snap(page, P, "signup-empty");

  await fillSignup(page, PROVIDER);
  await snap(page, P, "signup-filled");
  await sendSignupCode(page);
  await expect(page.locator('form[data-step="code"]')).toBeVisible();
  await expect(page.getByText(`أرسلنا رمزًا من 4 أرقام إلى ${stored(PROVIDER_PHONE)}.`)).toBeVisible();
  await page.locator("#signup-code").fill(OTP);
  await snap(page, P, "signup-code");
  await page.getByRole("button", { name: "تحقق وأنشئ الحساب" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/business");
  // The dashboard shows the new establishment as the workspace.
  await expect(page.getByText(PROVIDER.establishment).first()).toBeVisible();
  await snap(page, P, "signup-done-dashboard");

  const row = await businessRow(PROVIDER_PHONE);
  expect(row).toMatchObject({
    username: PROVIDER.fullName,
    company_name: PROVIDER.establishment,
    email: PROVIDER.email,
    city_id: cities["الرياض"],
    commercial_registration_no: PROVIDER.cr,
    status_account: "active",
    deleted_at: null,
  });
  // The account works at once: a normal login and the profile API.
  const token = await businessToken(PROVIDER_PHONE);
  const profile = await api("GET", "business/profile", undefined, token);
  expect(profile.status).toBe(200);
  expect((profile.body?.data as { user: Json }).user).toMatchObject({
    id: row.id,
    username: PROVIDER.fullName,
    company_name: PROVIDER.establishment,
    email: PROVIDER.email,
    city_id: cities["الرياض"],
    commercial_registration_no: PROVIDER.cr,
  });
  expect(csp).toEqual([]);
});

test("d2. provider sign-up without the commercial registration number (optional), by WhatsApp", async ({
  page,
}) => {
  const csp = watchCsp(page);
  await page.goto("/ar/register/provider");
  await fillSignup(page, {
    fullName: "سارة أحمد",
    establishment: `شاليهات الواحة ${stamp}`,
    phone: NO_CR_PHONE,
    email: `nocr${stamp}@example.com`,
    city: "جدة",
    channel: "whatsapp",
  });
  await snap(page, P, "signup-no-cr-filled");
  await sendSignupCode(page);
  await page.locator("#signup-code").fill(OTP);
  await page.getByRole("button", { name: "تحقق وأنشئ الحساب" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/business");
  await snap(page, P, "signup-no-cr-dashboard");
  expect(await businessRow(NO_CR_PHONE)).toMatchObject({
    username: "سارة أحمد",
    company_name: `شاليهات الواحة ${stamp}`,
    email: `nocr${stamp}@example.com`,
    city_id: cities["جدة"],
    commercial_registration_no: null,
  });
  expect(csp).toEqual([]);
});

test("f. field errors in Arabic: required, email format, phone, wrong code, taken email", async ({
  page,
}) => {
  const csp = watchCsp(page);
  await page.goto("/ar/register/provider");
  await sendSignupCode(page);
  await expect(page.locator('[data-signup-error="fields"]')).toHaveText("تحقق من الحقول المظللة.");
  await expect(fieldError(page, "fullName")).toHaveText("أدخل الاسم الكامل.");
  await expect(fieldError(page, "establishment")).toHaveText("أدخل اسم المنشأة.");
  await expect(fieldError(page, "phone")).toHaveText("أدخل رقم الجوال.");
  await expect(fieldError(page, "email")).toHaveText("أدخل البريد الإلكتروني.");
  await expect(fieldError(page, "city")).toHaveText("اختر المدينة.");
  await expect(fieldError(page, "cr")).toHaveCount(0);
  await expect(page.locator("#signup-email")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#signup-email")).toHaveAttribute("aria-describedby", "signup-email-error");
  await snap(page, P, "signup-required-errors");

  // A bad email: the other values stay.
  await fillSignup(page, { ...PROVIDER, phone: TAKEN_EMAIL_PHONE, email: "owner@" });
  await sendSignupCode(page);
  await expect(fieldError(page, "email")).toHaveText("أدخل بريدًا إلكترونيًا صحيحًا، مثل name@example.com.");
  await expect(fieldError(page, "fullName")).toHaveCount(0);
  await expect(page.locator("#signup-fullName")).toHaveValue(PROVIDER.fullName);
  await expect(page.locator("#signup-city")).toHaveValue(cities["الرياض"]!);
  await snap(page, P, "signup-bad-email");

  // A number that is not a Saudi mobile (the backend refuses to send a code).
  await page.locator("#signup-email").fill(`other${stamp}@example.com`);
  await page.locator("#signup-phone").fill("0412345678");
  await sendSignupCode(page);
  await expect(fieldError(page, "phone")).toHaveText("أدخل رقم جوال صحيحًا، مثل 05XXXXXXXX.");
  await snap(page, P, "signup-bad-phone");

  // The email of another account: the code is right, the backend refuses the email.
  await page.locator("#signup-phone").fill(TAKEN_EMAIL_PHONE);
  await page.locator("#signup-email").fill(PROVIDER.email);
  await page.locator("#signup-cr").fill("");
  await sendSignupCode(page);
  await page.locator("#signup-code").fill("1111");
  await page.getByRole("button", { name: "تحقق وأنشئ الحساب" }).click();
  await expect(page.locator('[data-signup-error="invalid_code"]')).toHaveText(
    "رمز التحقق غير صحيح أو منتهي. اطلب رمزًا جديدًا.",
  );
  await snap(page, P, "signup-wrong-code");
  await page.locator("#signup-code").fill(OTP);
  await page.getByRole("button", { name: "تحقق وأنشئ الحساب" }).click();
  await expect(fieldError(page, "email")).toHaveText("هذا البريد مستخدم في حساب آخر.");
  await expect(page.locator("#signup-email")).toHaveValue(PROVIDER.email);
  await snap(page, P, "signup-email-taken");
  // Nothing was saved on that phone's account.
  expect(await businessRow(TAKEN_EMAIL_PHONE)).toMatchObject({
    username: null,
    company_name: null,
    email: null,
    city_id: null,
  });
  expect(csp).toEqual([]);
});

test("e. sign-up with a phone that already has a business profile: refused, data unchanged", async ({
  page,
}) => {
  const csp = watchCsp(page);
  const before = await businessRow(PROVIDER_PHONE);
  await page.goto("/ar/register/provider");
  await fillSignup(page, {
    fullName: "شخص آخر",
    establishment: "منشأة أخرى",
    phone: PROVIDER_PHONE,
    email: `someone${stamp}@example.com`,
    city: "جدة",
    cr: `2020${stamp}`,
  });
  await sendSignupCode(page);
  await page.locator("#signup-code").fill(OTP);
  await page.getByRole("button", { name: "تحقق وأنشئ الحساب" }).click();
  const alert = page.locator('[data-signup-error="account_exists"]');
  await expect(alert).toContainText("هذا الرقم لديه حساب مسجّل من قبل.");
  await expect(alert.getByRole("link", { name: "سجّل الدخول بحساب الأعمال" })).toBeVisible();
  await expect(page).toHaveURL(/\/ar\/register\/provider$/);
  await snap(page, P, "signup-phone-has-account");

  const after = await businessRow(PROVIDER_PHONE);
  expect(after).toEqual(before);
  expect(after.company_name).toBe(PROVIDER.establishment);

  await alert.getByRole("link", { name: "سجّل الدخول بحساب الأعمال" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/login/business");
  await snap(page, P, "signup-exists-to-business-login");
  expect(csp).toEqual([]);
});

test("g. guarded pages open the right form with next and come back after sign-in / sign-up", async ({
  page,
}) => {
  const csp = watchCsp(page);
  await page.goto("/ar/business/bookings");
  await page.waitForURL((url) => url.pathname === "/ar/login/business");
  expect(new URL(page.url()).searchParams.get("next")).toBe("/ar/business/bookings");
  await expect(heading(page, "دخول الأعمال")).toBeVisible();
  await snap(page, P, "guard-business-form");
  await signInByPhone(page, BUSINESS_PHONE, "/ar/business/bookings");
  await expect(heading(page, "الحجوزات")).toBeVisible();
  await snap(page, P, "guard-back-to-bookings");
  await page.context().clearCookies();

  // The account pages use the user form.
  await page.goto("/ar/account");
  await page.waitForURL((url) => url.pathname === "/ar/login/user");
  expect(new URL(page.url()).searchParams.get("next")).toBe("/ar/account");
  await expect(heading(page, "دخول المستخدم")).toBeVisible();
  await snap(page, P, "guard-user-form");

  // Old links: /login?next=<business page> lands on the business form, next kept.
  await page.goto(`/ar/login?next=${encodeURIComponent("/ar/business/terms")}`);
  await page.waitForURL((url) => url.pathname === "/ar/login/business");
  expect(new URL(page.url()).searchParams.get("next")).toBe("/ar/business/terms");

  // Sign-up from there keeps next and lands on it.
  await page.locator('[data-auth-link="provider-signup"]').click();
  await page.waitForURL((url) => url.pathname === "/ar/register/provider");
  expect(new URL(page.url()).searchParams.get("next")).toBe("/ar/business/terms");
  await fillSignup(page, {
    fullName: "خالد العتيبي",
    establishment: `استراحة الربيع ${stamp}`,
    phone: NEXT_PHONE,
    email: `next${stamp}@example.com`,
    city: "الرياض",
  });
  await sendSignupCode(page);
  await page.locator("#signup-code").fill(OTP);
  await page.getByRole("button", { name: "تحقق وأنشئ الحساب" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/business/terms");
  await snap(page, P, "guard-signup-back-to-terms");
  expect((await businessRow(NEXT_PHONE)).company_name).toBe(`استراحة الربيع ${stamp}`);
  expect(csp).toEqual([]);
});

test("English: chooser, business form and sign-up errors", async ({ page }) => {
  const csp = watchCsp(page);
  await page.goto("/en/login");
  await expect(heading(page, "Sign in")).toBeVisible();
  await snap(page, P, "en-login-chooser");
  await page.locator('[data-login-choice="business"]').click();
  await expect(heading(page, "Business sign in")).toBeVisible();
  await snap(page, P, "en-business-form");
  await page.locator('[data-auth-link="provider-signup"]').click();
  await expect(heading(page, "Sign up as a service provider")).toBeVisible();
  await page.getByRole("button", { name: "Send verification code" }).click();
  await expect(fieldError(page, "fullName")).toHaveText("Enter your full name.");
  await expect(fieldError(page, "city")).toHaveText("Choose the city.");
  await snap(page, P, "en-signup-errors");
  await page.locator("header [data-sign-in-menu] > button").click();
  await expect(page.locator('header [role="menu"] [role="menuitem"]')).toHaveText([
    "User",
    "Business",
  ]);
  await snap(page, P, "en-header-menu", { full: false });
  expect(csp).toEqual([]);
});
