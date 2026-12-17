import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * Design job 3 (A06 banners) on the admin app, the web app and the real backend, in Arabic at
 * 1440 px unless said otherwise:
 * 1. admin «البنرات»: with no banner the home page keeps its hero; the add dialog's checks
 *    (required fields, a GIF and a >10 MB image refused in the browser, nothing uploaded), then
 *    three banners added with dropped photos (two in «البنر 1», one in «البنر 2»), the title with
 *    its line break and its *orange* words; rows, count and footer numbers;
 * 2. search by title (the title as the site shows it), drag and drop and the keyboard order:
 *    saved in banners.sort, kept after a reload, followed by Banner/active and the home slider;
 * 3. edit: slider, title, description, button text and link, the image replaced (pencil) and
 *    removed (bin: a banner needs an image, so a new one is dropped); the home page then hides
 *    the empty «البنر 2» slider;
 * 4. the home page: «البنر 1» big at the start side, «البنر 2» small, the orange words, «01 / 03»
 *    and its bars, the buttons (this site: same tab; another site: new tab with rel=noopener),
 *    auto-rotation, paused on hover, on focus and for reduced motion, a bar picks its slide;
 * 5. English on the desktop, and phone widths (Arabic and English): sliders stacked, big first,
 *    turned by a finger swipe;
 * 6. delete with its confirm (cancel, then confirm): gone from the list, the database, the
 *    stored files, Banner/active and the home page.
 * Every write is checked in the database (pg) and through the API; no CSP violation.
 */

const WEB = process.env.WEB_URL ?? "http://localhost:3000";
const API = process.env.API_URL ?? "http://localhost:4000";
const ADMIN = process.env.ADMIN_URL ?? "http://localhost:3001";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const SEED_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@withu.test";
const PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Admin@12345";
const SHOTS = path.resolve(__dirname, "..", "shots");
const VIDEOS = path.resolve(__dirname, "..", "videos");
/** The web app's ROTATE_MS (6 s) plus room. */
const ROTATION_WAIT = 10_000;
const ORANGE = "rgb(248, 161, 91)";

// One admin per scenario: the API allows 60 calls a minute per account.
const ADMINS = {
  api: "e2e-banners-api@withu.test",
  add: "e2e-banners-add@withu.test",
  order: "e2e-banners-order@withu.test",
  edit: "e2e-banners-edit@withu.test",
  remove: "e2e-banners-delete@withu.test",
} as const;

type Json = Record<string, unknown>;
type Upload = { name: string; mimeType: string; buffer: Buffer };

const A = {
  slider: "1",
  title: "مكانك المفضل\nقد يكون *أقرب مما تتخيل.*",
  description:
    "اكتشف إقامات استثنائية، واختر المساحة التي تشبهك. من الشاليهات الهادئة إلى الفلل الفاخرة، رحلتك تبدأ باختيار واحد.",
  button: "عرض الاقامات",
  link: `${WEB}/ar/stays`,
};
const B = {
  slider: "2",
  title: "عندك عقار؟\nاجعل الفرص تصلك.",
  description:
    "انضم إلى WithU كمزود خدمة وأدر عقاراتك ووحداتك وحجوزاتك ضمن تجربة واحدة. مع أدوات الأعمال والمحاسبة المتاحة للمؤجرين.",
  button: "انضم كمزود خدمة",
  link: "https://withu.test/join",
};
const C = {
  slider: "1",
  title: "لحظات تستحق\n*أن تعيشها*",
  description: "استكشف تجارب السفر واختر وجهتك القادمة بسهولة، مع خيارات تناسب كل الأذواق.",
  button: "استكشف التجارب",
  link: "https://withu.test/experiences",
};

const ids = { a: "", b: "", c: "" };
const photos: Record<string, Upload> = {};

let db: Client;
let apiToken = "";

/* ---------- database, API ---------- */

async function rows(sql: string, params: unknown[] = []) {
  return (await db.query(sql, params)).rows as Json[];
}
async function one(sql: string, params: unknown[] = []) {
  const found = await rows(sql, params);
  expect(found, sql).toHaveLength(1);
  return found[0] as Json;
}

/** The API with the test's admin token (its own rate-limit budget, not the web server's IP). */
async function api(method: string, route: string, body?: unknown) {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      lang: "ar",
      ...(apiToken ? { authorization: `Bearer ${apiToken}` } : {}),
      ...(body === undefined || body instanceof FormData
        ? {}
        : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as { data?: unknown } | null;
  return { status: res.status, body: json };
}

/** Banner/active (what the site and the app read): ids in order, per slider. */
async function active() {
  const res = await api("GET", "Banner/active");
  expect(res.status).toBe(200);
  return res.body?.data as Json[];
}
const idsOf = (list: Json[]) => list.map((row) => String(row.id));
const sliderIds = async (slot: number) =>
  idsOf((await active()).filter((row) => Number(row.num_slider) === slot));

/** Ids in display order straight from the database. */
async function dbOrder(): Promise<string[]> {
  return (await rows(`SELECT id FROM banners ORDER BY sort, created_at, id`)).map((r) =>
    String(r.id),
  );
}

/** HTTP status of a stored file on the backend's /uploads. */
const stored = async (file: unknown) => (await fetch(`${API}/uploads/${String(file)}`)).status;

async function seedBanner(fields: Record<string, string>, photo: Upload) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  form.set("image", new Blob([new Uint8Array(photo.buffer)], { type: photo.mimeType }), photo.name);
  const res = await api("POST", "admin/Banner/add", form);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return String((res.body?.data as Json).id);
}

/* ---------- pages ---------- */

const pause = (page: Page, ms = 700) => page.waitForTimeout(ms);

let shot = 0;
/** A full-page shot; dialogs use the viewport (`full = false`), so the whole screen is dimmed. */
async function snap(page: Page, name: string, full = true) {
  await pause(page, 500);
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: full,
  });
}

/**
 * CSP violations of the admin pages (the page's URL first). The web home page is checked by its
 * sliders having no style attribute instead: its other parts (the hero's and the cards' next/image
 * photos) already break the style-src rule before this job.
 */
function watchCsp(page: Page) {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (/Content Security Policy|Refused to (apply|load|execute)/i.test(msg.text())) {
      violations.push(`${page.url()} :: ${msg.text()}`);
    }
  });
  return violations;
}

/** The sliders carry no style attribute (the CSP has no 'unsafe-inline'). */
async function noInlineStyle(page: Page) {
  await expect(page.locator("[data-home-banners]")).toBeVisible();
  expect(await page.locator("[data-home-banners] [style], [data-home-banners][style]").count()).toBe(
    0,
  );
}

async function adminLogin(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto(`${ADMIN}/ar/login?next=${encodeURIComponent("/ar/settings/banners")}`);
  await page.locator("#identifier").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL((url) => url.pathname === "/ar/settings/banners");
}

const bannerRows = (page: Page) => page.locator("[data-banner-row]");
const rowOf = (page: Page, id: string) => page.locator(`[data-banner-row="${id}"]`);
const formDialog = (page: Page) => page.locator('[data-dialog="banner-form"]');
const notice = (page: Page) => page.locator("[data-notice]");
const uiOrder = (page: Page) =>
  bannerRows(page).evaluateAll((els) => els.map((el) => el.getAttribute("data-banner-row") ?? ""));

/** Drops a file on the drop zone the way a browser does (DataTransfer with a File). */
async function dropFile(page: Page, target: Locator, file: Upload) {
  const transfer = await page.evaluateHandle(
    ({ b64, name, mime }) => {
      const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const dt = new DataTransfer();
      dt.items.add(new File([data], name, { type: mime }));
      return dt;
    },
    { b64: file.buffer.toString("base64"), name: file.name, mime: file.mimeType },
  );
  await target.dispatchEvent("dragover", { dataTransfer: transfer });
  await target.dispatchEvent("drop", { dataTransfer: transfer });
}

/** Fills the banner dialog; the title is typed line by line with Enter between the lines. */
async function fillBanner(form: Locator, page: Page, b: typeof A) {
  await form.locator("#banner-slider").selectOption(b.slider);
  const title = form.locator("#banner-title");
  await title.fill("");
  const [first, second] = b.title.split("\n");
  await title.pressSequentially(first!, { delay: 15 });
  if (second !== undefined) {
    await title.press("Enter");
    await title.pressSequentially(second, { delay: 15 });
  }
  await expect(title).toHaveValue(b.title);
  await form.locator("#banner-description").fill(b.description);
  await form.locator("#banner-buttonText").fill(b.button);
  await form.locator("#banner-link").fill(b.link);
  await pause(page, 300);
}

/** Waits until rows can be moved again (the last order is saved and the rows refreshed). */
const reorderReady = (page: Page) =>
  expect(page.locator("[data-drag-handle][aria-disabled]")).toHaveCount(0);

/** Drags a row by its handle until the pointer is over `to`'s upper or lower part. */
async function dragRow(page: Page, id: string, to: string, half: "upper" | "lower") {
  await reorderReady(page);
  const handle = page.locator(`[data-drag-handle="${id}"]`);
  const from = (await handle.boundingBox())!;
  const target = (await rowOf(page, to).boundingBox())!;
  const x = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  await page.mouse.move(x, startY);
  await page.mouse.down();
  const y = target.y + target.height * (half === "upper" ? 0.2 : 0.8);
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x, startY + ((y - startY) * i) / 8, { steps: 3 });
  }
  await page.mouse.up();
}

/* home */
const slider = (page: Page, slot: 1 | 2) => page.locator(`[data-slider="${slot}"]`);
const activeSlide = (s: Locator) => s.locator("[data-slide][data-active]");
const slideOrder = (s: Locator) =>
  s.locator("[data-slide]").evaluateAll((els) => els.map((el) => el.getAttribute("data-slide")));
const counter = (s: Locator) => s.locator("[data-slider-counter]");
/** Takes the focus out of the page (a clicked button keeps it, which pauses its slider). */
const blur = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

/**
 * The home page. `still`: as a visitor who prefers reduced motion (no auto-rotation), so the
 * checks and the screenshots see the first slides.
 */
async function openHome(page: Page, locale: "ar" | "en" = "ar", still = true) {
  await page.emulateMedia({ reducedMotion: still ? "reduce" : "no-preference" });
  await page.goto(`${WEB}/${locale}`);
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
}

/** Every photo of the shown slides is loaded (through the Next.js image route). */
async function photosLoaded(page: Page) {
  const imgs = page.locator("[data-slide][data-active] img");
  const count = await imgs.count();
  for (let i = 0; i < count; i++) {
    await expect(imgs.nth(i)).toHaveJSProperty("complete", true);
    expect(await imgs.nth(i).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(
      100,
    );
  }
}

/** A real finger swipe (Chrome touch events) across a slider, `dx` CSS pixels to the right. */
async function swipe(page: Page, target: Locator, dx: number) {
  const box = (await target.boundingBox())!;
  const y = box.y + box.height * 0.35;
  const x = box.x + box.width / 2 - dx / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + (dx * i) / 6, y }],
    });
    await page.waitForTimeout(30);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

/** A phone-width page with its own video. */
async function phonePage(browser: Browser, locale: "ar" | "en") {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: locale === "ar" ? "ar-SA" : "en-US",
    timezoneId: "Asia/Riyadh",
    baseURL: WEB,
    // No auto-rotation here: the swipes alone turn the slides.
    reducedMotion: "reduce",
    recordVideo: { dir: VIDEOS, size: { width: 390, height: 844 } },
  });
  return { context, page: await context.newPage() };
}

/* ---------- scenarios ---------- */

test.describe.serial("banners: admin page and the home page's sliders", () => {
  test.beforeAll(async () => {
    mkdirSync(SHOTS, { recursive: true });
    mkdirSync(VIDEOS, { recursive: true });
    db = new Client({ connectionString: DATABASE_URL.replace(/\?schema=public$/, "") });
    await db.connect();
    await db.query(`DELETE FROM banners`);
    for (const email of Object.values(ADMINS)) {
      await db.query(
        `INSERT INTO admins (id, name, email, password, updated_at)
           SELECT gen_random_uuid(), 'E2E admin', $1, password, now() FROM admins WHERE email = $2
         ON CONFLICT (email) DO NOTHING`,
        [email, SEED_EMAIL],
      );
    }
    const login = await api("POST", "admin/login", { email: ADMINS.api, password: PASSWORD });
    expect(login.status, JSON.stringify(login.body)).toBe(200);
    apiToken = String((login.body?.data as { access_token: string }).access_token);
    // Real photos for the banners: the web app's own pictures (WEBP, one of the design's types).
    for (const name of [
      "hero",
      "stay-3",
      "category-chalet",
      "stay-2",
      "category-villa",
      "category-resort",
      "stay-1",
    ]) {
      const res = await fetch(`${WEB}/mock/${name}.webp`);
      expect(res.status, name).toBe(200);
      photos[name] = {
        name: `${name}.webp`,
        mimeType: "image/webp",
        buffer: Buffer.from(await res.arrayBuffer()),
      };
    }
  });

  test.afterAll(async () => {
    await db?.end();
  });

  test("1. no banner: the hero stays; add three banners (checks, dropped photos)", async ({
    page,
  }) => {
    // With no banner the home page keeps today's top (the hero and its search).
    await openHome(page);
    await expect(page.locator("[data-home-banners]")).toHaveCount(0);
    await expect(page.locator("main h1")).toContainText("مكانك المفضل");
    await snap(page, "ar-home-no-banners-hero", false);
    const csp = watchCsp(page);

    await adminLogin(page, ADMINS.add);
    await expect(page.locator("h1")).toHaveText("البنرات");
    await expect(page.locator("#banners-q")).toHaveAttribute("placeholder", "بحث بالعنوان الاول");
    await expect(page.locator("[data-banners-empty]")).toContainText("لا توجد بنرات بعد");
    await snap(page, "ar-admin-banners-empty");

    // Nothing is sent while a field is wrong: no server action call, no upload.
    let actions = 0;
    page.on("request", (req) => {
      if (req.method() === "POST" && req.headers()["next-action"]) actions += 1;
    });

    await page.locator('a[data-action="add"]').click();
    const form = formDialog(page);
    await expect(form.locator("h2")).toHaveText("اضافة بنر");
    await expect(form).toContainText("اضافة بيانات البنر");
    await expect(form.locator("[data-dropzone]")).toContainText("أضف صورة البنر");
    await expect(form.locator("[data-dropzone]")).toContainText(
      "اسحب الصورة هنا أو اخترها من جهازك",
    );
    await expect(form.locator("[data-dropzone]")).toContainText("JPG, PNG, WEBP · 10 MB");
    await snap(page, "ar-admin-add-dialog", false);

    // Required fields.
    await form.locator('button[data-action="submit"]').click();
    for (const field of ["title", "description", "buttonText", "link"]) {
      await expect(form.locator(`#banner-${field}-error`)).toHaveText("هذا الحقل مطلوب");
    }
    await expect(form.locator("#banner-image-error")).toHaveText("الصورة مطلوبة");
    await expect(form.locator("#banner-title")).toBeFocused();
    await snap(page, "ar-admin-add-required", false);

    // The title keeps one line break: a third line joins the second.
    await form.locator("#banner-title").fill("سطر أول\nسطر ثان\nسطر ثالث");
    await expect(form.locator("#banner-title")).toHaveValue("سطر أول\nسطر ثان سطر ثالث");
    await expect(form.locator("#banner-title")).toHaveAttribute("rows", "2");
    await expect(form.locator("#banner-title-error")).toHaveCount(0);

    // A GIF is not one of the design's types; a PNG of more than 10 MB is too big.
    await fillBanner(form, page, A);
    const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
    await form.locator("#banner-image").setInputFiles({
      name: "anim.gif",
      mimeType: "image/gif",
      buffer: gif,
    });
    await form.locator('button[data-action="submit"]').click();
    await expect(form.locator("#banner-image-error")).toHaveText("نوع الصورة غير مدعوم");
    await expect(form.locator("#banner-title-error")).toHaveCount(0);
    await snap(page, "ar-admin-add-wrong-type", false);
    const big = Buffer.concat([photos.hero!.buffer, Buffer.alloc(10 * 1024 * 1024)]);
    await form.locator("#banner-image").setInputFiles({
      name: "big.webp",
      mimeType: "image/webp",
      buffer: big,
    });
    await form.locator('button[data-action="submit"]').click();
    await expect(form.locator("#banner-image-error")).toHaveText("حجم الصورة أكبر من 10 MB");
    await snap(page, "ar-admin-add-too-big", false);
    expect(actions).toBe(0);
    expect(await rows(`SELECT id FROM banners`)).toHaveLength(0);

    // The bin clears the picked file; the photo is dropped on the drop zone.
    await form.locator('button[data-action="remove-image"]').click();
    await dropFile(page, form.locator("[data-dropzone]"), photos.hero!);
    await expect(form.locator("[data-image-preview] img")).toBeVisible();
    await expect(form.locator("#banner-image-error")).toHaveCount(0);
    await snap(page, "ar-admin-add-filled", false);
    await form.locator('button[data-action="submit"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "added");
    await expect(notice(page)).toHaveText("تمت إضافة البنر");

    const a = await one(`SELECT * FROM banners WHERE name_button = $1`, [A.button]);
    expect(a).toMatchObject({
      title: A.title,
      description: A.description,
      link: A.link,
      num_slider: 1,
      status: "active",
      sort: 1,
    });
    expect(String(a.image)).toMatch(/^images\/Banner\/hero_\d{14}_.*\.webp$/);
    expect(await stored(a.image)).toBe(200);
    ids.a = String(a.id);

    // Two more, with the file picker this time.
    for (const [b, photo] of [
      [B, photos["stay-3"]!],
      [C, photos["category-chalet"]!],
    ] as const) {
      await page.locator('a[data-action="add"]').click();
      await fillBanner(formDialog(page), page, b);
      const chooser = page.waitForEvent("filechooser");
      await formDialog(page).locator('button[data-action="choose-image"]').click();
      await (await chooser).setFiles(photo);
      await expect(formDialog(page).locator("[data-image-preview] img")).toBeVisible();
      await formDialog(page).locator('button[data-action="submit"]').click();
      await expect(formDialog(page)).toHaveCount(0);
      await expect(notice(page)).toHaveText("تمت إضافة البنر");
    }
    const b = await one(`SELECT * FROM banners WHERE name_button = $1`, [B.button]);
    const c = await one(`SELECT * FROM banners WHERE name_button = $1`, [C.button]);
    expect(b).toMatchObject({ title: B.title, description: B.description, link: B.link, num_slider: 2, sort: 2 });
    expect(c).toMatchObject({ title: C.title, description: C.description, link: C.link, num_slider: 1, sort: 3 });
    ids.b = String(b.id);
    ids.c = String(c.id);
    expect(await dbOrder()).toEqual([ids.a, ids.b, ids.c]);

    // The list (design: order number, handle, photo, title, grey line, slider chip, edit, delete).
    await expect(bannerRows(page)).toHaveCount(3);
    expect(await uiOrder(page)).toEqual([ids.a, ids.b, ids.c]);
    const rowA = rowOf(page, ids.a);
    await expect(rowA.locator("[data-banner-order]")).toHaveText("01");
    await expect(rowA.locator("[data-banner-title]")).toHaveText(
      "مكانك المفضل قد يكون أقرب مما تتخيل.",
    );
    await expect(rowA.locator("[data-banner-slider]")).toHaveText("البنر 1");
    await expect(rowOf(page, ids.b).locator("[data-banner-slider]")).toHaveText("البنر 2");
    await expect(rowOf(page, ids.c).locator("[data-banner-order]")).toHaveText("03");
    await expect(rowA.locator("img")).toHaveJSProperty("complete", true);
    await expect(page.locator("[data-banners-count]")).toHaveText("3 بنرات");
    await expect(page.locator("[data-banners-showing]")).toHaveText("عرض 3 من أصل 3 بنرات");
    await expect(page.locator("[data-banners-list]")).toContainText(
      "اسحب العناصر لتغيير ترتيب ظهورها",
    );
    // The admin list from the API: every field and the slider.
    const listed = await api("GET", "admin/Banner/index?per_page=100");
    const apiRows = (listed.body?.data as { data: Json[] }).data;
    expect(idsOf(apiRows)).toEqual([ids.a, ids.b, ids.c]);
    expect(apiRows[1]).toMatchObject({
      title: B.title,
      description: B.description,
      name_button: B.button,
      link: B.link,
      num_slider: 2,
      sort: 2,
    });
    await snap(page, "ar-admin-banners-list");
    expect(csp).toEqual([]);
  });

  test("2. search by title; drag and keyboard order, kept, followed by the site", async ({
    page,
  }) => {
    const csp = watchCsp(page);
    await adminLogin(page, ADMINS.order);
    const search = async (text: string) => {
      await page.locator("#banners-q").fill(text);
      await page.locator("#banners-q").press("Enter");
      await page.waitForURL((url) => url.searchParams.get("q") === text);
    };

    // The title as the site shows it: «يكون أقرب» spans the stars of A's title.
    await search("يكون أقرب");
    await expect(bannerRows(page)).toHaveCount(1);
    await expect(rowOf(page, ids.a)).toBeVisible();
    await expect(page.locator("[data-banners-showing]")).toHaveText("عرض 1 من أصل 3 بنرات");
    await expect(page.locator("[data-banners-count]")).toHaveText("3 بنرات");
    await expect(page.locator("[data-banners-list]")).toContainText(
      "امسح البحث لتغيير ترتيب الظهور",
    );
    await snap(page, "ar-admin-search");
    await search("لحظات");
    expect(await uiOrder(page)).toEqual([ids.c]);
    await search("لا شيء يطابق");
    await expect(page.locator("[data-banners-empty]")).toContainText("لا توجد بنرات تطابق البحث");
    await expect(page.locator("[data-banners-showing]")).toHaveText("عرض 0 من أصل 3 بنرات");
    await snap(page, "ar-admin-search-none");
    await page.locator("[data-banners-empty] a").click();
    await page.waitForURL((url) => url.pathname === "/ar/settings/banners" && !url.search);
    await expect(bannerRows(page)).toHaveCount(3);

    // Mouse: C (last) to the top.
    await dragRow(page, ids.c, ids.a, "upper");
    await expect(page.locator('[data-rank-status="saved"]')).toHaveText("تم حفظ الترتيب");
    expect(await uiOrder(page)).toEqual([ids.c, ids.a, ids.b]);
    await expect(rowOf(page, ids.c).locator("[data-banner-order]")).toHaveText("01");
    await expect.poll(dbOrder).toEqual([ids.c, ids.a, ids.b]);
    expect(
      (await rows(`SELECT id, sort FROM banners ORDER BY sort`)).map((r) => [r.id, r.sort]),
    ).toEqual([
      [ids.c, 1],
      [ids.a, 2],
      [ids.b, 3],
    ]);
    expect(idsOf(await active())).toEqual([ids.c, ids.a, ids.b]);
    await snap(page, "ar-admin-dragged");

    // The home page's big slider follows: C, then A.
    const home = await page.context().newPage();
    await openHome(home);
    expect(await slideOrder(slider(home, 1))).toEqual([ids.c, ids.a]);
    await expect(activeSlide(slider(home, 1))).toHaveAttribute("data-slide", ids.c);
    await home.close();

    // Keyboard on A's handle: ArrowUp moves it one place up.
    await reorderReady(page);
    await page.locator(`[data-drag-handle="${ids.a}"]`).focus();
    await page.keyboard.press("ArrowUp");
    await expect.poll(dbOrder).toEqual([ids.a, ids.c, ids.b]);
    await expect(page.locator('[data-rank-status="saved"]')).toBeVisible();
    expect(await sliderIds(1)).toEqual([ids.a, ids.c]);

    // Kept after a reload.
    await page.reload();
    expect(await uiOrder(page)).toEqual([ids.a, ids.c, ids.b]);
    await expect(rowOf(page, ids.b).locator("[data-banner-order]")).toHaveText("03");
    await snap(page, "ar-admin-order-after-reload");

    const again = await page.context().newPage();
    await openHome(again);
    expect(await slideOrder(slider(again, 1))).toEqual([ids.a, ids.c]);
    await again.close();
    expect(csp).toEqual([]);
  });

  test("3. edit: slider, texts, link, the photo replaced then removed; empty slider hidden", async ({
    page,
  }) => {
    const csp = watchCsp(page);
    await adminLogin(page, ADMINS.edit);
    const before = await one(`SELECT * FROM banners WHERE id = $1`, [ids.b]);

    await rowOf(page, ids.b).locator('a[data-action="edit"]').click();
    const form = formDialog(page);
    await expect(form.locator("h2")).toHaveText("تعديل");
    await expect(form).toContainText("تعديل بيانات البنر");
    await expect(form.locator("#banner-slider")).toHaveValue("2");
    await expect(form.locator("#banner-title")).toHaveValue(B.title);
    await expect(form.locator("#banner-description")).toHaveValue(B.description);
    await expect(form.locator("#banner-buttonText")).toHaveValue(B.button);
    await expect(form.locator("#banner-link")).toHaveValue(B.link);
    await expect(form.locator("[data-image-preview] img")).toHaveAttribute(
      "src",
      `/media/${String(before.image)}`,
    );
    await expect(form).toContainText("تُحفظ التعديلات بعد التأكيد");
    await snap(page, "ar-admin-edit-dialog", false);

    const edited = {
      slider: "1",
      title: "عندك عقار؟\nاجعل *الفرص تصلك.*",
      description: "سجّل عقارك اليوم وابدأ باستقبال الحجوزات من آلاف الضيوف.",
      button: "سجّل الآن",
      link: "https://withu.test/register",
    };
    await fillBanner(form, page, edited);
    // Pencil on the photo: pick a replacement.
    const chooser = page.waitForEvent("filechooser");
    await form.locator('button[data-action="change-image"]').click();
    await (await chooser).setFiles(photos["stay-2"]!);
    await expect(form.locator("[data-image-preview] img")).toHaveAttribute("src", /^blob:/);
    await snap(page, "ar-admin-edit-filled", false);
    await form.locator('button[data-action="submit"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "saved");
    await expect(notice(page)).toHaveText("تم حفظ تعديلات البنر");
    const after = await one(`SELECT * FROM banners WHERE id = $1`, [ids.b]);
    expect(after).toMatchObject({
      title: edited.title,
      description: edited.description,
      name_button: edited.button,
      link: edited.link,
      num_slider: 1,
      sort: 3,
    });
    expect(String(after.image)).toMatch(/^images\/Banner\/stay-2_/);
    expect(await stored(after.image)).toBe(200);
    expect(await stored(before.image)).toBe(404); // the old file is gone
    await expect(rowOf(page, ids.b).locator("[data-banner-slider]")).toHaveText("البنر 1");
    await expect(rowOf(page, ids.b).locator("[data-banner-title]")).toHaveText(
      "عندك عقار؟ اجعل الفرص تصلك.",
    );

    // The bin removes the photo: a banner needs one, so saving asks for it; a new one is dropped.
    await rowOf(page, ids.b).locator('a[data-action="edit"]').click();
    await form.locator('button[data-action="remove-image"]').click();
    await expect(form.locator("[data-dropzone]")).toBeVisible();
    await form.locator('button[data-action="submit"]').click();
    await expect(form.locator("#banner-image-error")).toHaveText("الصورة مطلوبة");
    expect(String((await one(`SELECT image FROM banners WHERE id = $1`, [ids.b])).image)).toBe(
      String(after.image),
    );
    await snap(page, "ar-admin-edit-image-removed", false);
    await dropFile(page, form.locator("[data-dropzone]"), photos["category-villa"]!);
    await expect(form.locator("#banner-image-error")).toHaveCount(0);
    await form.locator('button[data-action="submit"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "saved");
    const last = await one(`SELECT * FROM banners WHERE id = $1`, [ids.b]);
    expect(String(last.image)).toMatch(/^images\/Banner\/category-villa_/);
    expect(await stored(last.image)).toBe(200);
    expect(await stored(after.image)).toBe(404);
    expect(last).toMatchObject({ title: edited.title, num_slider: 1 });
    await snap(page, "ar-admin-edited");

    // «البنر 2» has no banner now: the home page shows the big slider alone, full width.
    const home = await page.context().newPage();
    await openHome(home);
    await expect(slider(home, 2)).toHaveCount(0);
    await expect(slider(home, 1).locator("[data-slide]")).toHaveCount(3);
    await expect(counter(slider(home, 1))).toHaveText("01/03");
    const box = (await slider(home, 1).boundingBox())!;
    expect(box.width).toBeGreaterThan(1200);
    await snap(home, "ar-home-small-slider-empty", false);
    await home.close();

    // Back to «البنر 2» for the next scenarios (through the API).
    const back = new FormData();
    back.set("num_slider", "2");
    expect((await api("PUT", `admin/Banner/update/${ids.b}`, back)).status).toBe(200);
    expect((await one(`SELECT num_slider FROM banners WHERE id = $1`, [ids.b])).num_slider).toBe(2);
    expect(csp).toEqual([]);
  });

  test("4. home: both sliders, orange words, 01 / 03, buttons, auto-rotation and its pauses", async ({
    page,
    context,
  }) => {
    // Three banners in each slider, like the design.
    await seedBanner(
      {
        num_slider: "1",
        title: "إقامات *فاخرة*\nبأسعار تناسبك",
        description: "فلل وشاليهات مختارة بعناية لعطلة لا تُنسى.",
        name_button: "تصفح الفلل",
        link: `${WEB}/ar/stays`,
      },
      photos["category-villa"]!,
    );
    for (const [title, photo] of [
      ["شاليهات على *البحر*\nبانتظارك", photos["category-resort"]!],
      ["مساحات عمل\n*مريحة ومجهزة*", photos["stay-1"]!],
    ] as const) {
      await seedBanner(
        {
          num_slider: "2",
          title,
          description: "أضف وحداتك واستقبل الحجوزات بسهولة من مكان واحد.",
          name_button: "انضم كمزود خدمة",
          link: "https://withu.test/join",
        },
        photo,
      );
    }
    expect(await sliderIds(1)).toHaveLength(3);
    expect(await sliderIds(2)).toHaveLength(3);
    expect((await sliderIds(1))[0]).toBe(ids.a);
    expect((await sliderIds(2))[0]).toBe(ids.b);

    await context.route("https://withu.test/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<h1>withu.test</h1>" }),
    );
    // First as a visitor who prefers reduced motion: the first slides stay for the checks.
    await openHome(page);
    await page.mouse.move(5, 890);
    const big = slider(page, 1);
    const small = slider(page, 2);
    await noInlineStyle(page);
    await expect(big).toHaveAttribute("data-autoplay", "off");
    // The sliders take the hero's place; the page keeps one main heading.
    await expect(page.locator("main h1")).toHaveCount(1);
    await expect(page.locator("main h1")).toHaveClass(/sr-only/);
    await expect(big).toHaveAttribute("aria-roledescription", "عرض شرائح");

    // «البنر 1» big at the start side (right in Arabic), «البنر 2» small at the end side.
    const bigBox = (await big.boundingBox())!;
    const smallBox = (await small.boundingBox())!;
    expect(bigBox.x).toBeGreaterThan(smallBox.x);
    expect(bigBox.width / smallBox.width).toBeGreaterThan(1.35);
    expect(bigBox.width / smallBox.width).toBeLessThan(1.5);
    expect(Math.abs(bigBox.y - smallBox.y)).toBeLessThan(1);
    // The design's 270 px height.
    expect(bigBox.height).toBeGreaterThanOrEqual(269);
    expect(bigBox.height).toBeLessThan(272);
    expect(Math.abs(bigBox.height - smallBox.height)).toBeLessThan(1);

    // The first slide of each: two title lines, the starred words orange, no star shown.
    const slideA = activeSlide(big);
    await expect(slideA).toHaveAttribute("data-slide", ids.a);
    await expect(slideA.locator("[data-slide-title] > span")).toHaveText([
      "مكانك المفضل",
      "قد يكون أقرب مما تتخيل.",
    ]);
    const orange = slideA.locator("[data-highlight]");
    await expect(orange).toHaveText("أقرب مما تتخيل.");
    await expect(orange).toHaveCSS("color", ORANGE);
    await expect(slideA.locator("[data-slide-title]")).not.toContainText("*");
    await expect(slideA.locator("[data-slide-title]")).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(slideA.locator("[data-slide-description]")).toHaveText(A.description);
    await expect(activeSlide(small).locator("[data-slide-title] > span")).toHaveText([
      "عندك عقار؟",
      "اجعل الفرص تصلك.",
    ]);
    await expect(activeSlide(small).locator("[data-highlight]")).toHaveText("الفرص تصلك.");
    await photosLoaded(page);

    // «01 / 03» and three bars; the first slide's bar is orange and the farthest from the counter.
    await expect(counter(big)).toHaveText("01/03");
    await expect(counter(small)).toHaveText("01/03");
    const bars = big.locator("[data-slider-bar]");
    await expect(bars).toHaveCount(3);
    await expect(bars.nth(0)).toHaveAttribute("aria-current", "true");
    await expect(bars.nth(0).locator("span")).toHaveCSS("background-color", ORANGE);
    const bar0 = (await bars.nth(0).boundingBox())!;
    const bar2 = (await bars.nth(2).boundingBox())!;
    const counterBox = (await counter(big).boundingBox())!;
    expect(bar0.x).toBeLessThan(bar2.x);
    expect(counterBox.x).toBeGreaterThan(bar2.x);
    await snap(page, "ar-home-sliders", false);
    await snap(page, "ar-home-full");

    // Buttons: this site's link in the same tab; another site's in a new tab, rel=noopener.
    const buttonA = slideA.locator("[data-slide-button]");
    await expect(buttonA).toHaveText(A.button);
    await expect(buttonA).toHaveAttribute("href", A.link);
    expect(await buttonA.getAttribute("target")).toBeNull();
    const buttonB = activeSlide(small).locator("[data-slide-button]");
    await expect(buttonB).toHaveAttribute("href", "https://withu.test/register");
    await expect(buttonB).toHaveAttribute("target", "_blank");
    await expect(buttonB).toHaveAttribute("rel", "noopener noreferrer");
    const [popup] = await Promise.all([context.waitForEvent("page"), buttonB.click()]);
    await popup.waitForLoadState();
    expect(popup.url()).toBe("https://withu.test/register");
    expect(await popup.evaluate(() => window.opener)).toBeNull();
    await popup.close();
    await blur(page);
    await page.mouse.move(5, 890);

    // No auto-rotation for visitors who prefer reduced motion.
    await expect(small).toHaveAttribute("data-autoplay", "off");
    await page.waitForTimeout(7_000);
    await expect(counter(big)).toHaveText("01/03");
    await expect(counter(small)).toHaveText("01/03");

    // Auto-rotation for everyone else: both sliders move on by themselves.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(big).toHaveAttribute("data-autoplay", "on");
    await expect(counter(big)).toHaveText("02/03", { timeout: ROTATION_WAIT });
    await expect(counter(small)).toHaveText("02/03", { timeout: ROTATION_WAIT });
    await expect(bars.nth(1)).toHaveAttribute("aria-current", "true");
    await expect(activeSlide(big)).toHaveAttribute("data-slide", ids.c);
    await snap(page, "ar-home-rotated", false);

    // Paused while the pointer is over a slider.
    await big.hover();
    await expect(big).toHaveAttribute("data-autoplay", "off");
    const held = await big.getAttribute("data-slide-index");
    await page.waitForTimeout(7_000);
    expect(await big.getAttribute("data-slide-index")).toBe(held);
    await expect(small).toHaveAttribute("data-autoplay", "on");
    // A bar shows its slide.
    await bars.nth(2).click();
    await expect(counter(big)).toHaveText("03/03");
    await expect(bars.nth(2).locator("span")).toHaveCSS("background-color", ORANGE);
    await page.mouse.move(5, 890);
    // The clicked bar keeps the focus (paused); once it leaves, the slider moves on.
    await expect(big).toHaveAttribute("data-autoplay", "off");
    await blur(page);
    await expect(big).toHaveAttribute("data-autoplay", "on");
    await expect(counter(big)).toHaveText("01/03", { timeout: ROTATION_WAIT });

    // Paused while the focus is inside (keyboard users).
    await activeSlide(big).locator("[data-slide-button]").focus();
    await expect(big).toHaveAttribute("data-autoplay", "off");
    await expect(small).toHaveAttribute("data-autoplay", "on");
    await blur(page);
    await expect(big).toHaveAttribute("data-autoplay", "on");

    // This site's button opens the stays page here.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator('[data-slider="1"] [data-slider-bar="0"]').click();
    await expect(activeSlide(big)).toHaveAttribute("data-slide", ids.a);
    await activeSlide(big).locator("[data-slide-button]").click();
    await page.waitForURL(`${WEB}/ar/stays`);
  });

  test("5. English on the desktop; phone widths: stacked, big first, swiped", async ({
    page,
    browser,
  }) => {
    await openHome(page, "en");
    await page.mouse.move(5, 890);
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    const big = slider(page, 1);
    const small = slider(page, 2);
    await expect(big).toHaveAttribute("aria-roledescription", "carousel");
    await expect(big).toHaveAttribute("aria-label", "Banner 1");
    // Mirrored: the big slider at the start (left in English).
    const bigBox = (await big.boundingBox())!;
    const smallBox = (await small.boundingBox())!;
    expect(bigBox.x).toBeLessThan(smallBox.x);
    await expect(counter(big)).toHaveText("01/03");
    await expect(big.locator('[data-slider-bar="1"]')).toHaveAttribute(
      "aria-label",
      "Show slide 2 of 3",
    );
    // The text starts at the left.
    const title = (await activeSlide(big).locator("[data-slide-title]").boundingBox())!;
    expect(title.x - bigBox.x).toBeLessThan(40);
    await photosLoaded(page);
    await noInlineStyle(page);
    await snap(page, "en-home-sliders", false);

    for (const locale of ["ar", "en"] as const) {
      const { context, page: phone } = await phonePage(browser, locale);
      try {
        await phone.goto(`/${locale}`);
        const pBig = slider(phone, 1);
        const pSmall = slider(phone, 2);
        await expect(pBig).toBeVisible();
        const a = (await pBig.boundingBox())!;
        const b = (await pSmall.boundingBox())!;
        // Stacked, the big one first, both the page's width.
        expect(a.y + a.height).toBeLessThanOrEqual(b.y);
        expect(Math.abs(a.width - b.width)).toBeLessThan(1);
        expect(a.width).toBeGreaterThan(340);
        await expect(counter(pBig)).toHaveText("01/03");
        await snap(phone, `${locale}-phone-home-sliders`);

        // A finger swipe towards the start side shows the next slide, the other way back.
        const next = locale === "ar" ? 160 : -160;
        await swipe(phone, pBig, next);
        await expect(counter(pBig)).toHaveText("02/03");
        await snap(phone, `${locale}-phone-swiped`, false);
        await swipe(phone, pBig, -next);
        await expect(counter(pBig)).toHaveText("01/03");
        await swipe(phone, pSmall, -next);
        await expect(counter(pSmall)).toHaveText("03/03");
      } finally {
        await context.close();
      }
    }
  });

  test("6. delete with its confirm: gone from the list, the database, the files and the site", async ({
    page,
  }) => {
    const csp = watchCsp(page);
    await adminLogin(page, ADMINS.remove);
    await expect(bannerRows(page)).toHaveCount(6);
    const image = (await one(`SELECT image FROM banners WHERE id = $1`, [ids.c])).image;

    await rowOf(page, ids.c).locator('a[data-action="delete"]').click();
    const confirm = page.locator('[data-dialog="banner-delete"]');
    await expect(confirm).toContainText("هل أنت متأكد من حذف البنر؟");
    await expect(confirm).toContainText("لا يمكنك استعادة البنر بعد حذفه!");
    await expect(confirm.locator('button[data-action="confirm"]')).toHaveText("تأكيد");
    await snap(page, "ar-admin-delete-dialog", false);
    await confirm.locator('a[data-action="cancel"]').click();
    await expect(confirm).toHaveCount(0);
    expect(await rows(`SELECT id FROM banners WHERE id = $1`, [ids.c])).toHaveLength(1);

    await rowOf(page, ids.c).locator('a[data-action="delete"]').click();
    await page.locator('[data-dialog="banner-delete"] button[data-action="confirm"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "deleted");
    await expect(notice(page)).toHaveText("تم حذف البنر");
    await expect(rowOf(page, ids.c)).toHaveCount(0);
    await expect(bannerRows(page)).toHaveCount(5);
    await expect(page.locator("[data-banners-showing]")).toHaveText("عرض 5 من أصل 5 بنرات");
    expect(await rows(`SELECT id FROM banners WHERE id = $1`, [ids.c])).toHaveLength(0);
    expect(await stored(image)).toBe(404);
    expect(idsOf(await active())).not.toContain(ids.c);
    expect((await rows(`SELECT sort FROM banners ORDER BY sort`)).map((r) => r.sort)).toEqual([
      1, 2, 3, 4, 5,
    ]);
    await snap(page, "ar-admin-deleted");

    const home = await page.context().newPage();
    await openHome(home);
    await expect(slider(home, 1).locator("[data-slide]")).toHaveCount(2);
    await expect(slider(home, 1).locator(`[data-slide="${ids.c}"]`)).toHaveCount(0);
    await expect(counter(slider(home, 1))).toHaveText("01/02");
    await home.close();
    expect(csp).toEqual([]);
  });
});
