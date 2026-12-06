import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { Client } from "pg";

/**
 * The admin site settings against the real backend and the admin app, in Arabic, signed in as
 * admins (the seeded admin's password, one admin per scenario: the API allows 60 calls a minute
 * per account and every admin page render makes ~6):
 * 1. sidebar: الإعدادات open under التشغيل والإدارة with its five pages, /settings -> banners,
 *    breadcrumb; البنرات: add with a dropped image (field checks, wrong type), edit with a
 *    replaced image;
 * 2. search by title, delete (cancel + confirm);
 * 3. drag and drop order (mouse and keyboard), saved in banners.sort and followed by the
 *    public Banner/active;
 * 4. الفوتر: description (cancel + save), logo SVG / PNG upload, wrong type, delete;
 * 5. social links: add, edit (new icon), delete;
 * 6. English and phone width.
 * Every write is checked in the database and the API; no Content-Security-Policy violation.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const ADMIN = process.env.ADMIN_URL ?? "http://localhost:3001";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const SEED_ADMIN = process.env.SEED_ADMIN_EMAIL ?? "admin@withu.test";
const PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Admin@12345";
const SHOTS = path.resolve(__dirname, "..", "shots");
const STAMP = String(Date.now()).slice(-6);

type Json = Record<string, unknown>;

/* ---------- images ---------- */

/** A truecolour PNG drawn by `pixel(x, y)`. */
function png(width: number, height: number, pixel: (x: number, y: number) => number[]): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) raw.set(pixel(x, y), row + 1 + x * 3);
  }
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i]! - v) * t));
/** A wide banner: a vertical gradient with a darker "horizon" band. */
const bannerPng = (top: number[], bottom: number[]) =>
  png(1200, 300, (x, y) => {
    const base = mix(top, bottom, y / 300);
    const hill = y > 210 + 25 * Math.sin(x / 90) ? 0.55 : 1;
    return base.map((v) => Math.round(v * hill));
  });
const SUNSET = bannerPng([238, 160, 110], [120, 70, 110]);
const FOREST = bannerPng([60, 110, 90], [20, 45, 40]);
const SEA = bannerPng([110, 170, 220], [30, 80, 140]);
const DUNES = bannerPng([240, 200, 140], [170, 110, 60]);
const ICON_BLUE = png(64, 64, (x, y) => ((x - 32) ** 2 + (y - 32) ** 2 < 900 ? [24, 119, 242] : [255, 255, 255]));
const ICON_PINK = png(64, 64, (x, y) => mix([250, 180, 60], [200, 40, 160], (x + y) / 128));
const ICON_DARK = png(64, 64, () => [20, 20, 20]);
const LOGO_SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="64" viewBox="0 0 220 64">' +
    '<text x="4" y="50" font-family="Arial, sans-serif" font-size="52" font-weight="800" fill="#5a409b">With</text>' +
    '<text x="150" y="50" font-family="Arial, sans-serif" font-size="52" font-weight="800" fill="#f39c12">U</text>' +
    "</svg>",
);
const LOGO_PNG = png(220, 64, (x) => (x < 150 ? [90, 64, 155] : [243, 156, 18]));
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

const file = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer });

/* ---------- backend, database ---------- */

let db: Client;
let apiToken = "";

async function rows(sql: string, params: unknown[] = []) {
  return (await db.query(sql, params)).rows as Json[];
}
async function one(sql: string, params: unknown[] = []) {
  const found = await rows(sql, params);
  expect(found, sql).toHaveLength(1);
  return found[0] as Json;
}

async function api(method: string, route: string, body?: unknown, token = apiToken) {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      lang: "ar",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined || body instanceof FormData ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as { data?: unknown; message?: string } | null;
  return { status: res.status, body: json };
}

async function adminToken(email: string) {
  const res = await api("POST", "admin/login", { email, password: PASSWORD }, "");
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return String((res.body?.data as { access_token: string }).access_token);
}

/** An admin with the seeded admin's password (each scenario signs in as its own). */
async function newAdmin(name: string) {
  const email = `e2e-${name}-${STAMP}@withu.test`;
  await db.query(
    `INSERT INTO admins (id, name, email, password, created_at, updated_at)
     SELECT gen_random_uuid(), $1, $2, password, now(), now() FROM admins WHERE email = $3`,
    [`E2E ${name}`, email, SEED_ADMIN],
  );
  return email;
}

/** Ids of the public slider list, in its order. */
async function activeIds(): Promise<string[]> {
  const res = await api("GET", "Banner/active", undefined, "");
  expect(res.status).toBe(200);
  return (res.body?.data as { id: string }[]).map((b) => b.id);
}

/** Ids in display order straight from the database. */
async function dbOrder(): Promise<string[]> {
  return (await rows(`SELECT id FROM banners ORDER BY sort, created_at, id`)).map((r) => String(r.id));
}

/** HTTP status of a stored file on the backend's /uploads. */
async function stored(pathOf: unknown) {
  return (await fetch(`${API}/uploads/${String(pathOf)}`)).status;
}

async function seedBanner(title: string, image: Buffer, slider = 1) {
  const form = new FormData();
  form.set("title", title);
  form.set("description", `وصف ${title}`);
  form.set("name_button", "اكتشف");
  form.set("link", "https://withu.test/explore");
  form.set("num_slider", String(slider));
  form.set("image", new Blob([new Uint8Array(image)], { type: "image/png" }), `${STAMP}.png`);
  const res = await api("POST", "admin/Banner/add", form);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return String((res.body?.data as { id: string }).id);
}

/* ---------- page helpers ---------- */

let shot = 0;
async function snap(page: Page, name: string, target?: Locator) {
  // A short pause on each state, so the video shows it.
  await page.waitForTimeout(700);
  shot += 1;
  const out = path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`);
  if (target) await target.screenshot({ path: out });
  else await page.screenshot({ path: out, fullPage: true });
}

const B = "/ar/settings/banners";
const F = "/ar/settings/footer";
const bannerRows = (page: Page) => page.locator("[data-banner-row]");
const rowOf = (page: Page, id: string) => page.locator(`[data-banner-row="${id}"]`);
const dialog = (page: Page, name: string) => page.locator(`[data-dialog="${name}"]`);
const notice = (page: Page) => page.locator("[data-notice]");
const uiOrder = async (page: Page) =>
  bannerRows(page).evaluateAll((els) => els.map((el) => el.getAttribute("data-banner-row") ?? ""));

function watchCsp(page: Page) {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (/Content Security Policy|Refused to (apply|load|execute)/i.test(msg.text())) {
      violations.push(msg.text());
    }
  });
  return violations;
}

async function login(page: Page, email: string, next: string) {
  await page.goto(`/ar/login?next=${encodeURIComponent(next)}`);
  await page.locator("#identifier").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL((url) => url.pathname === next);
}

/** Drops a file on the drop zone the way a browser does (DataTransfer with a File). */
async function dropFile(page: Page, target: Locator, name: string, mime: string, bytes: Buffer) {
  const transfer = await page.evaluateHandle(
    ({ b64, name, mime }) => {
      const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const dt = new DataTransfer();
      dt.items.add(new File([data], name, { type: mime }));
      return dt;
    },
    { b64: bytes.toString("base64"), name, mime },
  );
  await target.dispatchEvent("dragover", { dataTransfer: transfer });
  await target.dispatchEvent("drop", { dataTransfer: transfer });
}

/** Waits until rows can be moved again (the last order is saved and the rows refreshed). */
const reorderReady = (page: Page) =>
  expect(page.locator("[data-drag-handle][aria-disabled]")).toHaveCount(0);

/** Drags a row by its handle until the pointer is over `to`'s lower or upper half. */
async function dragRow(page: Page, id: string, to: string, half: "upper" | "lower") {
  await reorderReady(page);
  const handle = page.locator(`[data-drag-handle="${id}"]`);
  const from = (await handle.boundingBox())!;
  const target = (await rowOf(page, to).boundingBox())!;
  const x = from.x + from.width / 2;
  await page.mouse.move(x, from.y + from.height / 2);
  await page.mouse.down();
  const y = target.y + target.height * (half === "upper" ? 0.2 : 0.8);
  // In eight slowed moves, so the video shows the row travelling.
  const startY = from.y + from.height / 2;
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x, startY + ((y - startY) * i) / 8, { steps: 3 });
  }
  await page.mouse.up();
}

/* ---------- scenarios ---------- */

const created: { banner: string; image: string } = { banner: "", image: "" };

test.describe.serial("admin settings: banners and footer", () => {
  test.beforeAll(async () => {
    mkdirSync(SHOTS, { recursive: true });
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
    apiToken = await adminToken(await newAdmin("api"));
  });

  test.afterAll(async () => {
    await db?.end();
  });

  test("1. sidebar, breadcrumb; add a banner (checks, dropped image) and edit it with a new image", async ({
    page,
  }) => {
    const csp = watchCsp(page);
    await login(page, await newAdmin("one"), B);

    // الإعدادات sits under التشغيل والإدارة right after الموظفون, open on its pages.
    const nav = page.locator("aside nav").first();
    const settings = nav.locator('details[data-nav-parent="settings"]');
    await expect(settings).toHaveAttribute("open", "");
    await expect(settings.locator("ul a")).toHaveText([
      "البنرات",
      "سياسة الخصوصية",
      "الشروط والاحكام",
      "تواصل معنا",
      "الفوتر",
    ]);
    await expect(settings.locator('a[aria-current="page"]')).toHaveText("البنرات");
    const operations = await nav.locator("> div").nth(2).innerText();
    expect(operations.indexOf("الموظفون")).toBeLessThan(operations.indexOf("الإعدادات"));
    const crumb = page.locator("header nav ol");
    await expect(crumb.locator('[aria-current="page"]')).toHaveText("البنرات");
    await expect(crumb).toContainText("الإعدادات");
    await expect(page.locator("h1")).toHaveText("البنرات");
    await expect(page.locator("[data-banners-empty]")).toContainText("لا توجد بنرات بعد");
    await snap(page, "banners-empty");

    // "الإعدادات" itself opens the banners.
    await page.goto("/ar/settings");
    await page.waitForURL((url) => url.pathname === B);

    // Add dialog (design -3).
    await page.locator('a[data-action="add"]').click();
    const form = dialog(page, "banner-form");
    await expect(form).toBeVisible();
    await expect(form.locator("h2")).toHaveText("اضافة بنر");
    await expect(form.locator("#banner-slider")).toBeFocused();
    await expect(form.locator("[data-dropzone]")).toContainText("أضف صورة البنر");
    await expect(form.locator("[data-dropzone]")).toContainText("JPG, PNG, WEBP · 10 MB");
    await snap(page, "banner-add-dialog");

    // Nothing filled: every field and the image are required.
    await form.locator('button[data-action="submit"]').click();
    for (const field of ["title", "description", "buttonText", "link"]) {
      await expect(form.locator(`#banner-${field}-error`)).toHaveText("هذا الحقل مطلوب");
    }
    await expect(form.locator("#banner-image-error")).toHaveText("الصورة مطلوبة");
    await snap(page, "banner-add-errors", form);

    const title = `لحظات تستحق أن تعيشها ${STAMP}`;
    await form.locator("#banner-slider").selectOption("2");
    await form.locator("#banner-title").fill(title);
    await form.locator("#banner-description").fill("استكشف تجارب السفر");
    await form.locator("#banner-buttonText").fill("عرض الاقامات");
    await form.locator("#banner-link").fill("withu.test/stays");
    // A GIF is not one of the design's types.
    await form.locator("#banner-image").setInputFiles(file("anim.gif", "image/gif", GIF));
    await form.locator('button[data-action="submit"]').click();
    await expect(form.locator("#banner-link-error")).toHaveText(
      "أدخل رابطًا صحيحًا يبدأ بـ https://",
    );
    await expect(form.locator("#banner-image-error")).toHaveText("نوع الصورة غير مدعوم");
    await expect(form.locator("#banner-title-error")).toHaveCount(0);
    expect(await rows(`SELECT id FROM banners`)).toHaveLength(0);

    await form.locator("#banner-link").fill("https://withu.test/stays");
    await form.locator('button[data-action="remove-image"]').click();
    await expect(form.locator("[data-dropzone]")).toBeVisible();
    await dropFile(page, form.locator("[data-dropzone]"), "sunset.png", "image/png", SUNSET);
    await expect(form.locator("[data-image-preview] img")).toBeVisible();
    await snap(page, "banner-add-filled");
    await form.locator('button[data-action="submit"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "added");
    await expect(notice(page)).toHaveText("تمت إضافة البنر");
    await expect(form).toHaveCount(0);

    const added = await one(`SELECT * FROM banners WHERE title = $1`, [title]);
    expect(added).toMatchObject({
      description: "استكشف تجارب السفر",
      name_button: "عرض الاقامات",
      link: "https://withu.test/stays",
      num_slider: 2,
      status: "active",
      sort: 1,
    });
    expect(String(added.image)).toMatch(/^images\/Banner\/sunset_\d{14}_.*\.png$/);
    expect(await stored(added.image)).toBe(200);
    created.banner = String(added.id);
    created.image = String(added.image);

    const row = rowOf(page, created.banner);
    await expect(row.locator("[data-banner-title]")).toHaveText(title);
    await expect(row.locator("[data-banner-order]")).toHaveText("01");
    await expect(row.locator("[data-banner-slider]")).toHaveText("البنر 2");
    await expect(row.locator("img")).toHaveJSProperty("complete", true);
    expect(await row.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1200);
    const media = await page.request.get(`${ADMIN}/media/${created.image}`);
    expect(media.status()).toBe(200);
    expect(media.headers()["content-type"]).toBe("image/png");
    await expect(page.locator("[data-banners-showing]")).toHaveText("عرض 1 من أصل 1 بنر");

    // The public list (site and app) has it, with the same row shape as before.
    const active = await api("GET", "Banner/active", undefined, "");
    const pub = (active.body?.data as Json[]).find((b) => b.id === created.banner)!;
    expect(Object.keys(pub).sort()).toEqual([
      "description",
      "id",
      "image",
      "link",
      "name_button",
      "num_slider",
      "status",
      "title",
      "translate_file_path",
      "translated_data",
      "unique_id",
    ]);
    await snap(page, "banner-added");

    // Edit dialog (design -1): values, the image with change / remove, the note.
    await row.locator('a[data-action="edit"]').click();
    const edit = dialog(page, "banner-form");
    await expect(edit.locator("h2")).toHaveText("تعديل");
    await expect(edit.locator("#banner-title")).toHaveValue(title);
    await expect(edit.locator("#banner-slider")).toHaveValue("2");
    await expect(edit.locator("[data-image-preview] img")).toHaveAttribute(
      "src",
      `/media/${created.image}`,
    );
    await expect(edit).toContainText("تُحفظ التعديلات بعد التأكيد");
    await snap(page, "banner-edit-dialog");

    const newTitle = `رحلة إلى الغابة ${STAMP}`;
    await edit.locator("#banner-slider").selectOption("1");
    await edit.locator("#banner-title").fill(newTitle);
    await edit.locator("#banner-description").fill(
      "اكتشف إقامات استثنائية، واختر المساحة التي تشبهك.",
    );
    await edit.locator("#banner-buttonText").fill("احجز الآن");
    await edit.locator("#banner-link").fill("https://withu.test/forest");
    // Pencil on the image: pick a replacement.
    const chooser = page.waitForEvent("filechooser");
    await edit.locator('button[data-action="change-image"]').click();
    await (await chooser).setFiles(file("forest.png", "image/png", FOREST));
    await expect(edit.locator("[data-image-preview] img")).toHaveAttribute("src", /^blob:/);
    await snap(page, "banner-edit-filled");
    await edit.locator('button[data-action="submit"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "saved");
    await expect(notice(page)).toHaveText("تم حفظ تعديلات البنر");

    const edited = await one(`SELECT * FROM banners WHERE id = $1`, [created.banner]);
    expect(edited).toMatchObject({
      title: newTitle,
      description: "اكتشف إقامات استثنائية، واختر المساحة التي تشبهك.",
      name_button: "احجز الآن",
      link: "https://withu.test/forest",
      num_slider: 1,
      sort: 1,
    });
    expect(String(edited.image)).toMatch(/^images\/Banner\/forest_/);
    expect(await stored(edited.image)).toBe(200);
    expect(await stored(created.image)).toBe(404); // the old file is gone
    created.image = String(edited.image);
    await expect(rowOf(page, created.banner).locator("[data-banner-slider]")).toHaveText("البنر 1");
    await snap(page, "banner-edited");
    expect(csp).toEqual([]);
  });

  test("2. search by title and delete a banner (cancel, confirm)", async ({ page }) => {
    const csp = watchCsp(page);
    const sea = await seedBanner(`بحر هادئ ${STAMP}`, SEA, 2);
    const dunes = await seedBanner(`كثبان ذهبية ${STAMP}`, DUNES, 1);
    expect(await dbOrder()).toEqual([created.banner, sea, dunes]);
    await login(page, await newAdmin("two"), B);
    await expect(bannerRows(page)).toHaveCount(3);
    expect(await uiOrder(page)).toEqual([created.banner, sea, dunes]);
    await expect(page.locator("[data-banners-count]")).toHaveText("3 بنرات");
    await expect(page.locator("[data-banners-showing]")).toHaveText("عرض 3 من أصل 3 بنرات");
    await snap(page, "banners-list");

    // Search by title (a GET form): only the match, the full count stays.
    await page.locator("#banners-q").fill("بحر");
    await page.locator("#banners-q").press("Enter");
    await page.waitForURL((url) => url.searchParams.get("q") === "بحر");
    await expect(bannerRows(page)).toHaveCount(1);
    await expect(rowOf(page, sea)).toBeVisible();
    await expect(page.locator("[data-banners-showing]")).toHaveText("عرض 1 من أصل 3 بنرات");
    await expect(page.locator("[data-banners-list]")).toContainText("امسح البحث لتغيير ترتيب الظهور");
    await expect(page.locator(`[data-drag-handle="${sea}"]`)).toHaveAttribute("aria-disabled", "true");
    const searched = await api("GET", "admin/Banner/index?per_page=100&search=" + encodeURIComponent("بحر"));
    expect(((searched.body?.data as { data: Json[] }).data).map((b) => b.id)).toEqual([sea]);
    await snap(page, "banners-search");

    await page.locator("#banners-q").fill("لا شيء يطابق");
    await page.locator("#banners-q").press("Enter");
    await expect(page.locator("[data-banners-empty]")).toContainText("لا توجد بنرات تطابق البحث");
    await page.locator("[data-banners-empty] a").click();
    await page.waitForURL((url) => url.pathname === B && !url.search);
    await expect(bannerRows(page)).toHaveCount(3);

    // Delete (design -2): cancel keeps it, confirm deletes it.
    await rowOf(page, dunes).locator('a[data-action="delete"]').click();
    const confirm = dialog(page, "banner-delete");
    await expect(confirm).toContainText("هل أنت متأكد من حذف البنر؟");
    await expect(confirm).toContainText("لا يمكنك استعادة البنر بعد حذفه!");
    await snap(page, "banner-delete-dialog");
    await confirm.locator('a[data-action="cancel"]').click();
    await expect(confirm).toHaveCount(0);
    expect(await rows(`SELECT id FROM banners WHERE id = $1`, [dunes])).toHaveLength(1);

    const dunesImage = (await one(`SELECT image FROM banners WHERE id = $1`, [dunes])).image;
    await rowOf(page, dunes).locator('a[data-action="delete"]').click();
    await dialog(page, "banner-delete").locator('button[data-action="confirm"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "deleted");
    await expect(notice(page)).toHaveText("تم حذف البنر");
    await expect(rowOf(page, dunes)).toHaveCount(0);
    expect(await rows(`SELECT id FROM banners WHERE id = $1`, [dunes])).toHaveLength(0);
    expect(await stored(dunesImage)).toBe(404);
    expect(await activeIds()).toEqual([created.banner, sea]);
    expect((await rows(`SELECT sort FROM banners ORDER BY sort`)).map((r) => r.sort)).toEqual([1, 2]);
    await snap(page, "banner-deleted");
    expect(csp).toEqual([]);
  });

  test("3. drag and drop order: saved, and the public Banner/active follows it", async ({ page }) => {
    const csp = watchCsp(page);
    const sea = (await dbOrder())[1]!;
    const dunes = await seedBanner(`كثبان ذهبية ${STAMP}`, DUNES, 2);
    const first = created.banner;
    expect(await dbOrder()).toEqual([first, sea, dunes]);
    await login(page, await newAdmin("three"), B);
    expect(await uiOrder(page)).toEqual([first, sea, dunes]);
    await expect(page.locator("[data-banners-list]")).toContainText("اسحب العناصر لتغيير ترتيب ظهورها");

    // Mouse: the last banner to the top.
    await dragRow(page, dunes, first, "upper");
    await expect(page.locator('[data-rank-status="saved"]')).toHaveText("تم حفظ الترتيب");
    expect(await uiOrder(page)).toEqual([dunes, first, sea]);
    await expect(rowOf(page, dunes).locator("[data-banner-order]")).toHaveText("01");
    expect(await dbOrder()).toEqual([dunes, first, sea]);
    expect(
      (await rows(`SELECT id, sort FROM banners ORDER BY sort`)).map((r) => [r.id, r.sort]),
    ).toEqual([
      [dunes, 1],
      [first, 2],
      [sea, 3],
    ]);
    expect(await activeIds()).toEqual([dunes, first, sea]);
    await snap(page, "banners-dragged");

    // Mouse again: the top one below the second.
    await dragRow(page, dunes, first, "lower");
    await expect(page.locator('[data-rank-status="saved"]')).toBeVisible();
    await expect.poll(() => dbOrder()).toEqual([first, dunes, sea]);
    expect(await activeIds()).toEqual([first, dunes, sea]);

    // Keyboard on the handle: ArrowDown moves the row one place.
    await reorderReady(page);
    await page.locator(`[data-drag-handle="${first}"]`).focus();
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => dbOrder()).toEqual([dunes, first, sea]);
    await expect(page.locator('[data-rank-status="saved"]')).toBeVisible();
    expect(await activeIds()).toEqual([dunes, first, sea]);

    // A reload shows the saved order.
    await page.reload();
    expect(await uiOrder(page)).toEqual([dunes, first, sea]);
    await expect(rowOf(page, sea).locator("[data-banner-order]")).toHaveText("03");
    await snap(page, "banners-order-after-reload");
    expect(csp).toEqual([]);
  });

  test("4. footer: description (cancel, save) and logo (SVG, wrong type, PNG, delete)", async ({
    page,
  }) => {
    const csp = watchCsp(page);
    // A new install has no footer: the page works and the first save makes it.
    expect(await rows(`SELECT id FROM footers`)).toHaveLength(0);
    await login(page, await newAdmin("four"), F);
    await expect(page.locator("h1")).toHaveText("الفوتر");
    const crumb = page.locator("header nav ol");
    await expect(crumb.locator('[aria-current="page"]')).toHaveText("الفوتر");
    await expect(crumb).toContainText("الإعدادات");
    await expect(page.locator('details[data-nav-parent="settings"] a[aria-current="page"]')).toHaveText(
      "الفوتر",
    );
    const info = page.locator("[data-footer-info]");
    await expect(info).toContainText("المعلومات");
    await expect(info.locator("[data-footer-logo]")).toHaveAttribute("data-footer-logo", "none");
    await expect(page.locator("[data-footer-social]")).toContainText("لا توجد وسائل تواصل بعد");
    await snap(page, "footer-empty");

    const text = "اكتشف المكان الذي يشبهك. WithU تجمع خيارات الإقامة في تجربة واحدة سهلة.";
    const description = info.locator("#footer-description");
    await description.fill("نص لن يُحفظ");
    await info.locator('button[data-action="reset-description"]').click();
    await expect(description).toHaveValue("");
    await expect(info.locator('button[data-action="save-description"]')).toHaveCount(0);
    await description.fill(text);
    await snap(page, "footer-description-typed", info);
    await info.locator('button[data-action="save-description"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "description");
    await expect(notice(page)).toHaveText("تم حفظ الوصف");
    const footer = await one(`SELECT * FROM footers`);
    expect(footer.introduction).toBe(text);
    const pub = await api("GET", "settings/footer/index", undefined, "");
    expect((pub.body?.data as Json[])[0]).toMatchObject({ id: footer.id, introduction: text });
    await expect(description).toHaveValue(text);

    // "تغيير الصورة": an SVG logo is uploaded at once and shown through /media.
    await page.locator("#footer-logo").setInputFiles(file("withu.svg", "image/svg+xml", LOGO_SVG));
    await page.waitForURL((url) => url.searchParams.get("notice") === "logo");
    await expect(notice(page)).toHaveText("تم تحديث اللوغو");
    const svg = String((await one(`SELECT logo FROM footers WHERE id = $1`, [footer.id])).logo);
    expect(svg).toMatch(/^images\/SettingsSection\/Footer\/withu_.*\.svg$/);
    const logo = info.locator('[data-footer-logo="set"] img');
    await expect(logo).toHaveAttribute("src", `/media/${svg}`);
    expect(await logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const media = await page.request.get(`${ADMIN}/media/${svg}`);
    expect(media.headers()["content-type"]).toBe("image/svg+xml");
    expect(media.headers()["content-security-policy"]).toBe("default-src 'none'; sandbox");
    await snap(page, "footer-logo-svg");

    // A GIF is refused before anything is sent.
    await page.locator("#footer-logo").setInputFiles(file("anim.gif", "image/gif", GIF));
    await expect(info.locator("#footer-logo-error")).toHaveText("نوع الصورة غير مدعوم");
    expect((await one(`SELECT logo FROM footers WHERE id = $1`, [footer.id])).logo).toBe(svg);

    // A PNG replaces it; the SVG file is deleted.
    await page.locator("#footer-logo").setInputFiles(file("withu.png", "image/png", LOGO_PNG));
    await expect(page).toHaveURL(/notice=logo/);
    await expect
      .poll(async () => String((await one(`SELECT logo FROM footers`)).logo))
      .toMatch(/\.png$/);
    const pngLogo = String((await one(`SELECT logo FROM footers`)).logo);
    expect(await stored(pngLogo)).toBe(200);
    expect(await stored(svg)).toBe(404);
    await expect(info.locator('[data-footer-logo="set"] img')).toHaveAttribute("src", `/media/${pngLogo}`);

    // Delete (asks first).
    await info.locator('a[data-action="delete-logo"]').click();
    const confirm = dialog(page, "logo-delete");
    await expect(confirm).toContainText("هل أنت متأكد من حذف اللوغو؟");
    await snap(page, "footer-logo-delete-dialog");
    await confirm.locator('button[data-action="confirm"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "logoDeleted");
    await expect(notice(page)).toHaveText("تم حذف اللوغو");
    expect((await one(`SELECT logo, introduction FROM footers`)).logo).toBeNull();
    expect(await stored(pngLogo)).toBe(404);
    const after = await api("GET", "settings/footer/index", undefined, "");
    expect((after.body?.data as Json[])[0]).toMatchObject({ logo: null, introduction: text });
    await expect(info.locator("[data-footer-logo]")).toHaveAttribute("data-footer-logo", "none");

    // The design's logo again, for the next screenshots.
    await page.locator("#footer-logo").setInputFiles(file("withu.svg", "image/svg+xml", LOGO_SVG));
    await page.waitForURL((url) => url.searchParams.get("notice") === "logo");
    await expect(info.locator('[data-footer-logo="set"] img')).toBeVisible();
    expect(String((await one(`SELECT logo FROM footers`)).logo)).toMatch(/\.svg$/);
    expect(csp).toEqual([]);
  });

  test("5. footer: social links add, edit with a new icon, delete", async ({ page }) => {
    const csp = watchCsp(page);
    const footerId = String((await one(`SELECT id FROM footers`)).id);
    await login(page, await newAdmin("five"), F);
    const social = page.locator("[data-footer-social]");
    await expect(social).toContainText("وسائل التواصل الاجتماعي");

    // Add: the banner dialog's frame with name, link and icon.
    await social.locator('a[data-action="add-social"]').click();
    const form = dialog(page, "social-form");
    await expect(form.locator("h2")).toHaveText("اضافة وسيلة تواصل");
    await form.locator('button[data-action="submit"]').click();
    await expect(form.locator("#social-name-error")).toHaveText("هذا الحقل مطلوب");
    await expect(form.locator("#social-url-error")).toHaveText("هذا الحقل مطلوب");
    await expect(form.locator("#social-icon-error")).toHaveText("الصورة مطلوبة");
    await form.locator("#social-name").fill("Facebook");
    await form.locator("#social-url").fill("https://facebook.com/withu");
    await form.locator("#social-icon").setInputFiles(file("facebook.png", "image/png", ICON_BLUE));
    await snap(page, "social-add-dialog");
    await form.locator('button[data-action="submit"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "socialAdded");
    await expect(notice(page)).toHaveText("تمت إضافة وسيلة التواصل");
    const facebook = await one(`SELECT * FROM social_media WHERE name = 'Facebook'`);
    expect(facebook).toMatchObject({ footer_id: footerId, url: "https://facebook.com/withu" });
    expect(String(facebook.icon)).toMatch(/^images\/SettingsSection\/Footer\/facebook_/);
    expect(await stored(facebook.icon)).toBe(200);

    // A second one, edited afterwards.
    await social.locator('a[data-action="add-social"]').click();
    await form.locator("#social-name").fill("Insta");
    await form.locator("#social-url").fill("https://instagram.test/old");
    await form.locator("#social-icon").setInputFiles(file("dark.png", "image/png", ICON_DARK));
    await form.locator('button[data-action="submit"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "socialAdded");
    const insta = await one(`SELECT * FROM social_media WHERE name = 'Insta'`);

    const row = page.locator(`[data-social-row="${insta.id}"]`);
    await row.locator('a[data-action="edit-social"]').click();
    const edit = dialog(page, "social-form");
    await expect(edit.locator("#social-name")).toHaveValue("Insta");
    await expect(edit.locator("#social-url")).toHaveValue("https://instagram.test/old");
    await expect(edit.locator("[data-image-preview] img")).toHaveAttribute("src", `/media/${insta.icon}`);
    await expect(edit).toContainText("تُحفظ التعديلات بعد التأكيد");
    // Removing the stored icon needs a new one.
    await edit.locator('button[data-action="remove-image"]').click();
    await edit.locator('button[data-action="submit"]').click();
    await expect(edit.locator("#social-icon-error")).toHaveText("الصورة مطلوبة");
    await edit.locator("#social-name").fill("instagram");
    await edit.locator("#social-url").fill("https://instagram.com/withu");
    await edit.locator("#social-icon").setInputFiles(file("instagram.png", "image/png", ICON_PINK));
    await snap(page, "social-edit-dialog");
    await edit.locator('button[data-action="submit"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "socialSaved");
    await expect(notice(page)).toHaveText("تم حفظ تعديلات وسيلة التواصل");
    const edited = await one(`SELECT * FROM social_media WHERE id = $1`, [insta.id]);
    expect(edited).toMatchObject({ name: "instagram", url: "https://instagram.com/withu" });
    expect(String(edited.icon)).toMatch(/instagram_/);
    expect(await stored(insta.icon)).toBe(404);
    expect(await stored(edited.icon)).toBe(200);

    // The public footer lists both, in order, with their names.
    const pub = await api("GET", "settings/footer/index", undefined, "");
    const links = ((pub.body?.data as Json[])[0]!.social_medias as Json[]).map((s) => [s.name, s.url]);
    expect(links).toEqual([
      ["Facebook", "https://facebook.com/withu"],
      ["instagram", "https://instagram.com/withu"],
    ]);
    await expect(social.locator("[data-social-name]")).toHaveText(["Facebook", "instagram"]);
    await snap(page, "footer-page");

    // Delete a third link (cancel, then confirm).
    const form3 = new FormData();
    form3.set("id", footerId);
    form3.set("social_media[0][operation]", "create");
    form3.set("social_media[0][name]", "X");
    form3.set("social_media[0][url]", "https://x.com/withu");
    form3.set("social_media[0][icon]", new Blob([new Uint8Array(ICON_DARK)], { type: "image/png" }), "x.png");
    expect((await api("POST", "admin/settings/footer/crud", form3)).status).toBe(200);
    const x = await one(`SELECT * FROM social_media WHERE name = 'X'`);
    await page.reload();
    const xRow = page.locator(`[data-social-row="${x.id}"]`);
    await xRow.locator('a[data-action="delete-social"]').click();
    const confirm = dialog(page, "social-delete");
    await expect(confirm).toContainText("هل أنت متأكد من حذف وسيلة التواصل؟");
    await expect(confirm).toContainText("لا يمكنك استعادة X بعد حذفها!");
    await snap(page, "social-delete-dialog");
    await confirm.locator('a[data-action="cancel"]').click();
    await expect(confirm).toHaveCount(0);
    expect(await rows(`SELECT id FROM social_media WHERE id = $1`, [x.id])).toHaveLength(1);
    await xRow.locator('a[data-action="delete-social"]').click();
    await dialog(page, "social-delete").locator('button[data-action="confirm"]').click();
    await page.waitForURL((url) => url.searchParams.get("notice") === "socialDeleted");
    await expect(notice(page)).toHaveText("تم حذف وسيلة التواصل");
    expect(await rows(`SELECT id FROM social_media WHERE id = $1`, [x.id])).toHaveLength(0);
    expect(await stored(x.icon)).toBe(404);
    await expect(social.locator("[data-social-row]")).toHaveCount(2);
    expect(csp).toEqual([]);
  });

  test("6. English and phone width", async ({ page }) => {
    const csp = watchCsp(page);
    await login(page, await newAdmin("six"), "/en/settings/banners");
    await expect(page.locator("h1")).toHaveText("Banners");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("[data-banners-showing]")).toHaveText("Showing 3 of 3 banners");
    await expect(page.locator('details[data-nav-parent="settings"] ul a')).toHaveText([
      "Banners",
      "Privacy policy",
      "Terms and conditions",
      "Contact us",
      "Footer",
    ]);
    await snap(page, "banners-en");
    await page.goto("/en/settings/footer");
    await expect(page.locator("[data-social-name]")).toHaveText(["Facebook", "instagram"]);
    await snap(page, "footer-en");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(B);
    await expect(bannerRows(page)).toHaveCount(3);
    await snap(page, "banners-phone");
    await page.locator('header button[aria-controls="admin-drawer"]').click();
    const drawer = page.locator("#admin-drawer");
    await expect(drawer.locator('details[data-nav-parent="settings"]')).toHaveAttribute("open", "");
    await snap(page, "banners-phone-menu");
    await drawer.locator('a[href="/ar/settings/footer"]').click();
    await page.waitForURL((url) => url.pathname === F);
    await snap(page, "footer-phone");
    expect(csp).toEqual([]);
  });
});
