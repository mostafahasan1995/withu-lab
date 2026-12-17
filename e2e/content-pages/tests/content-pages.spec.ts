import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * Design job 3 (A-04 content pages) on the web app, the admin app and the real backend:
 * 1. terms: an admin saves the hero and the clauses in the admin settings; the public /terms page
 *    shows them in order with the side list, «آخر تحديث», and a click on a side item scrolls to
 *    its clause (the item becomes the active one);
 * 2. privacy: a clause with a bullet list (lines starting with "-");
 * 3. contact: the side box shows the saved e-mail, phone and working hours; a message is sent
 *    (row checked in the database), the admin's «رسائل تواصل معنا» lists it unread, opening it
 *    marks it read, then it is deleted;
 * 4. the contact form's errors (bad e-mail, empty message) in Arabic; nothing is stored;
 * 5. a general page by id shows (body cleaned, meta used); an inactive one is 404;
 * 6. English at a phone width: terms (the side list above the content) and contact.
 * Writes are checked in the database (pg) and through the public API the website reads.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const ADMIN = process.env.ADMIN_URL ?? "http://localhost:3001";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const SEED_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@withu.test";
const PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Admin@12345";
const SHOTS = path.resolve(__dirname, "..", "shots");

// One admin per scenario: the API allows 60 calls a minute per account.
const ADMINS = {
  terms: "e2e-content-terms@withu.test",
  privacy: "e2e-content-privacy@withu.test",
  contact: "e2e-content-contact@withu.test",
  messages: "e2e-content-messages@withu.test",
} as const;

const TERMS: [string, string][] = [
  [
    "التعريف بالمنصة",
    "منصة رقمية تتيح للمستخدمين تصفح الإقامات وتجارب السفر والتفاعل مع الخدمات المتاحة عبرها، وفق الخصائص والخدمات التي توفرها المنصة في كل وقت.",
  ],
  [
    "إنشاء الحساب",
    "يلتزم المستخدم بتقديم معلومات صحيحة ومحدثة عند إنشاء الحساب، والمحافظة على سرية بيانات الدخول، وإبلاغ المنصة عند الاشتباه باستخدام الحساب دون إذن.",
  ],
  [
    "استخدام المنصة",
    "يتعهد المستخدم باستخدام المنصة للأغراض المشروعة، وعدم إساءة استخدامها أو محاولة تعطيلها أو الوصول إلى بيانات أو حسابات الآخرين.",
  ],
  [
    "الحجوزات والطلبات",
    "تخضع تفاصيل كل حجز أو طلب للمعلومات المعروضة قبل إتمامه، بما في ذلك وصف الخدمة والسعر والتواريخ والتوافر وأي شروط خاصة.",
  ],
  [
    "مسؤوليات مقدمي الخدمات",
    "يلتزم مقدم الخدمة بتقديم معلومات دقيقة عن الخدمات أو الوحدات التي يعرضها، وتحديث التوافر والتفاصيل، والالتزام بما تم عرضه أو تأكيده للمستخدم.",
  ],
  [
    "الأسعار والمدفوعات والإلغاء",
    "تُعرض الأسعار وآلية الدفع وأحكام التعديل أو الإلغاء والاسترداد للمستخدم قبل إتمام العملية، وتكون التفاصيل المعتمدة لكل خدمة أو حجز هي المرجع عند تنفيذ الطلب.",
  ],
  [
    "المحتوى والملكية الفكرية",
    "تعود حقوق العلامة التجارية وتصميم المنصة ومحتواها إلى أصحاب الحقوق المعنيين، ولا يجوز نسخ أو إعادة استخدام أي جزء منها دون تصريح.",
  ],
  [
    "التعديلات والقانون المطبق",
    "قد يتم تحديث هذه الشروط عند الحاجة، ويُعلن عن النسخة المحدثة عبر المنصة. ويجب تحديد القانون والجهة القضائية المختصة في النسخة القانونية النهائية.",
  ],
  [
    "التواصل",
    "لأي استفسار متعلق بهذه الشروط، يمكن التواصل معنا من خلال صفحة «تواصل معنا».",
  ],
];

const PRIVACY: [string, string][] = [
  [
    "مقدمة",
    "توضح سياسة الخصوصية هذه المبادئ العامة المتعلقة بجمع المعلومات واستخدامها وحمايتها عند زيارة منصة WithU أو الاستفادة من خدماتها.",
  ],
  [
    "المعلومات التي قد نجمعها",
    [
      "قد تتضمن المعلومات التي يقدمها المستخدم أو تنتج عن استخدام المنصة ما يلي:",
      "- معلومات الحساب وبيانات التواصل التي تدخلها عند التسجيل.",
      "- المعلومات المرتبطة بطلبات الحجز أو تقديم الوحدات والخدمات.",
      "- المراسلات والاستفسارات المرسلة إلى فريق الدعم.",
      "- بيانات تقنية أساسية تساعد على تشغيل المنصة وتحسين أدائها.",
    ].join("\n"),
  ],
  [
    "كيف نستخدم المعلومات",
    "تُستخدم المعلومات بالقدر اللازم لتشغيل المنصة، وإدارة الحسابات والطلبات، وتقديم الدعم، وتحسين تجربة الاستخدام.",
  ],
];

const CONTACT = {
  email: "Withu@info.sa",
  phone: "+966 5523598444",
  hours: "الأحد الى الخميس / 10:00 ص- 06:00 م",
};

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

/** Clauses of a page in the database, in position order. */
async function dbItems(key: string) {
  return rows(
    `SELECT i.title, i.description, i.position FROM site_page_items i
       JOIN site_pages p ON p.id = i.site_page_id WHERE p.key = $1 ORDER BY i.position`,
    [key],
  );
}

/** Today in Riyadh as the page shows it: dd/mm/yyyy. */
function todayInRiyadh() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Riyadh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")}`;
}

/** A short stop so each step can be seen in the video (it checks nothing). */
const pause = (page: Page, ms = 900) => page.waitForTimeout(ms);

let shot = 0;
/** A full-page shot; dialogs use the viewport (`full = false`), so the whole screen is dimmed. */
async function snap(page: Page, name: string, full = true) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: full,
  });
  await pause(page, 500);
}

async function adminLogin(page: Page, email: string, next: string) {
  // Another admin may be signed in already (the login page would send it straight to `next`).
  await page.context().clearCookies();
  await page.goto(`${ADMIN}/ar/login?next=${encodeURIComponent(next)}`);
  await page.locator("#identifier").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL((url) => url.pathname === next);
}

/** Runs `action` and waits for a NEW notice of the admin site pages editor with `text`. */
async function withNotice(page: Page, text: string, action: () => Promise<void>) {
  const before = await page.evaluate(
    () => document.querySelector("[data-notice]")?.getAttribute("data-seq") ?? "none",
  );
  await action();
  const toast = page.locator('[data-notice="ok"]');
  await expect(toast).toHaveText(text);
  await expect(toast).not.toHaveAttribute("data-seq", before);
}

/** «إضافة بند» in the admin editor. */
async function addClause(page: Page, title: string, description: string) {
  await page.locator("[data-add-item]").click();
  const dialog = page.locator('[data-dialog="item-form"]');
  await expect(dialog.getByRole("dialog")).toBeVisible();
  await dialog.locator("#item-title").fill(title);
  await dialog.locator("#item-description").fill(description);
  await withNotice(page, "تمت إضافة البند.", () => dialog.locator("[data-item-submit]").click());
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(`[data-item-row][data-item-title="${title}"]`)).toBeVisible();
}

/** The hero fields of the admin editor, saved with the save bar. */
async function saveHero(page: Page, key: string, hero: { title: string; description: string }) {
  await page.locator("#hero-title").fill(hero.title);
  await page.locator("#hero-description").fill(hero.description);
  await page.locator("#hero-badge").fill("معك في كل خطوة · WithU");
  await withNotice(page, "تم حفظ التغييرات.", () =>
    page.locator(`[data-save-bar="${key}"] [data-save]`).click(),
  );
}

/** The text of the clause headings and of the side list, in page order. */
async function clauseTexts(page: Page) {
  return {
    headings: await page.locator("[data-clause] h3").allInnerTexts(),
    side: await page.locator("[data-clause-link] span:last-child").allInnerTexts(),
  };
}

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
  await db.connect();
  // Fresh pages and messages, and one admin per scenario with the seeded admin's password.
  await db.query(`DELETE FROM site_pages`);
  await db.query(`DELETE FROM contact_messages`);
  await db.query(`DELETE FROM pages WHERE name LIKE 'E2E %'`);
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

test("1. terms: the admin's clauses on the public page, in order, with the side list", async ({
  page,
}) => {
  await adminLogin(page, ADMINS.terms, "/ar/settings/terms");
  await saveHero(page, "terms", {
    title: "تجربة واضحة.. وشروط شفافة",
    description:
      "اطّلع على الشروط التي تنظّم استخدام منصة WithU، وتعرّف على حقوقك ومسؤولياتك قبل استخدام خدماتنا.",
  });
  for (const [title, description] of TERMS) {
    await addClause(page, title, description);
  }
  const stored = await dbItems("terms");
  expect(stored.map((row) => [row.title, row.position])).toEqual(
    TERMS.map(([title], index) => [title, index + 1]),
  );
  const api = await publicPage("terms");
  expect(typeof api.last_updated_at).toBe("string");

  await page.goto("/ar/terms");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page).toHaveTitle(/الشروط والأحكام/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /الشروط التي تنظّم استخدام منصة WithU/,
  );
  const hero = page.locator("[data-content-hero]");
  await expect(hero.locator("h1")).toHaveText("تجربة واضحة.. وشروط شفافة");
  await expect(hero.locator("h1 .text-highlight")).toHaveText("وشروط شفافة");
  await expect(hero).toContainText("معك في كل خطوة · WithU");
  await expect(hero).toHaveAttribute("data-gradient", "#281D3C #644896");
  await expect(page.locator("article h2")).toHaveText("الشروط والأحكام");
  await expect(page.locator("[data-updated]")).toHaveAttribute("data-updated", todayInRiyadh());

  // The clauses and the side list follow the stored order.
  const texts = await clauseTexts(page);
  expect(texts.headings).toEqual(TERMS.map(([title], i) => `${i + 1}. ${title}`));
  expect(texts.side).toEqual(TERMS.map(([title]) => title));
  await expect(page.locator('[data-clause-link="1"]')).toHaveAttribute("aria-current", "location");
  // The side list sits at the start (right in Arabic) of the card.
  const navBox = await page.locator("[data-clause-nav]").boundingBox();
  const cardBox = await page.locator("article").boundingBox();
  expect(navBox && cardBox && navBox.x > cardBox.x).toBe(true);
  await snap(page, "ar-terms");

  // A click on a side item scrolls to its clause and makes it the active item.
  await page.locator('[data-clause-link="7"]').click();
  await expect(page).toHaveURL(/#clause-7$/);
  await expect(page.locator("#clause-7")).toBeInViewport();
  // The page scrolled down to it (as far as the page goes; clause 7 is near the end).
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
  await expect(page.locator('[data-clause-link="7"]')).toHaveAttribute("aria-current", "location");
  await expect(page.locator('[data-clause-link="1"]')).not.toHaveAttribute("aria-current");
  // The side list stays in view (sticky) while the page scrolls.
  await expect(page.locator("[data-clause-nav]")).toBeInViewport();
  await snap(page, "ar-terms-jump-to-clause-7", false);

  // Scrolling by hand moves the highlight to the clause in view.
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, -30_000);
  await expect(page.locator('[data-clause-link="1"]')).toHaveAttribute("aria-current", "location");

  // The footer links open the content pages.
  const footer = page.locator("footer");
  await expect(footer.locator('a[href="/ar/terms"]')).toHaveText("الشروط والأحكام");
  await expect(footer.locator('a[href="/ar/privacy"]')).toHaveText("سياسة الخصوصية");
  await expect(footer.locator('a[href="/ar/contact"]')).toHaveText("مركز المساعدة");
  await footer.locator('a[href="/ar/privacy"]').click();
  await expect(page).toHaveURL(/\/ar\/privacy$/);
});

test("2. privacy: a clause with a bullet list", async ({ page }) => {
  await adminLogin(page, ADMINS.privacy, "/ar/settings/privacy");
  for (const [title, description] of PRIVACY) {
    await addClause(page, title, description);
  }
  expect((await dbItems("privacy")).map((row) => row.title)).toEqual(PRIVACY.map(([t]) => t));

  await page.goto("/ar/privacy");
  await expect(page).toHaveTitle(/سياسة الخصوصية/);
  // No hero saved: the design's default title, its first word highlighted.
  const hero = page.locator("[data-content-hero]");
  await expect(hero.locator("h1")).toHaveText("خصوصيتك محل اهتمامنا");
  await expect(hero.locator("h1 .text-highlight")).toHaveText("خصوصيتك");
  await expect(page.locator("article h2")).toHaveText("سياسة الخصوصية");

  const clause = page.locator("#clause-2");
  await expect(clause.locator("h3")).toHaveText("2. المعلومات التي قد نجمعها");
  await expect(clause.locator("p").first()).toHaveText(
    "قد تتضمن المعلومات التي يقدمها المستخدم أو تنتج عن استخدام المنصة ما يلي:",
  );
  await expect(clause.locator("ul > li")).toHaveText([
    "معلومات الحساب وبيانات التواصل التي تدخلها عند التسجيل.",
    "المعلومات المرتبطة بطلبات الحجز أو تقديم الوحدات والخدمات.",
    "المراسلات والاستفسارات المرسلة إلى فريق الدعم.",
    "بيانات تقنية أساسية تساعد على تشغيل المنصة وتحسين أدائها.",
  ]);
  await expect(page.locator("[data-clause-link]")).toHaveCount(3);
  await snap(page, "ar-privacy-bullets");
});

test("3. contact: saved details, a message sent, then read and deleted in the admin", async ({
  page,
}) => {
  await adminLogin(page, ADMINS.contact, "/ar/settings/contact-us");
  await page.locator("#info-email").fill(CONTACT.email);
  await page.locator("#info-phone").fill(CONTACT.phone);
  await page.locator("#info-workingHours").fill(CONTACT.hours);
  await withNotice(page, "تم حفظ التغييرات.", () =>
    page.locator('[data-save-bar="contact"] [data-save]').click(),
  );
  expect(await publicPage("contact")).toMatchObject({
    email: CONTACT.email,
    phone: CONTACT.phone,
    working_hours: CONTACT.hours,
  });

  await page.goto("/ar/contact");
  await expect(page).toHaveTitle(/تواصل معنا/);
  const hero = page.locator("[data-content-hero]");
  await expect(hero.locator("h1")).toHaveText("نحن هنا لنسمعك");
  await expect(hero.locator("h1 .text-highlight")).toHaveText("لنسمعك");
  const side = page.locator("[data-contact-side]");
  await expect(side.locator('[data-contact-info="email"]')).toContainText(CONTACT.email);
  await expect(side.locator('[data-contact-info="phone"]')).toContainText(CONTACT.phone);
  await expect(side.locator('[data-contact-info="hours"]')).toContainText(CONTACT.hours);
  await expect(side.locator(`a[href="mailto:${CONTACT.email}"]`)).toBeVisible();
  // The designer's e-mail placeholder in the phone field is fixed.
  await expect(page.locator("#contact-phone")).toHaveAttribute("placeholder", "05XXXXXXXX");
  // The side box sits at the end (left in Arabic) of the form.
  const formBox = await page.locator("[data-contact-form]").boundingBox();
  const sideBox = await side.boundingBox();
  expect(formBox && sideBox && sideBox.x < formBox.x).toBe(true);
  await snap(page, "ar-contact");

  const text = "مرحبًا، أحتاج مساعدة في حجز شاليه لعائلتي نهاية الأسبوع.\nشكرًا لكم.";
  await page.locator("#contact-name").fill("سارة أحمد");
  await page.locator("#contact-email").fill("sara.e2e@example.com");
  await page.locator("#contact-phone").fill("055 123 4567");
  await page.locator("#contact-message").fill(text);
  await pause(page);
  await page.locator("[data-contact-submit]").click();
  await expect(page.locator("[data-contact-sent]")).toHaveText(
    "تم إرسال رسالتك بنجاح. سنتواصل معك في أقرب وقت.",
  );
  // A sent message clears the form.
  for (const id of ["name", "email", "phone", "message"]) {
    await expect(page.locator(`#contact-${id}`)).toHaveValue("");
  }
  const [row] = await rows(
    `SELECT id, name, email, phone, message, read_at FROM contact_messages WHERE email = $1`,
    ["sara.e2e@example.com"],
  );
  expect(row).toMatchObject({
    name: "سارة أحمد",
    phone: "966551234567",
    message: text,
    read_at: null,
  });
  const id = String(row?.id);
  await snap(page, "ar-contact-sent");

  // The admin's list: unread first, then opened (marked read), then deleted.
  await adminLogin(page, ADMINS.messages, "/ar/settings/contact-messages");
  await expect(page.locator("h1")).toHaveText("رسائل تواصل معنا");
  const tableRow = page.locator(`tr[data-message="${id}"]`);
  await expect(tableRow).toHaveAttribute("data-read", "unread");
  await expect(tableRow).toContainText("سارة أحمد");
  await expect(tableRow).toContainText("sara.e2e@example.com");
  await expect(tableRow).toContainText("+966 551234567");
  await expect(tableRow).toContainText(todayInRiyadh());
  await expect(tableRow.locator("[data-read]")).toHaveText("غير مقروءة");
  await page.locator('[data-status-tab="unread"]').click();
  await expect(page.locator(`tr[data-message="${id}"]`)).toBeVisible();
  await snap(page, "ar-admin-messages-unread");

  await page.getByRole("link", { name: "قراءة رسالة سارة أحمد" }).last().click();
  const dialog = page.locator('[data-dialog="message"]');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#message-title")).toHaveText("رسالة من سارة أحمد");
  await expect(dialog.locator("#message-text")).toHaveText(text);
  await expect(dialog).toContainText("+966 551234567");
  await expect
    .poll(async () => (await rows(`SELECT read_at FROM contact_messages WHERE id = $1`, [id]))[0]?.read_at)
    .not.toBeNull();
  await snap(page, "ar-admin-message-dialog", false);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  // The unread tab no longer lists it; all shows it read.
  await expect(page.locator(`tr[data-message="${id}"]`)).toHaveCount(0);
  await page.locator('[data-status-tab="all"]').click();
  await expect(page.locator(`tr[data-message="${id}"]`)).toHaveAttribute("data-read", "read");
  await expect(page.locator(`tr[data-message="${id}"] [data-read]`)).toHaveText("مقروءة");

  await page.locator(`tr[data-message="${id}"] [data-action="delete"]`).click();
  const confirm = page.locator('[data-dialog="message-delete"]');
  await expect(confirm).toContainText("هل أنت متأكد من حذف الرسالة؟");
  await snap(page, "ar-admin-message-delete", false);
  await confirm.locator('[data-action="confirm"]').click();
  await expect(page.locator("[data-notice]")).toHaveText("تم حذف الرسالة");
  await expect(page.locator(`tr[data-message="${id}"]`)).toHaveCount(0);
  expect(await rows(`SELECT id FROM contact_messages WHERE id = $1`, [id])).toHaveLength(0);
  await snap(page, "ar-admin-messages-deleted");
});

test("4. contact form errors in Arabic: a bad e-mail and an empty message", async ({ page }) => {
  const before = Number((await rows(`SELECT count(*)::int AS n FROM contact_messages`))[0]?.n);
  await page.goto("/ar/contact");
  await page.locator("#contact-name").fill("عميل");
  await page.locator("#contact-email").fill("not-an-email");
  await page.locator("#contact-phone").fill("12345");
  await page.locator("[data-contact-submit]").click();
  await expect(page.locator('[data-field-error="email"]')).toHaveText(
    "أدخل بريدًا إلكترونيًا صحيحًا، مثل name@example.com.",
  );
  await expect(page.locator('[data-field-error="phone"]')).toHaveText(
    "أدخل رقم جوال صحيحًا، مثل 05XXXXXXXX.",
  );
  await expect(page.locator('[data-field-error="message"]')).toHaveText("اكتب رسالتك.");
  await expect(page.locator("#contact-email")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#contact-email")).toBeFocused();
  // What the user wrote stays.
  await expect(page.locator("#contact-name")).toHaveValue("عميل");
  await expect(page.locator("#contact-email")).toHaveValue("not-an-email");
  await snap(page, "ar-contact-errors");
  expect(Number((await rows(`SELECT count(*)::int AS n FROM contact_messages`))[0]?.n)).toBe(
    before,
  );

  // The backend refuses the same in Arabic (the form's server action shows these texts).
  const res = await fetch(`${API}/api/v1/contact-us/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", lang: "ar" },
    body: JSON.stringify({ name: "عميل", email: "not-an-email", message: "" }),
  });
  expect(res.status).toBe(422);
  const body = (await res.json()) as { errors: Record<string, string[]> };
  expect(body.errors.email).toEqual([
    "يجب أن يكون البريد الالكتروني عنوان بريد إلكتروني صحيح البُنية",
  ]);
  expect(body.errors.message).toEqual(["الرسالة مطلوب."]);
});

test("5. a general page by id; an inactive or unknown one is 404", async ({ page }) => {
  const [active] = await rows(
    `INSERT INTO pages (id, name, title, sub_title, status, body, meta_keywords, meta_description, updated_at)
     VALUES (gen_random_uuid(), 'E2E من نحن', 'من نحن.. قصة WithU', 'تعرّف على الفريق والرؤية', 'active',
       $1, 'withu, إقامات, من نحن', 'تعرّف على منصة WithU وفريقها.', now())
     RETURNING id`,
    [
      '<h2>رسالتنا</h2><p>نساعدك على إيجاد <strong>المكان الذي يشبهك</strong>.</p>' +
        '<ul><li>إقامات موثوقة</li><li>دعم على مدار الساعة</li></ul>' +
        '<script>window.__pwned = true</script><p onclick="window.__pwned = true">نص آمن</p>',
    ],
  );
  const [inactive] = await rows(
    `INSERT INTO pages (id, name, title, sub_title, status, body, meta_keywords, meta_description, updated_at)
     VALUES (gen_random_uuid(), 'E2E مسودة', 'مسودة', 'لم تُنشر', 'inactive', '<p>مسودة</p>', 'x', 'x', now())
     RETURNING id`,
  );

  await page.goto(`/ar/pages/${String(active?.id)}`);
  await expect(page).toHaveTitle(/من نحن.. قصة WithU/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "تعرّف على منصة WithU وفريقها.",
  );
  await expect(page.locator('meta[name="keywords"]')).toHaveAttribute(
    "content",
    "withu, إقامات, من نحن",
  );
  const hero = page.locator("[data-content-hero]");
  await expect(hero.locator("h1")).toHaveText("من نحن.. قصة WithU");
  await expect(hero.locator("h1 .text-highlight")).toHaveText("قصة WithU");
  await expect(hero).toContainText("تعرّف على الفريق والرؤية");
  await expect(page.locator("article h2").first()).toHaveText("E2E من نحن");
  const body = page.locator("[data-page-body]");
  await expect(body.locator("h2")).toHaveText("رسالتنا");
  await expect(body.locator("strong")).toHaveText("المكان الذي يشبهك");
  await expect(body.locator("li")).toHaveText(["إقامات موثوقة", "دعم على مدار الساعة"]);
  await expect(body).toContainText("نص آمن");
  // Cleaned: no script, no event attribute; nothing ran.
  expect(await body.locator("script").count()).toBe(0);
  expect(await body.locator("[onclick]").count()).toBe(0);
  await body.getByText("نص آمن").click();
  expect(await page.evaluate(() => (window as { __pwned?: boolean }).__pwned)).toBeUndefined();
  await expect(page.locator("[data-clause-nav]")).toHaveCount(0);
  await snap(page, "ar-general-page");

  for (const id of [String(inactive?.id), "9d2e313c-0000-4000-8000-000000000000", "not-an-id"]) {
    const response = await page.goto(`/ar/pages/${id}`);
    expect(response?.status(), id).toBe(404);
  }
});

/** A phone-width page in English with its own video. */
async function phonePage(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "en-US",
    timezoneId: "Asia/Riyadh",
    baseURL: process.env.WEB_URL ?? "http://localhost:3000",
    recordVideo: { dir: path.resolve(__dirname, "..", "videos"), size: { width: 390, height: 844 } },
  });
  return { context, page: await context.newPage() };
}

test("6. English at a phone width: terms and contact", async ({ browser }) => {
  const { context, page } = await phonePage(browser);
  try {
    await page.goto("/en/terms");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page).toHaveTitle(/Terms and conditions/);
    await expect(page.locator("article h2")).toHaveText("Terms and conditions");
    await expect(page.locator("[data-updated]")).toContainText("Last updated:");
    // On a phone the side list sits above the content.
    const navBox = await page.locator("[data-clause-nav]").boundingBox();
    const cardBox = await page.locator("article").boundingBox();
    expect(navBox && cardBox && navBox.y + navBox.height <= cardBox.y).toBe(true);
    expect((await page.locator("[data-clause-link]").count()) > 0).toBe(true);
    await snap(page, "en-phone-terms");
    await page.locator('[data-clause-link="5"]').tap();
    await expect(page).toHaveURL(/#clause-5$/);
    await expect(page.locator("#clause-5")).toBeInViewport();
    await snap(page, "en-phone-terms-clause-5", false);

    await page.goto("/en/contact");
    await expect(page).toHaveTitle(/Contact us/);
    await expect(page.locator("[data-content-hero] h1")).toHaveText("We are here to listen");
    await expect(page.locator("[data-content-hero] h1 .text-highlight")).toHaveText("to listen");
    await page.locator("[data-contact-submit]").tap();
    await expect(page.locator('[data-field-error="name"]')).toHaveText("Enter your full name.");
    await expect(page.locator('[data-field-error="message"]')).toHaveText("Write your message.");
    await snap(page, "en-phone-contact-errors");

    await page.locator("#contact-name").fill("John Smith");
    await page.locator("#contact-email").fill("john.e2e@example.com");
    await page.locator("#contact-message").fill("Hello, is early check-in possible?");
    await page.locator("[data-contact-submit]").tap();
    await expect(page.locator("[data-contact-sent]")).toHaveText(
      "Your message was sent. We will get back to you soon.",
    );
    const [row] = await rows(`SELECT name, phone FROM contact_messages WHERE email = $1`, [
      "john.e2e@example.com",
    ]);
    expect(row).toMatchObject({ name: "John Smith", phone: null });
    // The side box comes after the form on a phone.
    const formBox = await page.locator("[data-contact-form]").boundingBox();
    const sideBox = await page.locator("[data-contact-side]").boundingBox();
    expect(formBox && sideBox && sideBox.y >= formBox.y + formBox.height).toBe(true);
    await snap(page, "en-phone-contact-sent");
  } finally {
    await context.close();
  }
});

test("7. English on the desktop: terms and contact", async ({ page }) => {
  await page.goto("/en/terms");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("[data-clause-link]").first()).toHaveAttribute(
    "aria-current",
    "location",
  );
  // The side list sits at the start (left in English).
  const navBox = await page.locator("[data-clause-nav]").boundingBox();
  const cardBox = await page.locator("article").boundingBox();
  expect(navBox && cardBox && navBox.x < cardBox.x).toBe(true);
  await snap(page, "en-terms");
  await page.goto("/en/privacy");
  await expect(page.locator("[data-content-hero] h1 .text-highlight")).toHaveText("Your privacy");
  await snap(page, "en-privacy");
  await page.goto("/en/contact");
  await expect(page.locator("[data-contact-side]")).toContainText("Working hours");
  await snap(page, "en-contact");
});
