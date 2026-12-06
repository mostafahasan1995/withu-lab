import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The admin settings pages "الشروط والاحكام", "سياسة الخصوصية" and "تواصل معنا" against the real
 * backend and the admin app, in Arabic, signed in as an ADMIN:
 * 1. terms and 2. privacy: hero edit (save bar, discard, save, reload), add clauses (required
 *    title), edit, per-clause "عرض الوصف" and "توسيع الكل", the columns menu, search, drag
 *    and drop reorder (and the arrow keys), delete (cancel + confirm);
 * 3. contact us: hero and the contact details (a bad e-mail refused first);
 * 4. English and phone width.
 * Every write is checked in the database and through the public read the website uses
 * (GET /api/v1/settings/site-page/:key).
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const SEED_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@withu.test";
const PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Admin@12345";
const SHOTS = path.resolve(__dirname, "..", "shots");

// One admin per scenario: the API allows 60 calls a minute per account.
const ADMINS = {
  terms: "e2e-terms@withu.test",
  privacy: "e2e-privacy@withu.test",
  contact: "e2e-contact@withu.test",
  extra: "e2e-extra@withu.test",
} as const;

const DESCRIPTION =
  "يُخصص هذا البند لشرح أغراض معالجة البيانات، وكيفية استخدامها لتقديم الخدمات وإدارة الحسابات والحجوزات. يمكن تحرير النص بما يتوافق مع سياسة المنصة المعتمدة.";
const LONG = `${DESCRIPTION}\n${DESCRIPTION}\n${DESCRIPTION}`;

let db: Client;
type Json = Record<string, unknown>;

async function rows(sql: string, params: unknown[] = []) {
  return (await db.query(sql, params)).rows as Json[];
}

async function publicPage(key: string) {
  const res = await fetch(`${API}/api/v1/settings/site-page/${key}`, { headers: { lang: "ar" } });
  expect(res.status).toBe(200);
  return ((await res.json()) as { data: Json }).data;
}

/** Items of a page in the database, in position order. */
async function dbItems(key: string) {
  return rows(
    `SELECT i.id, i.title, i.description, i.position FROM site_page_items i
       JOIN site_pages p ON p.id = i.site_page_id WHERE p.key = $1 ORDER BY i.position`,
    [key],
  );
}

/** A short stop so each step can be seen in the video (it checks nothing). */
const pause = (page: Page, ms = 1200) => page.waitForTimeout(ms);

let shot = 0;
/** A full-page shot; dialogs use the viewport (`full = false`), so the whole screen is dimmed. */
async function snap(page: Page, name: string, full = true) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: full,
  });
  await pause(page);
}

async function login(page: Page, email: string, next: string) {
  await page.goto(`/ar/login?next=${encodeURIComponent(next)}`);
  await page.locator("#identifier").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL((url) => url.pathname === next);
}

/**
 * Runs `action` and waits for a NEW notice with `text` (each notice has its own sequence number,
 * so the same text twice in a row is not mistaken for the earlier one).
 */
async function withNotice(page: Page, text: string, action: () => Promise<void>, kind = "ok") {
  const before = await page.evaluate(
    () => document.querySelector("[data-notice]")?.getAttribute("data-seq") ?? "none",
  );
  await action();
  const toast = page.locator(`[data-notice="${kind}"]`);
  await expect(toast).toHaveText(text);
  await expect(toast).not.toHaveAttribute("data-seq", before);
}
const rowsOf = (page: Page) => page.locator("[data-item-row]");
const rowTitled = (page: Page, title: string) =>
  page.locator(`[data-item-row][data-item-title="${title}"]`);
const uiTitles = (page: Page) =>
  rowsOf(page).evaluateAll((els) => els.map((el) => el.getAttribute("data-item-title")));

async function addItem(page: Page, title: string, description: string) {
  await page.locator("[data-add-item]").click();
  const dialog = page.locator('[data-dialog="item-form"]');
  await expect(dialog.getByRole("dialog")).toBeVisible();
  await expect(dialog.locator("#item-title")).toBeFocused();
  await dialog.locator("#item-title").fill(title);
  await dialog.locator("#item-description").fill(description);
  await withNotice(page, "تمت إضافة البند.", () => dialog.locator("[data-item-submit]").click());
  await expect(dialog).toHaveCount(0);
  await expect(rowTitled(page, title)).toBeVisible();
  await pause(page, 800);
}

async function columnsMenu(page: Page) {
  await page.locator('[data-dropdown="columns"] > button').click();
  return page.locator("#items-columns");
}

type Texts = { heading: string; heroTitle: string; heroDescription: string; titles: string[] };

/** The whole terms / privacy flow on one page. */
async function policyScenario(page: Page, key: "terms" | "privacy", route: string, texts: Texts) {
  const [first, second, third] = texts.titles as [string, string, string];
  await login(page, ADMINS[key], route);
  await expect(page.locator("h1")).toHaveText(texts.heading);
  await expect(page.locator("[data-items-empty]")).toBeVisible();
  await expect(page.locator("[data-save-bar]")).toHaveCount(0);
  await snap(page, `${key}-empty`);

  // ---------- hero: discard, then save ----------
  await page.locator("#hero-title").fill("عنوان مؤقت");
  await expect(page.locator(`[data-save-bar="${key}"]`)).toBeVisible();
  await pause(page, 800);
  await page.getByRole("button", { name: "تراجع" }).click();
  await expect(page.locator("#hero-title")).toHaveValue("");
  await expect(page.locator("[data-save-bar]")).toHaveCount(0);
  await pause(page, 800);

  await page.locator("#hero-title").fill(texts.heroTitle);
  await page.locator("#hero-description").fill(texts.heroDescription);
  await page.locator("#hero-badge").fill("معك في كل خطوة · WithU");
  await page.locator("#hero-color").click();
  await expect(page.locator("[data-color-panel]")).toBeVisible();
  await page.locator("#hero-colorFrom").fill("#3b2967");
  await page.locator("#hero-colorTo").fill("#7558b0");
  await expect(page.locator("#hero-color svg[data-gradient]")).toHaveAttribute(
    "data-gradient",
    "#3b2967 #7558b0",
  );
  await snap(page, `${key}-hero-dirty`);
  await page.keyboard.press("Escape");
  await withNotice(page, "تم حفظ التغييرات.", () =>
    page.locator(`[data-save-bar="${key}"] [data-save]`).click(),
  );
  await expect(page.locator("[data-save-bar]")).toHaveCount(0);
  await pause(page);

  const [row] = await rows(`SELECT * FROM site_pages WHERE key = $1`, [key]);
  expect(row).toMatchObject({
    hero_title: texts.heroTitle,
    hero_description: texts.heroDescription,
    hero_badge: "معك في كل خطوة · WithU",
    hero_color_from: "#3B2967",
    hero_color_to: "#7558B0",
  });
  expect(await publicPage(key)).toMatchObject({
    key,
    hero_title: texts.heroTitle,
    hero_badge: "معك في كل خطوة · WithU",
    hero_color_from: "#3B2967",
    hero_color_to: "#7558B0",
    items: [],
  });

  // ---------- add (the title is required) ----------
  await page.locator("[data-add-item]").click();
  const dialog = page.locator('[data-dialog="item-form"]');
  await expect(dialog.getByRole("heading", { name: "إضافة بند" })).toBeVisible();
  await dialog.locator("[data-item-submit]").click();
  await expect(dialog.locator('[data-field-error="item-title"]')).toHaveText("هذا الحقل مطلوب.");
  await snap(page, `${key}-add-required`, false);
  await dialog.getByRole("button", { name: "إلغاء" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await dbItems(key)).toHaveLength(0);

  await addItem(page, first, LONG);
  await addItem(page, second, DESCRIPTION);
  await addItem(page, third, DESCRIPTION);
  expect((await dbItems(key)).map((r) => [r.title, r.position])).toEqual([
    [first, 1],
    [second, 2],
    [third, 3],
  ]);
  expect(
    ((await publicPage(key)).items as Json[]).map((i) => [i.title, i.description, i.position]),
  ).toEqual([
    [first, LONG, 1],
    [second, DESCRIPTION, 2],
    [third, DESCRIPTION, 3],
  ]);
  await expect(page.locator("[data-item-number]")).toHaveText(["01", "02", "03"]);
  await snap(page, `${key}-list`);

  // ---------- edit ----------
  const edited = `${second} المحدّث`;
  await rowTitled(page, second).locator('[data-action="edit"]').click();
  await expect(dialog.getByRole("heading", { name: "تعديل البند" })).toBeVisible();
  await expect(dialog.locator("#item-title")).toHaveValue(second);
  await expect(dialog.locator("#item-description")).toHaveValue(DESCRIPTION);
  await dialog.locator("#item-title").fill(edited);
  await dialog.locator("#item-description").fill(`${DESCRIPTION} (معدّل)`);
  await snap(page, `${key}-edit-dialog`, false);
  await withNotice(page, "تم تعديل البند.", () => dialog.locator("[data-item-submit]").click());
  await expect(rowTitled(page, edited)).toBeVisible();
  await pause(page);
  const afterEdit = await dbItems(key);
  expect(afterEdit[1]).toMatchObject({
    title: edited,
    description: `${DESCRIPTION} (معدّل)`,
    position: 2,
  });
  expect(((await publicPage(key)).items as Json[])[1]).toMatchObject({ title: edited });

  // ---------- per-clause "عرض الوصف" and "توسيع الكل" ----------
  const firstRow = rowTitled(page, first);
  const firstText = firstRow.locator("[data-item-description]");
  await expect(firstText).toHaveAttribute("data-open", "false");
  const clamped = await firstText.evaluate((el) => el.scrollHeight > el.clientHeight + 1);
  expect(clamped).toBe(true);
  await firstRow.getByRole("button", { name: "عرض الوصف" }).click();
  await expect(firstText).toHaveAttribute("data-open", "true");
  await expect(firstRow.getByRole("button", { name: "إخفاء الوصف" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await snap(page, `${key}-one-open`);
  await firstRow.getByRole("button", { name: "إخفاء الوصف" }).click();
  await expect(firstText).toHaveAttribute("data-open", "false");

  await page.locator("[data-expand-all]").click();
  await expect(page.locator('[data-item-description][data-open="true"]')).toHaveCount(3);
  await expect(page.locator("[data-expand-all]")).toHaveText("طي الكل");
  await snap(page, `${key}-all-open`);
  await page.locator("[data-expand-all]").click();
  await expect(page.locator('[data-item-description][data-open="true"]')).toHaveCount(0);
  await expect(page.locator("[data-expand-all]")).toHaveText("توسيع الكل");

  // ---------- columns ----------
  let menu = await columnsMenu(page);
  await expect(menu.locator('[data-column="number"]')).toHaveAttribute("aria-checked", "true");
  await menu.locator('[data-column="number"]').click();
  await expect(page.locator("[data-item-number]")).toHaveCount(0);
  await menu.locator('[data-column="description"]').click();
  await expect(page.locator("[data-item-description]")).toHaveCount(0);
  await expect(menu.locator('[data-column="description"]')).toHaveAttribute("aria-checked", "false");
  await snap(page, `${key}-columns-hidden`);
  await menu.locator('[data-column="number"]').click();
  await menu.locator('[data-column="description"]').click();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.locator("[data-item-number]")).toHaveCount(3);
  await expect(page.locator("[data-item-description]")).toHaveCount(3);
  await pause(page, 800);

  // ---------- search by clause title ----------
  const search = page.locator("#items-search");
  await search.fill(third.split(" ")[0] ?? third);
  await expect(rowsOf(page)).toHaveCount(1);
  await expect(rowsOf(page).first()).toHaveAttribute("data-item-title", third);
  await expect(page.locator("[data-item-number]")).toHaveText(["03"]);
  await expect(page.locator(`[data-drag-handle]`)).toHaveAttribute("draggable", "false");
  await expect(page.locator("#items-hint")).toHaveText("امسح البحث لتغيير ترتيب البنود.");
  await snap(page, `${key}-search`);
  await search.fill("لا يوجد بند بهذا الاسم");
  await expect(page.locator("[data-items-no-match]")).toBeVisible();
  await pause(page, 800);
  await search.fill("");
  await expect(rowsOf(page)).toHaveCount(3);

  // ---------- drag and drop reorder ----------
  const ids = Object.fromEntries((await dbItems(key)).map((r) => [String(r.title), String(r.id)]));
  await withNotice(page, "تم حفظ الترتيب.", () =>
    page
      .locator(`[data-drag-handle="${ids[third]}"]`)
      .dragTo(rowTitled(page, first), { targetPosition: { x: 200, y: 20 } }),
  );
  expect(await uiTitles(page)).toEqual([third, first, edited]);
  expect((await dbItems(key)).map((r) => [r.title, r.position])).toEqual([
    [third, 1],
    [first, 2],
    [edited, 3],
  ]);
  expect(((await publicPage(key)).items as Json[]).map((i) => i.title)).toEqual([
    third,
    first,
    edited,
  ]);
  await expect(page.locator("[data-item-number]")).toHaveText(["01", "02", "03"]);
  await snap(page, `${key}-reordered`);

  // The arrow keys on a focused handle move a clause too.
  await page.locator(`[data-drag-handle="${ids[third]}"]`).focus();
  await withNotice(page, "تم حفظ الترتيب.", () => page.keyboard.press("ArrowDown"));
  expect(await uiTitles(page)).toEqual([first, third, edited]);
  await pause(page);
  expect((await dbItems(key)).map((r) => r.title)).toEqual([first, third, edited]);

  // ---------- delete (cancel, then confirm) ----------
  await rowTitled(page, third).locator('[data-action="delete"]').click();
  const confirm = page.locator('[data-dialog="item-delete"]');
  const alert = confirm.getByRole("alertdialog");
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("heading")).toHaveText("هل أنت متأكد من حذف البند؟");
  await expect(alert.locator("#item-delete-body")).toHaveText("لا يمكنك استعادة البند بعد حذفه!");
  await expect(alert).toHaveAccessibleDescription("لا يمكنك استعادة البند بعد حذفه!");
  await expect(confirm.locator("[data-confirm-delete]")).toHaveText("تأكيد");
  await expect(confirm.locator("#item-delete-cancel")).toHaveText("إلغاء");
  await snap(page, `${key}-delete-dialog`, false);
  await confirm.getByRole("button", { name: "إلغاء" }).click();
  await expect(confirm).toHaveCount(0);
  expect(await dbItems(key)).toHaveLength(3);
  await rowTitled(page, third).locator('[data-action="delete"]').click();
  await withNotice(page, "تم حذف البند.", () => confirm.locator("[data-confirm-delete]").click());
  await expect(rowsOf(page)).toHaveCount(2);
  await pause(page);
  expect((await dbItems(key)).map((r) => [r.title, r.position])).toEqual([
    [first, 1],
    [edited, 2],
  ]);
  expect(((await publicPage(key)).items as Json[]).map((i) => [i.title, i.position])).toEqual([
    [first, 1],
    [edited, 2],
  ]);

  // ---------- everything is still there after a reload ----------
  await page.reload();
  await expect(page.locator("#hero-title")).toHaveValue(texts.heroTitle);
  await pause(page);
  await expect(page.locator("#hero-description")).toHaveValue(texts.heroDescription);
  expect(await uiTitles(page)).toEqual([first, edited]);
  await addItem(page, third, DESCRIPTION);
  await snap(page, `${key}-final`);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
  // Fresh pages, and one admin per scenario with the seeded admin's password.
  await db.query(`DELETE FROM site_pages`);
  for (const email of Object.values(ADMINS)) {
    await db.query(
      `INSERT INTO admins (id, name, email, password, updated_at)
         SELECT gen_random_uuid(), 'E2E admin', $1, password, now() FROM admins WHERE email = $2
       ON CONFLICT (email) DO NOTHING`,
      [email, SEED_EMAIL],
    );
  }
});

test.afterAll(async () => {
  await db?.end();
});

test("terms: hero, add, edit, expand, columns, search, drag reorder, delete", async ({ page }) => {
  await policyScenario(page, "terms", "/ar/settings/terms", {
    heading: "الشروط والاحكام",
    heroTitle: "تجربة واضحة.. وشروط شفافة",
    heroDescription:
      "اطّلع على الشروط التي تنظّم استخدام منصة WithU، وتعرّف على حقوقك ومسؤولياتك قبل استخدام خدماتنا.",
    titles: ["استخدام المعلومات", "التسجيل والحساب", "الحجز والدفع"],
  });
});

test("privacy: hero, add, edit, expand, columns, search, drag reorder, delete", async ({
  page,
}) => {
  await policyScenario(page, "privacy", "/ar/settings/privacy", {
    heading: "سياسة الخصوصية",
    heroTitle: "خصوصيتك محل اهتمامنا",
    heroDescription:
      "نؤمن أن الوضوح والثقة أساس كل تجربة مميزة. تعرّف على سياساتنا، واعرف حقوقك، وتواصل معنا متى احتجت.",
    titles: ["البيانات التي نجمعها", "استخدام المعلومات", "مشاركة البيانات"],
  });
  // The two pages stay apart.
  expect((await dbItems("terms")).map((r) => r.title)).toEqual([
    "استخدام المعلومات",
    "التسجيل والحساب المحدّث",
    "الحجز والدفع",
  ]);
});

test("contact us: hero and contact details", async ({ page }) => {
  await login(page, ADMINS.contact, "/ar/settings/contact-us");
  await expect(page.locator("h1")).toHaveText("تواصل معنا");
  await expect(page.locator("[data-list]")).toHaveCount(0);
  await snap(page, "contact-empty");

  await page.locator("#hero-title").fill("نحن هنا لنسمعك");
  await page.locator("#hero-description").fill(
    "فريق WithU جاهز لمساعدتك والإجابة عن استفساراتك. أرسل لنا رسالتك وسنكون سعداء بالتواصل معك.",
  );
  await page.locator("#hero-badge").fill("معك في كل خطوة · WithU");
  await page.locator("#info-email").fill("Withu@info");
  await page.locator("#info-phone").fill("+966 5523598444");
  await page.locator("#info-workingHours").fill("الأحد الى الخميس / 10:00 ص- 06:00 م");
  await withNotice(
    page,
    "راجع الحقول المظللة.",
    () => page.locator('[data-save-bar="contact"] [data-save]').click(),
    "error",
  );
  await expect(page.locator('[data-field-error="info-email"]')).toHaveText(
    "أدخل بريدًا إلكترونيًا صحيحًا.",
  );
  expect(await rows(`SELECT id FROM site_pages WHERE key = 'contact'`)).toHaveLength(0);
  await snap(page, "contact-bad-email");

  await page.locator("#info-email").fill("Withu@info.sa");
  await withNotice(page, "تم حفظ التغييرات.", () =>
    page.locator('[data-save-bar="contact"] [data-save]').click(),
  );
  await expect(page.locator("[data-save-bar]")).toHaveCount(0);
  const [row] = await rows(`SELECT * FROM site_pages WHERE key = 'contact'`);
  expect(row).toMatchObject({
    hero_title: "نحن هنا لنسمعك",
    hero_badge: "معك في كل خطوة · WithU",
    email: "Withu@info.sa",
    phone: "+966 5523598444",
    working_hours: "الأحد الى الخميس / 10:00 ص- 06:00 م",
    hero_color_from: "#281D3C",
    hero_color_to: "#644896",
  });
  expect(await publicPage("contact")).toMatchObject({
    key: "contact",
    hero_title: "نحن هنا لنسمعك",
    email: "Withu@info.sa",
    phone: "+966 5523598444",
    working_hours: "الأحد الى الخميس / 10:00 ص- 06:00 م",
    items: [],
  });
  await snap(page, "contact-saved");

  // A second edit clears the badge (empty = null) and keeps the rest.
  await page.locator("#hero-badge").fill("");
  await page.locator("#info-phone").fill("+966 55 111 2222");
  await withNotice(page, "تم حفظ التغييرات.", () =>
    page.locator('[data-save-bar="contact"] [data-save]').click(),
  );
  const [after] = await rows(`SELECT * FROM site_pages WHERE key = 'contact'`);
  expect(after).toMatchObject({ hero_badge: null, phone: "+966 55 111 2222", email: "Withu@info.sa" });
  await pause(page);
  await page.reload();
  await expect(page.locator("#info-phone")).toHaveValue("+966 55 111 2222");
  await expect(page.locator("#hero-badge")).toHaveValue("");
  await pause(page, 1500);
});

test("English and phone width", async ({ page }) => {
  await login(page, ADMINS.extra, "/en/settings/terms");
  await expect(page.locator("h1")).toHaveText("Terms and conditions");
  await expect(page.locator("#hero-color")).toContainText("Gradient");
  await expect(page.getByRole("button", { name: "Expand all" })).toBeVisible();
  await snap(page, "terms-en");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ar/settings/privacy");
  await expect(page.locator("h1")).toHaveText("سياسة الخصوصية");
  await expect(rowsOf(page)).toHaveCount(3);
  await snap(page, "privacy-phone");
  await page.goto("/ar/settings/contact-us");
  await expect(page.locator("#info-email")).toHaveValue("Withu@info.sa");
  await snap(page, "contact-phone");
});
