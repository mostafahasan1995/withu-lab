import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business "property terms" page (/ar/business/terms) against the real backend and web app:
 * 1. empty page, the sidebar entry, a save with missing texts and a bad number (errors, no row);
 * 2. both switches on with their values, every tool of both rich text editors, save; the row in
 *    the database, the business API and the public API hold the same sanitized HTML;
 * 3. the page shows the saved terms again; HTML sent straight to the API is sanitized there,
 *    and a text over 2500 visible characters is refused there (markup does not count);
 * 4. the days rule works on the real cancel route: a tenant cannot ask to cancel an accepted
 *    booking 2 days before its start while "3 days" is on; after switching it off (and the
 *    insurance off) in the page, the same request goes through;
 * 5. English, a phone-size screen, and no CSP violation (no inline styles) anywhere.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");
/** The signed-in business session, shared by every test (each test gets a new browser context). */
const STATE = path.resolve(__dirname, "..", ".auth", "business.json");

const PHONE = `05${String(Date.now()).slice(-8)}`;
const TENANT_PHONE = `05${String(Date.now() + 4321).slice(-8)}`;

let db: Client;
let token = "";
let ownerId = "";
const cspErrors: string[] = [];

async function api(method: string, route: string, body?: unknown, bearer = token) {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      "content-type": "application/json",
      lang: "en",
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as {
    data?: unknown;
    message?: string;
  } | null;
  return { status: res.status, body: json };
}

/** OTP login through the API; returns the token and the account id (`sub`). */
async function apiLogin(kind: "business" | "ordinaries", phone: string) {
  expect((await api("POST", `${kind}/login`, { phone, type_message: "sms" }, "")).status).toBe(200);
  const checked = await api("POST", `${kind}/checkCode`, { phone, code: OTP }, "");
  const access = (checked.body?.data as { access_token: string }).access_token;
  expect(access).toBeTruthy();
  const payload = access.split(".")[1] ?? "";
  const sub = String((JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub: string }).sub);
  return { access, sub };
}

async function termsRow() {
  const { rows } = await db.query(
    `SELECT insurance, insurance_value, conditions, cancellation_policy,
            number_cancellation_days, number_cancellation_days_value
       FROM terms_conditions_users WHERE user_id = $1`,
    [ownerId],
  );
  return rows[0] as
    | {
        insurance: boolean;
        insurance_value: string;
        conditions: string;
        cancellation_policy: string;
        number_cancellation_days: boolean;
        number_cancellation_days_value: number;
      }
    | undefined;
}

let shot = 0;
async function snap(page: Page, name: string) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

function watchCsp(page: Page) {
  page.on("console", (msg) => {
    const text = msg.text();
    if (/Content Security Policy|Refused to (apply|load|execute)/i.test(text)) cspErrors.push(text);
  });
  page.on("dialog", (dialog) => {
    cspErrors.push(`dialog: ${dialog.message()}`);
    void dialog.dismiss();
  });
}

async function login(browser: Browser, nextPath: string) {
  // A fresh context (the shared session file does not exist yet).
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  watchCsp(page);
  await page.goto(`/ar/login?next=${encodeURIComponent(nextPath)}`);
  await page.getByLabel("حساب أعمال").check();
  await page.locator("#phone").fill(PHONE);
  await snap(page, "login");
  await page.getByRole("button", { name: "أرسل الرمز" }).click();
  await page.locator("#code").fill(OTP);
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await page.waitForURL((url) => url.pathname === nextPath);
  await context.storageState({ path: STATE });
  await context.close();
  const owner = await apiLogin("business", PHONE);
  token = owner.access;
  ownerId = owner.sub;
}

const editorOf = (page: Page, name: "conditions" | "cancellationPolicy") =>
  page.locator(`[data-rich-text="${name}"]`);
const toolbarOf = (page: Page, label: string) =>
  page.getByRole("toolbar", { name: `أدوات تنسيق ${label}` });
const tool = (bar: Locator, name: string) => bar.getByRole("button", { name, exact: true });
const insuranceSwitch = (page: Page) => page.getByRole("switch", { name: "هل يوجد تأمين مسترد؟" });
const daysSwitch = (page: Page) =>
  page.getByRole("switch", { name: "هل تريد تقييد إلغاء الحجز بالأيام السابقة لبدء الحجز؟" });
const save = (page: Page) => page.getByRole("button", { name: "حفظ", exact: true });

/** Clicks a mark tool, types, and clicks it again (the mark covers exactly `text`). */
async function marked(page: Page, bar: Locator, toolName: string, text: string) {
  await tool(bar, toolName).click();
  await expect(tool(bar, toolName)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.type(text);
  await tool(bar, toolName).click();
}

test.describe.configure({ mode: "serial" });
test.use({ storageState: STATE });

test.beforeAll(async ({ browser }) => {
  mkdirSync(SHOTS, { recursive: true });
  mkdirSync(path.dirname(STATE), { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
  await login(browser, "/ar/business/terms");
});

test.afterAll(async () => {
  await db?.end();
});

test("starts empty and refuses missing texts and a bad number", async ({ page }) => {
  watchCsp(page);
  await page.goto("/ar/business/terms");

  await expect(page.getByRole("heading", { level: 1, name: "شروط العقارات" })).toBeVisible();
  const entry = page.getByRole("link", { name: "شروط العقارات" }).first();
  await expect(entry).toHaveAttribute("aria-current", "page");
  await expect(insuranceSwitch(page)).toHaveAttribute("aria-checked", "false");
  await expect(daysSwitch(page)).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("#field-insuranceValue")).toBeDisabled();
  await expect(page.locator("#field-cancellationDaysValue")).toBeDisabled();
  await expect(editorOf(page, "conditions")).toBeVisible();
  await expect(page.locator('[data-char-count="conditions"]')).toHaveText("0 /2500");
  await snap(page, "terms-empty");

  // The days switch on with a fraction, both texts empty.
  await daysSwitch(page).click();
  await page.locator("#field-cancellationDaysValue").fill("2.5");
  await save(page).click();
  await expect(page.locator('[data-form-error="invalid"]')).toContainText(
    "راجع الحقول المُعلَّمة ثم حاول مرة أخرى.",
  );
  await expect(page.locator("#field-conditions-error")).toHaveText("هذا الحقل مطلوب.");
  await expect(page.locator("#field-cancellationPolicy-error")).toHaveText("هذا الحقل مطلوب.");
  await expect(page.locator("#field-cancellationDaysValue-error")).toHaveText(
    "أدخل رقماً صحيحاً بدون كسور.",
  );
  // The typed values stay.
  await expect(daysSwitch(page)).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#field-cancellationDaysValue")).toHaveValue("2.5");
  await snap(page, "terms-errors");
  expect(await termsRow()).toBeUndefined();
});

test("saves both switches and every editor tool, sanitized and the same everywhere", async ({
  page,
}) => {
  watchCsp(page);
  await page.goto("/ar/business/terms");

  await insuranceSwitch(page).click();
  await expect(insuranceSwitch(page)).toHaveAttribute("aria-checked", "true");
  await page.locator("#field-insuranceValue").fill("120");
  await daysSwitch(page).click();
  await page.locator("#field-cancellationDaysValue").fill("3");
  await expect(page.locator("#field-cancellationDaysValue-hint")).toHaveText(
    "يمكن للمستأجر إلغاء الحجز حتى 3 أيام قبل بدء الحجز.",
  );

  // ----- the terms: every tool of the toolbar
  const bar = toolbarOf(page, "الشروط");
  const editor = editorOf(page, "conditions");
  await editor.click();
  await bar.getByLabel("نمط النص").selectOption("h2");
  await page.keyboard.type("شروط الإقامة");
  await page.keyboard.press("Enter");
  await expect(bar.getByLabel("نمط النص")).toHaveValue("paragraph");

  await marked(page, bar, "عريض", "ممنوع التدخين");
  await page.keyboard.type(" ");
  await marked(page, bar, "مائل", "داخل الوحدة");
  await page.keyboard.type(" ");
  await marked(page, bar, "تسطير", "الهدوء بعد");
  await page.keyboard.type(" ");
  await marked(page, bar, "رمز", "22:00");
  await page.keyboard.type(" ");
  await marked(page, bar, "يتوسطه خط", "الحفلات");
  await page.keyboard.press("Enter");
  await page.keyboard.type("H");
  await marked(page, bar, "نص سفلي", "2");
  await page.keyboard.type("O m");
  await marked(page, bar, "نص علوي", "2");
  await page.keyboard.type(" ");
  await marked(page, bar, "تظليل", "مهم");
  await page.keyboard.press("Enter");

  // Lists: a bullet with a nested item (indent, outdent, indent again), then a numbered one.
  await tool(bar, "قائمة نقطية").click();
  await page.keyboard.type("البند الأول");
  await page.keyboard.press("Enter");
  await page.keyboard.type("البند الفرعي");
  await tool(bar, "زيادة المسافة البادئة").click();
  await expect(editor.locator("ul ul li")).toHaveCount(1);
  await tool(bar, "إنقاص المسافة البادئة").click();
  await expect(editor.locator("ul ul")).toHaveCount(0);
  await tool(bar, "زيادة المسافة البادئة").click();
  await expect(editor.locator("ul ul li")).toHaveText("البند الفرعي");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
  await tool(bar, "قائمة مرقّمة").click();
  await page.keyboard.type("الخطوة الأولى");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");

  // Quote, then a centred paragraph.
  await tool(bar, "اقتباس").click();
  await page.keyboard.type("يُسترد التأمين بعد المغادرة");
  await page.keyboard.press("Enter");
  await tool(bar, "اقتباس").click();
  await page.keyboard.type("نتمنى لكم إقامة سعيدة");
  await tool(bar, "توسيط").click();
  await expect(tool(bar, "توسيط")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await tool(bar, "محاذاة إلى البداية").click();
  await tool(bar, "ضبط النص").click();
  await tool(bar, "محاذاة إلى النهاية").click();
  await tool(bar, "محاذاة إلى البداية").click();

  // Clear formatting: bold text, selected, loses its bold.
  await marked(page, bar, "عريض", "نص بلا تنسيق");
  await page.keyboard.press("Shift+Home");
  await tool(bar, "مسح التنسيق").click();
  await expect(editor.locator("strong", { hasText: "نص بلا تنسيق" })).toHaveCount(0);
  await page.keyboard.press("End");

  // Undo and redo of a separate typing step.
  await page.waitForTimeout(800);
  await page.keyboard.type(" مؤقت");
  await page.waitForTimeout(800);
  await tool(bar, "تراجع").click();
  await expect(editor).not.toContainText("مؤقت");
  await tool(bar, "إعادة").click();
  await expect(editor).toContainText("مؤقت");
  await tool(bar, "تراجع").click();
  await expect(editor).not.toContainText("مؤقت");

  const count = Number((await page.locator('[data-char-count="conditions"]').innerText()).split(" ")[0]);
  expect(count).toBeGreaterThan(100);
  expect(count).toBeLessThanOrEqual(2500);

  // ----- the cancellation policy
  const policyBar = toolbarOf(page, "سياسة الإلغاء");
  await editorOf(page, "cancellationPolicy").click();
  await page.keyboard.type("الإلغاء مجاني حتى ");
  await marked(page, policyBar, "عريض", "3 أيام");
  await page.keyboard.type(" قبل بدء الحجز.");
  await expect(page.locator(`[data-rich-text] [style]`)).toHaveCount(0);
  await snap(page, "terms-filled");

  await save(page).click();
  await page.waitForURL((url) => url.searchParams.get("saved") === "1");
  await expect(page.locator('[data-saved="terms"]')).toHaveText("تم حفظ الشروط.");

  // ----- the database row
  const row = await termsRow();
  expect(row).toBeDefined();
  if (!row) return;
  expect(row.insurance).toBe(true);
  expect(Number(row.insurance_value)).toBe(120);
  expect(row.number_cancellation_days).toBe(true);
  expect(row.number_cancellation_days_value).toBe(3);
  const html = row.conditions;
  for (const part of [
    "<h2>شروط الإقامة</h2>",
    "<strong>ممنوع التدخين</strong>",
    "<em>داخل الوحدة</em>",
    "<u>الهدوء بعد</u>",
    "<code>22:00</code>",
    "<s>الحفلات</s>",
    "<sub>2</sub>",
    "<sup>2</sup>",
    "<mark>مهم</mark>",
    "<li><p>البند الأول</p><ul><li><p>البند الفرعي</p></li></ul></li>",
    "<ol><li><p>الخطوة الأولى</p></li></ol>",
    "<blockquote><p>يُسترد التأمين بعد المغادرة</p></blockquote>",
    '<p class="text-align-center">نتمنى لكم إقامة سعيدة</p>',
    "<p>نص بلا تنسيق</p>",
  ]) {
    expect(html, part).toContain(part);
  }
  expect(html).not.toContain("style=");
  expect(html).not.toContain("مؤقت");
  expect(row.cancellation_policy).toBe(
    "<p>الإلغاء مجاني حتى <strong>3 أيام</strong> قبل بدء الحجز.</p>",
  );

  // ----- the business API and the public API serve the same
  const own = await api("GET", "business/terms");
  expect(own.status).toBe(200);
  expect(own.body?.data).toMatchObject({
    insurance: 1,
    insurance_value: 120,
    conditions: html,
    cancellation_policy: row.cancellation_policy,
    number_cancellation_days: 1,
    number_cancellation_days_value: 3,
    user_id: ownerId,
  });
  const publicTerms = await api("GET", `terms/${ownerId}`, undefined, "");
  expect(publicTerms.status).toBe(200);
  expect((publicTerms.body?.data as { conditions: string }).conditions).toBe(html);

  // ----- the page shows the saved terms again
  await page.reload();
  await expect(insuranceSwitch(page)).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#field-insuranceValue")).toHaveValue("120");
  await expect(page.locator("#field-cancellationDaysValue")).toHaveValue("3");
  const shown = editorOf(page, "conditions");
  await expect(shown.locator("h2")).toHaveText("شروط الإقامة");
  await expect(shown.locator("strong", { hasText: "ممنوع التدخين" })).toBeVisible();
  await expect(shown.locator("p.text-align-center")).toHaveText("نتمنى لكم إقامة سعيدة");
  await expect(shown.locator("mark")).toHaveText("مهم");
  await snap(page, "terms-saved");
});

test("the server sanitizes HTML sent straight to the API and limits its length", async ({ page }) => {
  watchCsp(page);
  const row = (await api("GET", "business/terms")).body?.data as Record<string, unknown>;
  const current = Object.fromEntries(
    [
      "insurance",
      "insurance_value",
      "conditions",
      "cancellation_policy",
      "number_cancellation_days",
      "number_cancellation_days_value",
    ].map((key) => [key, row[key]]),
  );
  const sent = await api("POST", "business/terms", {
    ...current,
    conditions:
      '<p onclick="alert(1)" style="color:red">مرحبا<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">رابط</a></p>',
  });
  expect(sent.status).toBe(201);
  expect((await termsRow())?.conditions).toBe("<p>مرحبارابط</p>");
  await page.goto("/ar/business/terms");
  await expect(editorOf(page, "conditions")).toHaveText("مرحبارابط");
  await expect(editorOf(page, "conditions").locator("img, script, a")).toHaveCount(0);
  // The backend limits each text to 2500 visible characters too (markup does not count).
  const full = await api("POST", "business/terms", {
    ...current,
    conditions: `<p><strong>${"ا".repeat(2500)}</strong></p>`,
  });
  expect(full.status).toBe(201);
  const tooLong = await api("POST", "business/terms", {
    ...current,
    conditions: `<p>${"ا".repeat(2501)}</p>`,
  });
  expect(tooLong.status).toBe(400);
  expect(tooLong.body?.message).toBe(
    "The conditions may not be longer than 2500 characters (formatting does not count).",
  );
  // Back to the terms of the previous test.
  expect((await api("POST", "business/terms", current)).status).toBe(201);
});

test("the days rule blocks a tenant's cancellation until it is switched off in the page", async ({
  page,
}) => {
  watchCsp(page);
  const tenant = await apiLogin("ordinaries", TENANT_PHONE);
  const { rows } = await db.query(
    `INSERT INTO reservations (id, user_id, user_ordinary_id, reservation_source, status, "from", "to", updated_at)
     VALUES (gen_random_uuid(), $1, $2, 'with_u', 'accept', now() + interval '2 days', now() + interval '4 days', now())
     RETURNING id`,
    [ownerId, tenant.sub],
  );
  const reservationId = String(rows[0].id);
  const cancel = () =>
    api("POST", `ordinaries/reservation/cancellation/${reservationId}/1`, { reason: "e2e" }, tenant.access);

  const blocked = await cancel();
  expect(blocked.status).toBe(400);
  expect(blocked.body?.message).toContain("violates the lessor's terms and conditions");
  expect(blocked.body?.message).toContain("3 days");

  // Switch both questions off in the page; their values stay.
  await page.goto("/ar/business/terms");
  await insuranceSwitch(page).click();
  await daysSwitch(page).click();
  await expect(page.locator("#field-insuranceValue")).toBeDisabled();
  await expect(page.locator("#field-cancellationDaysValue")).toBeDisabled();
  await snap(page, "terms-switches-off");
  await save(page).click();
  await page.waitForURL((url) => url.searchParams.get("saved") === "1");
  await expect(daysSwitch(page)).toHaveAttribute("aria-checked", "false");
  const row = await termsRow();
  expect(row).toMatchObject({ insurance: false, number_cancellation_days: false });
  expect(Number(row?.insurance_value)).toBe(120);
  expect(row?.number_cancellation_days_value).toBe(3);

  const allowed = await cancel();
  expect(allowed.status).toBe(200);
  expect(allowed.body?.message).toBe("The cancellation request has been submitted successfully.");
  const requests = await db.query(
    "SELECT count(*)::int AS n FROM cancellation_requests WHERE reservation_id = $1",
    [reservationId],
  );
  expect(requests.rows[0].n).toBe(1);
});

test("English and a phone-size screen, without CSP violations", async ({ page }) => {
  watchCsp(page);
  await page.goto("/en/business/terms");
  await expect(page.getByRole("heading", { level: 1, name: "Property terms" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Is there a refundable deposit?" })).toBeVisible();
  await expect(page.getByText("days", { exact: true })).toBeVisible();
  await snap(page, "terms-english");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ar/business/terms");
  await expect(editorOf(page, "conditions")).toBeVisible();
  await snap(page, "terms-phone");

  expect(cspErrors).toEqual([]);
});
