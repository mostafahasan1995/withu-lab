import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business accounting-settings page (design A27) against the real backend and web app, in
 * Arabic. One page, three cards, one save button:
 *  1. إعدادات المستندات: header/footer colour, signature image, financial manager name.
 *  2. سياسة البيع والإرجاع: a Tiptap rich-text editor (the terms editor, 2500-char counter).
 *  3. حسابات الدفع: an accounting account per payment method (نقدي / تحويل بنكي / ...).
 *
 * Real scenario: load the page (the GET added to the backend seeds the payment methods and
 * returns the document defaults), change the colour, the manager name, the policy text and one
 * payment-method account, save (three backend writes behind one button), see the success notice,
 * reload, and check every value is persisted — both in the page and in the database
 * (`accounting_general_settings`, `payment_account_settings`). A second owner sees only their own
 * settings; the page also renders in English.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}11`;
const OTHER_PHONE = `05${STAMP}22`;
const SETTINGS = "/ar/business/accounting/settings";

let db: Client;
let token = "";
let ownerId = "";
let cityId = "";

type Json = Record<string, unknown>;

async function api(method: string, route: string, body?: unknown, bearer = token) {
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
  const sent = await api("POST", "business/login", { phone, type_message: "sms" }, "");
  expect([200, 201]).toContain(sent.status);
  const checked = await api("POST", "business/checkCode", { phone, code: OTP }, "");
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

/** A seeded city for the provider profile (the CI seed creates no city rows). */
async function ensureCity() {
  const existing = await rows(`SELECT id FROM cities WHERE deleted_at IS NULL LIMIT 1`);
  cityId = existing.length
    ? String(existing[0]!.id)
    : String(
        (
          await one(
            `INSERT INTO cities (id, name, updated_at) VALUES (gen_random_uuid(), 'الرياض', now())
               RETURNING id`,
          )
        ).id,
      );
}

/** Give the account a provider profile so sign-in lands on the dashboard (409 = already has one). */
async function registerProfile(phone: string, bearer: string) {
  const r = await api(
    "POST",
    "business/register/profile",
    {
      username: `مالك ${phone}`,
      company_name: `منشأة ${phone}`,
      email: `${phone}@example.com`,
      city_id: cityId,
    },
    bearer,
  );
  expect([200, 201, 409]).toContain(r.status);
}

/** Sign in a business owner (B03 flow: phone -> SMS -> 4-digit OTP) and land on `nextPath`. */
async function login(page: Page, nextPath: string, phone = PHONE) {
  const bearer = await businessToken(phone);
  await registerProfile(phone, bearer);
  await page.goto(`/ar/login/business?next=${encodeURIComponent(nextPath)}`);
  await page.locator("#business-phone").fill(phone);
  await page.locator('[data-send="sms"]').click();
  const boxes = page.locator("[data-code-boxes] input");
  await expect(boxes).toHaveCount(4);
  for (let i = 0; i < OTP.length; i += 1) await boxes.nth(i).fill(OTP[i]!);
  await page.waitForURL((url) => url.pathname === nextPath, { timeout: 60_000 });
  token = bearer;
  ownerId = subOf(bearer);
}

/**
 * Set a native colour input to `hex` and fire React's onChange. React patches the input's own
 * `value` setter and tracks the last value there, so a direct `el.value = …` is not noticed; we
 * must call the prototype setter, then dispatch `input` for React to pick the change up.
 */
async function setColor(page: Page, hex: string) {
  await page.locator('[data-color-input="documentColor"]').evaluate((el, value) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, hex);
}

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  await ensureCity();
});
test.afterAll(async () => {
  await db?.end();
});

test.describe.serial("accounting settings", () => {
  test("1. loads defaults, changes colour + manager + policy + a payment account, saves, persists", async ({
    page,
  }) => {
    await login(page, SETTINGS);
    await expect(page.locator("h1")).toHaveText("اعدادات المحاسبة");

    // Card 1 defaults: the colour starts at the design default #5A409B.
    await expect(page.locator('input[name="documentColor"]')).toHaveValue("#5A409B");
    // Card 3: the GET seeds the payment methods and shows them with an account dropdown each.
    const paymentRows = page.locator("[data-payment-row]");
    await expect(paymentRows.first()).toBeVisible();
    const rowCount = await paymentRows.count();
    // The CI seed creates the payment methods it knows; at least one is linkable to an account.
    expect(rowCount).toBeGreaterThanOrEqual(1);
    await snap(page, "settings-loaded");

    // Fill the documents card. The hidden input carries the hex the form posts.
    await setColor(page, "#1e90c4");
    await expect(page.locator('input[name="documentColor"]')).toHaveValue("#1e90c4");
    await page.locator("#field-accountingManager").fill("لينا المالية");

    // Write the sale/return policy into the Tiptap editor and watch the counter move.
    const editor = page.locator('[data-rich-text="salesPolicy"]');
    await editor.click();
    await page.keyboard.type("الإرجاع متاح خلال 14 يوماً من تاريخ الشراء.");
    await expect(page.locator('[data-char-count="salesPolicy"]')).not.toHaveText("0 /2500");

    // Pick an account for the first payment method, different from the current one.
    const firstRow = paymentRows.first();
    const settingId = String(await firstRow.getAttribute("data-payment-row"));
    const select = firstRow.locator('select[name^="account_"]');
    const current = await select.inputValue();
    const chosen = await select.evaluate((el, cur) => {
      const options = Array.from((el as HTMLSelectElement).options)
        .map((o) => o.value)
        .filter((v) => v && v !== cur);
      return options[0] ?? "";
    }, current);
    expect(chosen).toBeTruthy();
    await select.selectOption(chosen);
    await snap(page, "settings-filled");

    // One button saves all three cards; the page comes back with the success notice.
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL(/saved=1/, { timeout: 60_000 });
    await expect(page.locator('[data-saved="accounting-settings"]')).toBeVisible();
    await snap(page, "settings-saved");

    // Persisted in the database.
    const general = await one(
      `SELECT accounting_manager, document_header_footer_color, sales_and_return_policy
         FROM accounting_general_settings WHERE user_id = $1`,
      [ownerId],
    );
    expect(general.accounting_manager).toBe("لينا المالية");
    expect(general.document_header_footer_color).toBe("0xFF1E90C4");
    expect(String(general.sales_and_return_policy)).toContain("الإرجاع متاح خلال 14 يوم");

    const mapping = await one(
      `SELECT account_tree_id FROM payment_account_settings WHERE id = $1 AND user_id = $2`,
      [settingId, ownerId],
    );
    expect(String(mapping.account_tree_id)).toBe(chosen);

    // Reload: the GET endpoint feeds the saved values back into the page.
    await page.goto(SETTINGS);
    await expect(page.locator('input[name="documentColor"]')).toHaveValue("#1E90C4");
    await expect(page.locator("#field-accountingManager")).toHaveValue("لينا المالية");
    await expect(page.locator('[data-rich-text="salesPolicy"]')).toContainText(
      "الإرجاع متاح خلال 14 يوم",
    );
    await expect(firstRow.locator('select[name^="account_"]')).toHaveValue(chosen);
    await snap(page, "settings-reloaded");
  });

  test("2. a second owner sees only their own settings; English UI", async ({ page }) => {
    await login(page, SETTINGS, OTHER_PHONE);
    // A fresh owner sees the defaults, never the first owner's saved values.
    await expect(page.locator('input[name="documentColor"]')).toHaveValue("#5A409B");
    await expect(page.locator("#field-accountingManager")).toHaveValue("");
    const ownerRows = await rows(
      `SELECT accounting_manager FROM accounting_general_settings WHERE user_id = $1`,
      [ownerId],
    );
    // Either no row yet, or a default one — but never the first owner's manager name.
    for (const r of ownerRows) expect(r.accounting_manager).not.toBe("لينا المالية");
    await snap(page, "settings-second-owner");

    await page.goto("/en/business/accounting/settings");
    await expect(page.locator("h1")).toHaveText("Accounting settings");
    await expect(page.getByText("Document settings")).toBeVisible();
    await expect(page.getByText("Payment accounts")).toBeVisible();
    await snap(page, "settings-english");
  });
});
