import { expect, test, type Page } from "@playwright/test";
import {
  authCard,
  businessRow,
  closeDb,
  fieldError,
  fillSignup,
  heading,
  mobile,
  one,
  openDb,
  seedCities,
  sendSignupCode,
  signInByPhone,
  snap,
  stamp,
  watchCsp,
  OTP,
} from "./helpers";

/**
 * The same flows at phone width (390 px), in Arabic: the ☰ menu has the two sign-in choices
 * (مستخدم / أعمال); the user form signs in; the business form leads to the provider sign-up,
 * which shows its field errors and then creates the business account.
 */

const P = "phone";
const USER_PHONE = mobile("77");
const PROVIDER_PHONE = mobile("88");
let cities: Record<string, string> = {};

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await openDb();
  cities = await seedCities();
});

test.afterAll(async () => {
  await closeDb();
});

async function openMenu(page: Page) {
  await page.getByRole("button", { name: "فتح القائمة" }).click();
  const group = page.locator("#site-mobile-menu [data-mobile-sign-in]");
  await expect(group).toBeVisible();
  return group;
}

// The CSP checks start after the home page (its photo cards set inline styles already).
test("☰ menu: user and business; the user signs in by phone", async ({ page }) => {
  await page.goto("/ar");
  // The desktop menu button is not shown at this width.
  await expect(page.locator("header [data-sign-in-menu]")).toBeHidden();
  const group = await openMenu(page);
  await expect(page.getByRole("group", { name: "تسجيل الدخول" })).toBeVisible();
  await expect(group.getByRole("link")).toHaveText(["مستخدم", "أعمال"]);
  await snap(page, P, "menu-sign-in-choices", { full: false });

  await group.getByRole("link", { name: "مستخدم" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/login/user");
  const csp = watchCsp(page);
  await expect(heading(page, "دخول المستخدم")).toBeVisible();
  await expect(authCard(page, "user").locator('input[type="radio"][name="actor"]')).toHaveCount(0);
  await snap(page, P, "user-form");
  await signInByPhone(page, USER_PHONE, "/ar/account", P);
  await expect(page.getByText("مسجّل الدخول كـ مستخدم")).toBeVisible();
  await snap(page, P, "user-signed-in");
  await one(`SELECT id FROM user_ordinaries WHERE phone = $1`, [USER_PHONE]);
  await page.context().clearCookies();
  expect(csp).toEqual([]);
});

test("☰ menu -> business form -> provider sign-up (errors, then the account)", async ({ page }) => {
  await page.goto("/ar");
  const group = await openMenu(page);
  await group.getByRole("link", { name: "أعمال" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/login/business");
  const csp = watchCsp(page);
  await expect(heading(page, "دخول الأعمال")).toBeVisible();
  await expect(authCard(page, "business").locator("#password")).toHaveCount(0);
  await snap(page, P, "business-form");

  await page.locator('[data-auth-link="provider-signup"]').click();
  await page.waitForURL((url) => url.pathname === "/ar/register/provider");
  await snap(page, P, "signup-empty");
  await sendSignupCode(page);
  await expect(fieldError(page, "fullName")).toHaveText("أدخل الاسم الكامل.");
  await expect(fieldError(page, "email")).toHaveText("أدخل البريد الإلكتروني.");
  await snap(page, P, "signup-errors");

  const input = {
    fullName: "نورة السبيعي",
    establishment: `مخيم البر ${stamp}`,
    phone: PROVIDER_PHONE,
    email: `phone${stamp}@example.com`,
    city: "جدة",
    cr: `3030${stamp}`,
  };
  await fillSignup(page, input);
  await snap(page, P, "signup-filled");
  await sendSignupCode(page);
  await page.locator("#signup-code").fill(OTP);
  await snap(page, P, "signup-code");
  await page.getByRole("button", { name: "تحقق وأنشئ الحساب" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/business");
  await snap(page, P, "signup-dashboard", { full: false });
  expect(await businessRow(PROVIDER_PHONE)).toMatchObject({
    username: input.fullName,
    company_name: input.establishment,
    email: input.email,
    city_id: cities["جدة"],
    commercial_registration_no: input.cr,
    deleted_at: null,
  });
  expect(csp).toEqual([]);
});
