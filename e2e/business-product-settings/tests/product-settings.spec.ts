import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business product settings pages against the real backend and web app, in Arabic:
 * 1. اعدادات المنتجات (hub): title, breadcrumb, the three cards in the design's order, the
 *    sidebar entry after المستودعات (current on the hub and its lists);
 * 2. الوحدات, الفئات, العلامات التجارية: back button and breadcrumb, empty list, add (checks
 *    of the required fields), search (name, short name / description, readable id, nothing,
 *    clear), columns, the ⋮ menu, edit, delete (cancel, then confirm a row a product still
 *    uses: the backend soft-deletes it and the product keeps it), another owner's rows never
 *    shown or editable;
 * 3. brands: image upload (a non-image refused), shown through /media; replace the image
 *    (the old file is gone); remove the image;
 * 4. English and phone width.
 * Every write is checked in the database (and the API where useful).
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const WEB = process.env.WEB_URL ?? "http://localhost:3000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
// One account per list: the API allows 60 calls a minute per account.
const HUB_PHONE = `05${STAMP}10`;
const UNITS_PHONE = `05${STAMP}11`;
const CATEGORIES_PHONE = `05${STAMP}22`;
const BRANDS_PHONE = `05${STAMP}33`;
const OTHER_PHONE = `05${STAMP}44`;
const EN_PHONE = `05${STAMP}55`;

// Solid-colour images big enough to be seen in the screenshots (96x96 and 128x64).
const RED_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAIAAABt+uBvAAAACXBIWXMAAAABAAAAAQBPJcTWAAAA2ElEQVR4nO3QQRHAIADAMMDYhGAOqVOw65M9EgW9zv2cwbd1O+DvDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFAwKBgUDAoGBYOCQcGgYFB4AQWZAfqNxDGlAAAAAElFTkSuQmCC",
  "base64",
);
const WIDE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAIAAAABACAIAAABdtOgoAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAjUlEQVR4nO3RMQ0AMAzAsHIZ9zHcPxg9YikAInnePVps1g/iAQDQDgCAdgAAtAMAoB0AAO0AAGgHAEA7AADaAQDQDgCAdgAAtAMAoB0AAO0AAGgHAEA7AADaAQDQDgCAdgAAtAMAoB0AAO0AAGgHAEA7AADaAQDQDgCAdgAAtAMAoB0AAO0AAGgHAEC7D9+BwzovQ5pOAAAAAElFTkSuQmCC",
  "base64",
);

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

/* ---------- page helpers ---------- */

let shot = 0;
async function snap(page: Page, name: string) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

const HUB = "/ar/business/inventory/products";
type Kind = "units" | "categories" | "brands";
const TABLE: Record<Kind, string> = {
  units: "product_units",
  categories: "product_categories",
  brands: "product_brands",
};
const listOf = (kind: Kind) => `${HUB}/${kind}`;
const tableRows = (page: Page) => page.locator("tbody tr[data-row]");
const rowOf = (page: Page, id: string) => page.locator(`tbody tr[data-row="${id}"]`);
const dialogOf = (page: Page, kind: Kind) => page.locator(`[data-dialog="${kind}-form"]`);
const deleteDialog = (page: Page) => page.locator('[data-dialog="delete"]');
const errorOf = (scope: Locator, kind: Kind, name: string) => scope.locator(`#${kind}-${name}-error`);
const pageCrumbs = (page: Page) => page.locator('main header nav[aria-label="مسار الصفحة"] li');
const sideLink = (page: Page, href: string) => page.locator(`aside a[href="${href}"]`).first();

async function login(page: Page, nextPath: string, phone: string) {
  // Since header-business-auth a business account without a profile gets the sign-up form first:
  // make the account (API login) and give it a name, so the code opens `nextPath` as before.
  await businessToken(phone);
  await db.query("UPDATE users SET username = $2 WHERE phone = $1", [`966${phone.slice(1)}`, `e2e ${phone}`]);
  await page.goto(`/ar/login/business?next=${encodeURIComponent(nextPath)}`);
  // The business sign-in of header-business-auth (B03-B04): phone, SMS, then the four code boxes (sent when full).
  await page.locator("#business-phone").fill(phone);
  await page.locator('[data-send="sms"]').click();
  await page.locator('input[name="code_1"]').click();
  await page.keyboard.type(OTP, { delay: 120 });
  await page.waitForURL((url) => url.pathname === nextPath);
  const token = await businessToken(phone);
  return { token, ownerId: subOf(token) };
}

async function openMenu(page: Page, id: string, action: "edit" | "delete") {
  await page.locator(`[data-dropdown="actions-${id}"] > summary`).click();
  await page.locator(`[data-dropdown="actions-${id}"] [data-action="${action}"]`).click();
}

async function search(page: Page, kind: Kind, text: string) {
  await page.locator(`#${kind}-search`).fill(text);
  await page.locator(`#${kind}-search`).press("Enter");
  await expect.poll(() => new URL(page.url()).searchParams.get("search")).toBe(text);
}

/** The list's own header: back button, title and "إعدادات المنتجات • …" (designs 00-02). */
async function expectListHeader(page: Page, title: string) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.locator('main [data-back="true"]')).toHaveAttribute("href", HUB);
  await expect(pageCrumbs(page)).toHaveText(["إعدادات المنتجات", "", title]);
  await expect(pageCrumbs(page).first().locator("a")).toHaveAttribute("href", HUB);
  // The sidebar keeps "اعدادات المنتجات" current on the lists, and the top bar names it.
  await expect(sideLink(page, HUB)).toHaveAttribute("aria-current", "page");
  await expect(sideLink(page, "/ar/business/inventory/warehouses")).not.toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.locator('nav[aria-label="مسار التنقل"] li[aria-current="page"]')).toHaveText(
    "اعدادات المنتجات",
  );
}

/** A product of the owner that uses the row (category, brand or unit). */
async function productUsing(ownerId: string, kind: Kind, id: string) {
  const column = { units: "product_unit_id", categories: "product_category_id", brands: "product_brand_id" }[kind];
  return one(
    `INSERT INTO products (id, user_id, name, code, ${column}, updated_at)
     VALUES (gen_random_uuid(), $1, 'حليب طازج', $2, $3, now()) RETURNING id`,
    [ownerId, `P-${kind}-${STAMP}`, id],
  );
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

test("hub: title, breadcrumb, the three cards and the sidebar entry", async ({ page }) => {
  await login(page, HUB, HUB_PHONE);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("اعدادات المنتجات");
  await expect(pageCrumbs(page)).toHaveText(["اعدادات المنتجات"]);
  const cards = page.locator("[data-hub-card]");
  await expect(cards).toHaveText(["الوحدات", "الفئات", "العلامات التجارية"]);
  await expect(cards.nth(0)).toHaveAttribute("href", `${HUB}/units`);
  await expect(cards.nth(1)).toHaveAttribute("href", `${HUB}/categories`);
  await expect(cards.nth(2)).toHaveAttribute("href", `${HUB}/brands`);

  // Sidebar: "المخزون" group open, "اعدادات المنتجات" right after "المستودعات", current.
  const group = page.locator('aside [data-nav-group="inventory"]');
  await expect(group).toHaveAttribute("open", "");
  // QA B18 (qa-batch-3) added «المنتجات» (the products list) between them.
  await expect(group.locator("a")).toHaveText(["المستودعات", "المنتجات", "اعدادات المنتجات"]);
  await expect(sideLink(page, HUB)).toHaveAttribute("aria-current", "page");
  // No entries for the pages without a design.
  await expect(page.locator("aside")).not.toContainText("الوثائق");
  await expect(page.locator("aside")).not.toContainText("معلومات شخصية");
  await snap(page, "design12-hub");

  // Each card opens its list; the back button returns to the hub.
  for (const [i, title] of ["الوحدات", "الفئات", "العلامات التجارية"].entries()) {
    await page.locator("[data-hub-card]").nth(i).click();
    await page.waitForURL(`**${HUB}/${["units", "categories", "brands"][i]}`);
    await expectListHeader(page, title);
    await page.locator('main [data-back="true"]').click();
    await page.waitForURL((url) => url.pathname === HUB);
  }
  // The breadcrumb's first crumb goes back too.
  await page.goto(`${HUB}/brands`);
  await pageCrumbs(page).first().locator("a").click();
  await page.waitForURL((url) => url.pathname === HUB);
});

/**
 * Add, search, columns, edit and delete of a unit or a category (the brand has its own test
 * with the image). `extra` is the second text field (units: the short name).
 */
async function crudScenario(
  page: Page,
  kind: "units" | "categories",
  phone: string,
  texts: {
    title: string;
    empty: string;
    add: string;
    addBody: string;
    edit: [string, string];
    del: [string, string];
    notices: [string, string, string];
    count: (n: number) => string;
  },
) {
  const extra = kind === "units";
  // Another owner's row: never listed, never editable.
  const otherToken = await businessToken(`${phone.slice(0, -1)}9`);
  const foreign = await api(
    "POST",
    `business/ERP/Inventory/${kind === "units" ? "productUnit" : "productCategory"}`,
    otherToken,
    extra ? { name: "وحدة مالك آخر", symbol: "zz" } : { name: "فئة مالك آخر" },
  );
  expect(foreign.status).toBe(201);
  const foreignId = String((foreign.body?.data as Json).id);

  const { ownerId } = await login(page, listOf(kind), phone);
  await expectListHeader(page, texts.title);
  await expect(page.locator(`[data-list="${kind}"] [data-state="empty"]`)).toContainText(texts.empty);
  await snap(page, `${kind}-empty`);

  // Add (designs 03 / 04): the required fields, then three rows.
  await page.locator(`[data-add="${kind}"]`).click();
  const dialog = dialogOf(page, kind);
  await expect(dialog.getByRole("heading", { name: texts.add })).toBeVisible();
  await expect(dialog).toContainText(texts.addBody);
  await expect(dialog.locator(`#${kind}-name`)).toHaveAttribute("placeholder", "الاسم");
  if (extra) await expect(dialog.locator("#units-symbol")).toHaveAttribute("placeholder", "الاسم المختصر");
  else await expect(dialog.locator("#categories-symbol")).toHaveCount(0);
  await snap(page, `${kind}-add-dialog`);
  await dialog.locator(`[data-save="${kind}"]`).click();
  await expect(errorOf(dialog, kind, "name")).toHaveText("هذا الحقل مطلوب.");
  if (extra) await expect(errorOf(dialog, kind, "symbol")).toHaveText("هذا الحقل مطلوب.");
  await snap(page, `${kind}-add-required`);
  expect((await rows(`SELECT id FROM ${TABLE[kind]} WHERE user_id = $1`, [ownerId])).length).toBe(0);

  const made: { name: string; symbol: string }[] = extra
    ? [
        { name: "أريكة", symbol: "sofa" },
        { name: "كرتون", symbol: "ctn" },
        { name: "قطعة", symbol: "pcs" },
      ]
    : [
        { name: "أثاث", symbol: "" },
        { name: "مشروبات", symbol: "" },
        { name: "منظفات", symbol: "" },
      ];
  for (const [i, row] of made.entries()) {
    if (i > 0) await page.locator(`[data-add="${kind}"]`).click();
    await dialogOf(page, kind).locator(`#${kind}-name`).fill(row.name);
    if (extra) await dialogOf(page, kind).locator("#units-symbol").fill(row.symbol);
    await dialogOf(page, kind).locator(`[data-save="${kind}"]`).click();
    await expect(page.locator('[data-notice="created"]')).toHaveText(texts.notices[0]);
    await expect(dialogOf(page, kind)).toHaveCount(0);
  }
  const saved = await rows(
    `SELECT id, unique_id, name, ${extra ? "symbol" : "NULL AS symbol"}, user_id, deleted_at FROM ${TABLE[kind]} WHERE user_id = $1 ORDER BY created_at`,
    [ownerId],
  );
  expect(saved.map((r) => [r.name, r.symbol ?? "", r.deleted_at])).toEqual(
    made.map((r) => [r.name, r.symbol, null]),
  );
  const ids = saved.map((r) => String(r.id));
  await expect(tableRows(page)).toHaveCount(3);
  // Newest first, like the backend.
  await expect(tableRows(page).first()).toContainText(made[2]!.name);
  for (const [i, r] of saved.entries()) {
    const row = rowOf(page, ids[i]!);
    await expect(row.locator('[data-cell="number"]')).toHaveText(`#${r.unique_id}`);
    await expect(row.locator('[data-cell="name"]')).toHaveText(made[i]!.name);
    if (extra) await expect(row.locator('[data-cell="symbol"]')).toHaveText(made[i]!.symbol);
  }
  await expect(page.locator("body")).not.toContainText(extra ? "وحدة مالك آخر" : "فئة مالك آخر");
  await expect(page.locator(`[data-list="${kind}"] [data-list-total]`)).toHaveText(texts.count(3));
  await expect(page.locator("[data-shown-count]")).toContainText("عرض 3 من أصل 3");
  await snap(page, `design0${extra ? 0 : 1}-${kind}-list`);

  // Search: name, short name, readable id; nothing; clear.
  await search(page, kind, made[1]!.name.slice(0, 3));
  await expect(tableRows(page)).toHaveCount(1);
  await expect(rowOf(page, ids[1]!)).toBeVisible();
  await snap(page, `${kind}-search`);
  if (extra) {
    await search(page, kind, "PCS");
    await expect(tableRows(page)).toHaveCount(1);
    await expect(rowOf(page, ids[2]!)).toBeVisible();
  }
  await search(page, kind, `#${saved[0]!.unique_id}`);
  await expect(tableRows(page)).toHaveCount(1);
  await expect(rowOf(page, ids[0]!)).toBeVisible();
  await search(page, kind, "لا يوجد");
  await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد نتائج مطابقة للبحث");
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(tableRows(page)).toHaveCount(3);
  await expect(page.locator(`#${kind}-search`)).toHaveValue("");

  // Columns: hide one, then show it again; at least one stays.
  const column = extra ? "symbol" : "number";
  await page.locator('[data-dropdown="columns"] > summary').click();
  await expect(page.locator("[data-column] > span.whitespace-nowrap")).toHaveText(
    extra ? ["المعرف", "الاسم", "الاسم المختصر"] : ["المعرف", "الاسم"],
  );
  await snap(page, `${kind}-columns-menu`);
  await page.locator(`[data-column="${column}"]`).click();
  await expect(page).toHaveURL(new RegExp(`hide=${column}`));
  await expect(page.locator(`th[data-col="${column}"]`)).toHaveCount(0);
  await expect(page.locator(`td[data-cell="${column}"]`)).toHaveCount(0);
  await snap(page, `${kind}-column-hidden`);
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator(`[data-column="${column}"]`).click();
  await expect(page.locator(`th[data-col="${column}"]`)).toHaveCount(1);

  // Row menu and edit (designs 06 / 07).
  await page.locator(`[data-dropdown="actions-${ids[0]}"] > summary`).click();
  await expect(page.locator(`[data-dropdown="actions-${ids[0]}"] [data-action]`)).toHaveText([
    "تعديل",
    "حذف",
  ]);
  await snap(page, `${kind}-row-menu`);
  await page.locator(`[data-dropdown="actions-${ids[0]}"] [data-action="edit"]`).click();
  const edit = dialogOf(page, kind);
  await expect(edit.getByRole("heading", { name: texts.edit[0] })).toBeVisible();
  await expect(edit).toContainText(texts.edit[1]);
  await expect(edit.locator(`#${kind}-name`)).toHaveValue(made[0]!.name);
  if (extra) await expect(edit.locator("#units-symbol")).toHaveValue(made[0]!.symbol);
  await snap(page, `design0${extra ? 6 : 7}-${kind}-edit`);
  await edit.locator(`#${kind}-name`).fill("");
  await edit.locator(`[data-save="${kind}"]`).click();
  await expect(errorOf(edit, kind, "name")).toHaveText("هذا الحقل مطلوب.");
  const renamed = extra ? "أريكة كبيرة" : "أثاث منزلي";
  await edit.locator(`#${kind}-name`).fill(renamed);
  if (extra) await edit.locator("#units-symbol").fill("sofa-l");
  await edit.locator(`[data-save="${kind}"]`).click();
  await expect(page.locator('[data-notice="updated"]')).toHaveText(texts.notices[1]);
  const updated = await one(
    `SELECT name, ${extra ? "symbol" : "NULL AS symbol"} FROM ${TABLE[kind]} WHERE id = $1`,
    [ids[0]],
  );
  expect(updated).toEqual({ name: renamed, symbol: extra ? "sofa-l" : null });
  await expect(rowOf(page, ids[0]!).locator('[data-cell="name"]')).toHaveText(renamed);

  // Another owner's row: the edit dialog says it is not found.
  await page.goto(`${listOf(kind)}?edit=${foreignId}`);
  await expect(dialogOf(page, kind).locator('[data-form-error="true"]')).toHaveText(
    "لم يتم العثور على السجل. ربما حُذف.",
  );
  await expect(dialogOf(page, kind).locator("form")).toHaveCount(0);
  await page.goto(listOf(kind));

  // Delete (designs 09 / 10): cancel, then confirm a row that a product still uses.
  const product = await productUsing(ownerId, kind, ids[1]!);
  await openMenu(page, ids[1]!, "delete");
  await expect(deleteDialog(page).getByRole("heading")).toHaveText(texts.del[0]);
  await expect(deleteDialog(page)).toContainText(texts.del[1]);
  await snap(page, `design${extra ? "09" : "10"}-${kind}-delete`);
  await page.locator(`#${kind}-delete-cancel`).click();
  await expect(deleteDialog(page)).toHaveCount(0);
  await expect(rowOf(page, ids[1]!)).toBeVisible();
  await openMenu(page, ids[1]!, "delete");
  await deleteDialog(page).locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toHaveText(texts.notices[2]);
  await expect(rowOf(page, ids[1]!)).toHaveCount(0);
  await expect(tableRows(page)).toHaveCount(2);
  const gone = await one(`SELECT deleted_at FROM ${TABLE[kind]} WHERE id = $1`, [ids[1]]);
  expect(gone.deleted_at).not.toBeNull();
  // The backend does not block it: the product keeps the (deleted) row.
  const column2 = { units: "product_unit_id", categories: "product_category_id" }[kind];
  const kept = await one(`SELECT ${column2} AS ref, deleted_at FROM products WHERE id = $1`, [product.id]);
  expect(kept).toEqual({ ref: ids[1], deleted_at: null });
  // The other owner's row is untouched.
  expect((await one(`SELECT deleted_at FROM ${TABLE[kind]} WHERE id = $1`, [foreignId])).deleted_at).toBeNull();
  await snap(page, `${kind}-after-delete`);
}

test("units: add, search, columns, edit, delete", async ({ page }) => {
  await crudScenario(page, "units", UNITS_PHONE, {
    title: "الوحدات",
    empty: "لا توجد وحدات بعد",
    add: "اضافة وحدة",
    addBody: "يرجى تعبئة المعلومات التالية لإضافة وحدة إلى النظام.",
    edit: ["تعديل وحدة", "تعديل بيانات الوحدة"],
    del: ["هل أنت متأكد من حذف الوحدة؟", "لا يمكنك استعادة الوحدة بعد حذفها!"],
    notices: ["تمت إضافة الوحدة.", "تم حفظ تعديلات الوحدة.", "تم حذف الوحدة."],
    count: (n) => `${n} وحدات`,
  });
});

test("categories: add, search, columns, edit, delete", async ({ page }) => {
  await crudScenario(page, "categories", CATEGORIES_PHONE, {
    title: "الفئات",
    empty: "لا توجد فئات بعد",
    add: "اضافة فئة",
    addBody: "يرجى تعبئة المعلومات التالية لإضافة فئة إلى النظام.",
    edit: ["تعديل فئة", "تعديل بيانات الفئة"],
    del: ["هل أنت متأكد من حذف فئة؟", "لا يمكنك استعادة فئة بعد حذفها!"],
    notices: ["تمت إضافة الفئة.", "تم حفظ تعديلات الفئة.", "تم حذف الفئة."],
    count: (n) => `${n} فئات`,
  });
});

test("brands: add with an image, search, columns, replace and remove the image, delete", async ({
  page,
}) => {
  const kind = "brands" as const;
  const otherToken = await businessToken(OTHER_PHONE);
  const foreign = await api("POST", "business/ERP/Inventory/productBrand", otherToken, {
    name: "علامة مالك آخر",
    description: "لا تظهر",
  });
  expect(foreign.status).toBe(201);
  const foreignId = String((foreign.body?.data as Json).id);

  const { ownerId, token } = await login(page, listOf(kind), BRANDS_PHONE);
  await expectListHeader(page, "العلامات التجارية");
  await expect(page.locator('[data-list="brands"] [data-state="empty"]')).toContainText(
    "لا توجد علامات تجارية بعد",
  );

  // Add (design 05): name and description are required; a non-image is refused.
  await page.locator('[data-add="brands"]').click();
  const dialog = dialogOf(page, kind);
  await expect(dialog.getByRole("heading", { name: "اضافة علامة تجارية" })).toBeVisible();
  await expect(dialog).toContainText("يرجى تعبئة المعلومات التالية لإضافة علامة تجارية إلى النظام.");
  await expect(dialog.locator("#brands-description")).toHaveAttribute("placeholder", "ادخل الوصف");
  await expect(dialog.locator('[data-image-zone="empty"]')).toContainText("اختر الملف من جهازك");
  await expect(dialog.locator("[data-image-browse]")).toHaveText("استعراض الملفات");
  await snap(page, "design05-brands-add-dialog");
  await dialog.locator('[data-save="brands"]').click();
  await expect(errorOf(dialog, kind, "name")).toHaveText("هذا الحقل مطلوب.");
  await expect(errorOf(dialog, kind, "description")).toHaveText("هذا الحقل مطلوب.");
  await dialog.locator("#brands-image").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("plain text"),
  });
  await expect(dialog.locator("#brands-image-error")).toHaveText("اختر صورة JPG أو PNG أو WebP.");
  await snap(page, "brands-add-checks");
  await dialog.locator("#brands-name").fill("الماركة العالمية");
  await dialog.locator("#brands-description").fill("أثاث فاخر من الرياض");
  await dialog.locator("#brands-image").setInputFiles({ name: "red.png", mimeType: "image/png", buffer: RED_PNG });
  await expect(dialog.locator("#brands-image-error")).toHaveCount(0);
  await expect(dialog.locator('[data-brand-preview="new"]')).toBeVisible();
  await snap(page, "brands-add-picked-image");
  await dialog.locator('[data-save="brands"]').click();
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة العلامة التجارية.");
  const first = await one(
    `SELECT id, unique_id, name, description, image, deleted_at FROM product_brands WHERE user_id = $1`,
    [ownerId],
  );
  expect(first).toMatchObject({ name: "الماركة العالمية", description: "أثاث فاخر من الرياض", deleted_at: null });
  const firstImage = String(first.image);
  expect(firstImage).toMatch(/^images\/ERP\/Warehouse\/ProductBrand\/red_\d{14}_.+\.png$/);
  const firstId = String(first.id);
  const img = rowOf(page, firstId).locator('img[data-brand-image="true"]');
  await expect(img).toHaveAttribute("src", `/media/${firstImage}`);
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

  // Two more brands: one without an image (it shows the placeholder).
  for (const [name, description] of [
    ["نادك", "ألبان طازجة"],
    ["المراعي", "حليب وعصائر"],
  ]) {
    await page.locator('[data-add="brands"]').click();
    await dialogOf(page, kind).locator("#brands-name").fill(name!);
    await dialogOf(page, kind).locator("#brands-description").fill(description!);
    if (name === "المراعي") {
      await dialogOf(page, kind)
        .locator("#brands-image")
        .setInputFiles({ name: "wide.png", mimeType: "image/png", buffer: WIDE_PNG });
    }
    await dialogOf(page, kind).locator('[data-save="brands"]').click();
    await expect(page.locator('[data-notice="created"]')).toBeVisible();
  }
  const all = await rows(
    `SELECT id, unique_id, name, image FROM product_brands WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at`,
    [ownerId],
  );
  expect(all.map((r) => r.name)).toEqual(["الماركة العالمية", "نادك", "المراعي"]);
  expect(all[1]!.image).toBeNull();
  const [, nadecId, almaraiId] = all.map((r) => String(r.id));
  await expect(tableRows(page)).toHaveCount(3);
  await expect(rowOf(page, nadecId!).locator('[data-brand-image="none"]')).toBeVisible();
  await expect(rowOf(page, firstId).locator('[data-cell="description"]')).toHaveText("أثاث فاخر من الرياض");
  await expect(page.locator('[data-list="brands"] [data-list-total]')).toHaveText("3 علامات تجارية");
  await expect(page.locator("[data-shown-count]")).toHaveText("عرض 3 من أصل 3 علامات تجارية");
  await expect(page.locator("body")).not.toContainText("علامة مالك آخر");
  await snap(page, "design02-brands-list");

  // Search: name, description, readable id (the API answers the same rows); nothing; clear.
  await search(page, kind, "ناد");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(rowOf(page, nadecId!)).toBeVisible();
  await search(page, kind, "عصائر");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(rowOf(page, almaraiId!)).toBeVisible();
  await snap(page, "brands-search-description");
  const viaApi = await api(
    "GET",
    `business/ERP/Inventory/productBrand?search=${encodeURIComponent("عصائر")}&per_page=10`,
    token,
  );
  expect((viaApi.body?.data as { data: Json[] }).data.map((r) => r.id)).toEqual([almaraiId]);
  await search(page, kind, `#${all[0]!.unique_id}`);
  await expect(tableRows(page)).toHaveCount(1);
  await expect(rowOf(page, firstId)).toBeVisible();
  await search(page, kind, "علامة مالك آخر");
  await expect(page.locator('[data-state="empty"]')).toContainText("لا توجد نتائج مطابقة للبحث");
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(tableRows(page)).toHaveCount(3);
  await expect(page.locator(`#${kind}-search`)).toHaveValue("");

  // Columns: hide the image and the description, then show them again.
  await page.locator('[data-dropdown="columns"] > summary').click();
  await expect(page.locator("[data-column] > span.whitespace-nowrap")).toHaveText(["المعرف", "صورة", "الاسم", "الوصف"]);
  await page.locator('[data-column="image"]').click();
  await expect(page).toHaveURL(/hide=image/);
  await page.locator('[data-dropdown="columns"] > summary').click();
  await page.locator('[data-column="description"]').click();
  await expect(page).toHaveURL(/hide=image%2Cdescription|hide=image,description/);
  await expect(page.locator('th[data-col="image"]')).toHaveCount(0);
  await expect(page.locator('th[data-col="description"]')).toHaveCount(0);
  await expect(page.locator("[data-brand-image]")).toHaveCount(0);
  await snap(page, "brands-columns-hidden");
  for (const column of ["image", "description"]) {
    await page.locator('[data-dropdown="columns"] > summary').click();
    await page.locator(`[data-column="${column}"]`).click();
  }
  await expect(page.locator('th[data-col="image"]')).toHaveCount(1);
  await expect(page.locator('th[data-col="description"]')).toHaveCount(1);

  // Edit (design 08): the saved image with change and remove; replace it.
  await openMenu(page, firstId, "edit");
  const edit = dialogOf(page, kind);
  await expect(edit.getByRole("heading", { name: "تعديل علامة تجارية" })).toBeVisible();
  await expect(edit).toContainText("تعديل بيانات العلامة التجارية");
  await expect(edit.locator("#brands-name")).toHaveValue("الماركة العالمية");
  await expect(edit.locator("#brands-description")).toHaveValue("أثاث فاخر من الرياض");
  await expect(edit.locator('[data-brand-preview="saved"]')).toHaveAttribute("src", `/media/${firstImage}`);
  await expect(edit.locator("[data-image-change]")).toBeVisible();
  await expect(edit.locator("[data-image-remove]")).toBeVisible();
  await snap(page, "design08-brands-edit");
  await edit.locator("#brands-image").setInputFiles({ name: "wide.png", mimeType: "image/png", buffer: WIDE_PNG });
  await expect(edit.locator('[data-brand-preview="new"]')).toBeVisible();
  await edit.locator("#brands-name").fill("الماركة العالمية الجديدة");
  await snap(page, "brands-edit-replaced-image");
  await edit.locator('[data-save="brands"]').click();
  await expect(page.locator('[data-notice="updated"]')).toHaveText("تم حفظ تعديلات العلامة التجارية.");
  const replaced = await one(`SELECT name, description, image FROM product_brands WHERE id = $1`, [firstId]);
  expect(replaced).toMatchObject({ name: "الماركة العالمية الجديدة", description: "أثاث فاخر من الرياض" });
  const secondImage = String(replaced.image);
  expect(secondImage).toMatch(/^images\/ERP\/Warehouse\/ProductBrand\/wide_\d{14}_.+\.png$/);
  expect(secondImage).not.toBe(firstImage);
  // The old file is gone from the storage; the new one is served.
  expect((await fetch(`${API}/uploads/${firstImage}`)).status).toBe(404);
  const media = await fetch(`${WEB}/media/${secondImage}`);
  expect(media.status).toBe(200);
  expect(media.headers.get("content-type")).toContain("image/png");
  const newImg = rowOf(page, firstId).locator('img[data-brand-image="true"]');
  await expect(newImg).toHaveAttribute("src", `/media/${secondImage}`);
  await expect.poll(() => newImg.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await snap(page, "brands-after-replace");

  // Remove the image (the trash on the image): the brand has none any more.
  await openMenu(page, firstId, "edit");
  await dialogOf(page, kind).locator("[data-image-remove]").click();
  await expect(dialogOf(page, kind).locator('[data-image-zone="empty"]')).toBeVisible();
  await snap(page, "brands-edit-image-removed");
  await dialogOf(page, kind).locator('[data-save="brands"]').click();
  await expect(page.locator('[data-notice="updated"]')).toBeVisible();
  expect((await one(`SELECT image FROM product_brands WHERE id = $1`, [firstId])).image).toBeNull();
  expect((await fetch(`${API}/uploads/${secondImage}`)).status).toBe(404);
  await expect(rowOf(page, firstId).locator('[data-brand-image="none"]')).toBeVisible();

  // Another owner's brand: not found in the edit dialog.
  await page.goto(`${listOf(kind)}?edit=${foreignId}`);
  await expect(dialogOf(page, kind).locator('[data-form-error="true"]')).toHaveText(
    "لم يتم العثور على السجل. ربما حُذف.",
  );
  await page.goto(listOf(kind));

  // Delete (design 11) a brand a product uses: cancel, then confirm.
  const almaraiImage = String((await one(`SELECT image FROM product_brands WHERE id = $1`, [almaraiId])).image);
  const product = await productUsing(ownerId, kind, almaraiId!);
  await openMenu(page, almaraiId!, "delete");
  await expect(deleteDialog(page).getByRole("heading")).toHaveText("هل أنت متأكد من حذف العلامة التجارية؟");
  await expect(deleteDialog(page)).toContainText("لا يمكنك استعادة العلامة التجارية بعد حذفها!");
  await snap(page, "design11-brands-delete");
  await page.locator("#brands-delete-cancel").click();
  await expect(rowOf(page, almaraiId!)).toBeVisible();
  await openMenu(page, almaraiId!, "delete");
  await deleteDialog(page).locator("[data-confirm-delete]").click();
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف العلامة التجارية.");
  await expect(rowOf(page, almaraiId!)).toHaveCount(0);
  expect((await one(`SELECT deleted_at FROM product_brands WHERE id = $1`, [almaraiId])).deleted_at).not.toBeNull();
  expect(await one(`SELECT product_brand_id AS ref FROM products WHERE id = $1`, [product.id])).toEqual({
    ref: almaraiId,
  });
  // The backend deletes a deleted brand's image file.
  expect((await fetch(`${API}/uploads/${almaraiImage}`)).status).toBe(404);
  expect((await one(`SELECT deleted_at FROM product_brands WHERE id = $1`, [foreignId])).deleted_at).toBeNull();
  await snap(page, "brands-after-delete");
});

test("English and phone width", async ({ page }) => {
  const { ownerId } = await login(page, `${HUB}/units`, EN_PHONE);
  await db.query(
    `INSERT INTO product_units (id, user_id, name, symbol, updated_at) VALUES (gen_random_uuid(), $1, 'Box', 'bx', now())`,
    [ownerId],
  );
  await page.goto("/en/business/inventory/products/units");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Units");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("th[data-col]")).toHaveText(["ID", "Name", "Short name"]);
  await expect(tableRows(page)).toHaveCount(1);
  await snap(page, "en-units");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HUB);
  await expect(page.locator("[data-hub-card]")).toHaveCount(3);
  await snap(page, "phone-hub");
  await page.goto(`${HUB}/units?add=1`);
  await expect(dialogOf(page, "units")).toBeVisible();
  await snap(page, "phone-units-add");
});
