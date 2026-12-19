import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business "معلومات شخصية" (personal information) page under account settings, against the
 * real backend and web app, in Arabic:
 * 1. the read view: the profile card (name, account-type badge, email, phone), the "بيانات الحساب"
 *    card (identity info + establishment data) and the "نبذة" card, all seeded through the API;
 * 2. the sidebar entry "معلومات شخصية" first under "اعدادات الحساب", current on the page;
 * 3. the "تعديل المعلومات" modal: prefilled fields, phone and city read-only, edit a few fields
 *    and save;
 * 4. the change is verified through GET business/profile AND the users table.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}10`;
const PAGE = "/ar/business/settings/personal";

let db: Client;
type Json = Record<string, unknown>;

async function api(method: string, route: string, bearer: string, body?: unknown) {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      "content-type": "application/json",
      lang: "ar",
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as { data?: unknown } | null;
  return { status: res.status, body: json };
}

async function businessToken(phone: string): Promise<string> {
  const sent = await api("POST", "business/login", "", { phone, type_message: "sms" });
  expect([200, 201]).toContain(sent.status);
  const checked = await api("POST", "business/checkCode", "", { phone, code: OTP });
  const access = (checked.body?.data as { access_token?: string } | undefined)?.access_token;
  expect(access).toBeTruthy();
  return String(access);
}

const subOf = (jwt: string) =>
  String(
    (JSON.parse(Buffer.from(jwt.split(".")[1] ?? "", "base64url").toString()) as { sub: string })
      .sub,
  );

async function rows(sql: string, params: unknown[] = []) {
  return (await db.query(sql, params)).rows as Json[];
}
async function one(sql: string, params: unknown[] = []) {
  const found = await rows(sql, params);
  expect(found, sql).toHaveLength(1);
  return found[0] as Json;
}

let shot = 0;
async function snap(page: Page, name: string) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

async function login(page: Page, nextPath: string, phone: string) {
  // Since header-business-auth a business account without a profile gets the sign-up form first:
  // make the account (API login) and give it a name, so the code opens `nextPath` as before.
  await businessToken(phone);
  await db.query("UPDATE users SET username = $2 WHERE phone = $1", [
    `966${phone.slice(1)}`,
    `e2e ${phone}`,
  ]);
  await page.goto(`/ar/login/business?next=${encodeURIComponent(nextPath)}`);
  await page.locator("#business-phone").fill(phone);
  await page.locator('[data-send="sms"]').click();
  await page.locator('input[name="code_1"]').click();
  await page.keyboard.type(OTP, { delay: 120 });
  await page.waitForURL((url) => url.pathname === nextPath);
  const token = await businessToken(phone);
  return { token, ownerId: subOf(token) };
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
});

test.afterAll(async () => {
  await db?.end();
});

test("view shows the profile, account data and about; the edit modal saves", async ({ page }) => {
  const { token, ownerId } = await login(page, PAGE, PHONE);

  // Seed the profile through the real backend so the view has data (company account).
  const email = `biz${STAMP}@mailinator.com`;
  const identity = `106${STAMP}66`;
  const seed = await api("POST", "business/updateProfileBusiness", token, {
    username: "محمد احمد",
    email,
    type_account: "company",
    company_name: "منتجع أريج",
    commercial_registration_no: "4030666666",
    tax_number: "3125478654125473",
    identity_type: "identity",
    identity_residence: identity,
    about: "نستقبلكم منذ 2015، ونسعى لتقديم تجربة إقامة مريحة لضيوفنا.",
  });
  expect([200, 201]).toContain(seed.status);

  // DIAGNOSTIC (separate account): replicate seed -> "save" (change company/tax/about, re-send the
  // rest) via direct JSON to see the backend's exact response for the second update.
  {
    const dTok = await businessToken(`05${STAMP}88`);
    const common = {
      username: "د",
      email: `d${STAMP}@mailinator.com`,
      type_account: "company",
      commercial_registration_no: "4030666662",
      identity_type: "identity",
      identity_residence: `306${STAMP}66`,
    };
    const dSeed = await api("POST", "business/updateProfileBusiness", dTok, {
      ...common,
      company_name: "منشأة د",
      tax_number: `7${STAMP}00000`,
      about: "x",
    });
    const dSave = await api("POST", "business/updateProfileBusiness", dTok, {
      ...common,
      company_name: "منشأة د الجديدة",
      tax_number: `7${STAMP}11111`,
      about: "y",
    });
    console.log(
      "DIAG seed",
      dSeed.status,
      "save",
      dSave.status,
      "saveBody",
      JSON.stringify(dSave.body).slice(0, 600),
    );
  }

  // ---------- The read view ----------
  await page.goto(PAGE);
  const view = page.locator('[data-page="business-personal"]');
  await expect(view).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("معلومات شخصية");

  // Profile card.
  await expect(view.locator('[data-field="username"]')).toHaveText("محمد احمد");
  await expect(view.locator('[data-field="typeAccountBadge"]')).toHaveText("شركة");
  await expect(view.locator('[data-field="typeAccount"]')).toHaveText("شركة");
  await expect(view.locator('[data-field="email"]')).toHaveText(email);
  await expect(view.locator('[data-field="phone"]')).toContainText("+966");

  // "بيانات الحساب": identity info and establishment data.
  await expect(view.locator('[data-field="identityType"]')).toHaveText("الهوية");
  await expect(view.locator('[data-field="identityResidence"]')).toHaveText(identity);
  await expect(view.locator('[data-field="companyName"]')).toHaveText("منتجع أريج");
  await expect(view.locator('[data-field="commercialRegistrationNo"]')).toHaveText("4030666666");
  await expect(view.locator('[data-field="taxNumber"]')).toHaveText("3125478654125473");

  // "نبذة".
  await expect(view.locator('[data-field="about"]')).toContainText("نستقبلكم منذ 2015");

  // Sidebar: "معلومات شخصية" is the first entry right under the "اعدادات الحساب" section header,
  // and it is current on the page.
  await expect(
    page.locator('aside [data-nav-section="accountSettingsSection"] + li a'),
  ).toHaveAttribute("href", PAGE);
  await expect(page.locator(`aside a[href="${PAGE}"]`)).toHaveAttribute("aria-current", "page");
  await snap(page, "design00-view");

  // ---------- The edit modal ----------
  await view.locator('[data-action="edit-personal"]').click();
  const dialog = page.locator('[data-dialog="edit"]');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "تعديل المعلومات" })).toBeVisible();
  // Prefilled from the profile.
  await expect(dialog.locator("#personal-username")).toHaveValue("محمد احمد");
  await expect(dialog.locator("#personal-email")).toHaveValue(email);
  await expect(dialog.locator("#personal-companyName")).toHaveValue("منتجع أريج");
  await expect(dialog.locator("#personal-taxNumber")).toHaveValue("3125478654125473");
  await expect(dialog.locator("#personal-identityType")).toHaveValue("identity");
  await expect(dialog.locator("#personal-typeAccount")).toHaveValue("company");
  // Phone and city are read-only ("للعرض فقط").
  await expect(dialog.locator('[data-field="phone-readonly"]')).toBeDisabled();
  await expect(dialog.locator('[data-field="city-readonly"]')).toBeDisabled();
  await expect(dialog.locator('[data-field="phone-readonly"]')).toHaveValue(/\+966/);
  await snap(page, "design01-edit-modal");

  // Edit a few fields and save.
  const newAbout = `محدّث ${STAMP} — نقدّم خدمة فندقية فاخرة.`;
  const newTax = `9${STAMP}00000`;
  const newCompany = "منتجع أريج الجديد";
  await dialog.locator("#personal-companyName").fill(newCompany);
  await dialog.locator("#personal-taxNumber").fill(newTax);
  await dialog.locator("#personal-about").fill(newAbout);
  await dialog.locator('[data-save-personal="true"]').click();

  // Fail fast with the backend's message if the save was rejected, instead of a blind timeout.
  const errBanner = page.locator('[data-dialog="edit"] [data-form-error]');
  await expect
    .poll(
      async () => {
        if (await errBanner.count())
          return `REJECTED: ${(await errBanner.first().innerText()).trim()} @ ${page.url()}`;
        return new URL(page.url()).search.includes("dialog") ? "pending" : "saved";
      },
      { timeout: 60_000 },
    )
    .toBe("saved");
  await expect(page.locator('[data-dialog="edit"]')).toHaveCount(0);
  await expect(view.locator('[data-field="companyName"]')).toHaveText(newCompany);
  await expect(view.locator('[data-field="taxNumber"]')).toHaveText(newTax);
  await expect(view.locator('[data-field="about"]')).toContainText(newAbout);
  await snap(page, "design02-view-updated");

  // ---------- Verify the change through the API and the database ----------
  const after = await api("GET", "business/profile", token);
  const user = (after.body?.data as { user: Json }).user;
  expect(user.company_name).toBe(newCompany);
  expect(user.tax_number).toBe(newTax);
  expect(user.about).toBe(newAbout);
  // Untouched fields kept.
  expect(user.identity_residence).toBe(identity);
  expect(user.type_account).toBe("company");

  const row = await one(
    "SELECT company_name, tax_number, about, type_account FROM users WHERE id = $1",
    [ownerId],
  );
  expect(row).toEqual({
    company_name: newCompany,
    tax_number: newTax,
    about: newAbout,
    type_account: "company",
  });
});
