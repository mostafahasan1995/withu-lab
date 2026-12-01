import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business "Contracts" pages (العقود) against the real backend and web app, in Arabic:
 * 1. empty list -> add a contract with every editor tool (block style, undo/redo, bold, italic,
 *    underline, strike, code, quote, lists, indent/outdent, 4 alignments, super/subscript, text
 *    colour, highlight, clear), the reset button and the field errors; the saved row is read
 *    back from the database and the API;
 * 2. the list with 12 contracts: pages, status tabs, number search, sort, columns, the status
 *    switch, edit (with "undo changes"), delete (cancel, then confirm), and another owner's
 *    contract never shown or editable;
 * 3. phone width and English.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}11`;
const OTHER_PHONE = `05${STAMP}22`;
const NAME = `عقد إيجار شقة ${STAMP}`;
const DESCRIPTION = "عقد سكني سنوي للاختبار";
const OTHER_NAME = `عقد مالك آخر ${STAMP}`;

let db: Client;
let token = "";
let ownerId = "";
let contractId = "";
let contractNumber = "";
let otherContractId = "";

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

/** A business account's token through the API (OTP login). */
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

/* ---------- page helpers ---------- */

let shot = 0;
async function snap(page: Page, name: string) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

const editor = (page: Page) => page.locator("[data-contract-editor]");
const tool = (page: Page, name: string) => page.locator(`[data-tool="${name}"]`);
const tableRows = (page: Page) => page.locator("tbody tr[data-contract]");

/** Selects the first occurrence of `from` .. the end of `to` (default: `from` itself) in the editor. */
async function select(page: Page, from: string, to = from) {
  await page.evaluate(
    ([a, b]) => {
      const root = document.querySelector<HTMLElement>("[data-contract-editor]");
      if (!root) throw new Error("no editor");
      root.focus();
      const find = (text: string) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const at = (node.textContent ?? "").indexOf(text);
          if (at >= 0) return { node, at };
        }
        throw new Error(`text not found: ${text}`);
      };
      const start = find(a);
      const end = find(b);
      const range = document.createRange();
      range.setStart(start.node, start.at);
      range.setEnd(end.node, end.at + b.length);
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    },
    [from, to],
  );
  // `selectionchange` is async: let the editor store the range.
  await page.waitForTimeout(150);
}

const editorHtml = (page: Page) => editor(page).evaluate((el) => el.innerHTML);

async function login(page: Page, nextPath: string) {
  await page.goto(`/ar/login?next=${encodeURIComponent(nextPath)}`);
  await page.getByLabel("حساب أعمال").check();
  await page.locator("#phone").fill(PHONE);
  await page.getByRole("button", { name: "أرسل الرمز" }).click();
  await page.locator("#code").fill(OTP);
  await page.getByRole("button", { name: "تحقق ودخول" }).click();
  await page.waitForURL((url) => url.pathname === nextPath);
  token = await businessToken(PHONE);
  ownerId = subOf(token);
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

test("adds a contract with every editor tool and saves it", async ({ page }) => {
  await login(page, "/ar/business/contracts");

  // Sidebar entry and the empty list.
  const navLink = page.getByRole("navigation", { name: "قائمة مساحة المالك" }).getByRole("link", {
    name: "العقود",
  });
  await expect(navLink).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: "العقود" })).toBeVisible();
  await expect(page.getByText("لا توجد عقود بعد.")).toBeVisible();
  await snap(page, "list-empty");

  await page.getByRole("link", { name: "إضافة عقد" }).first().click();
  await page.waitForURL("**/ar/business/contracts/new");
  await expect(page.getByRole("heading", { level: 1, name: "إضافة عقد" })).toBeVisible();
  await expect(page.locator("[data-contract-words]")).toHaveText("0 كلمة");
  await expect(page.locator("[data-contract-chars]")).toHaveText("0 حرف");
  await snap(page, "add-empty");

  // Saving empty: every field says it is required.
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.locator('[data-form-error="invalid"]')).toBeVisible();
  await expect(page.locator("[data-field-error]")).toHaveCount(3);
  await snap(page, "add-required");

  // "Reset" empties the fields and the text.
  await page.getByLabel("الاسم", { exact: true }).fill("مؤقت");
  await editor(page).click();
  await page.keyboard.type("نص مؤقت");
  await expect(page.locator("[data-contract-words]")).toHaveText("كلمتان");
  await page.getByRole("button", { name: "إعادة تهيئة" }).click();
  await expect(page.getByLabel("الاسم", { exact: true })).toHaveValue("");
  await expect(editor(page)).toHaveText("");
  await expect(page.locator("[data-contract-words]")).toHaveText("0 كلمة");
  // Still empty after the reset: the three errors stay.
  await expect(page.locator("[data-field-error]")).toHaveCount(3);

  // Each error goes as soon as its field is valid; the banner when none is left.
  const banner = page.locator('[data-form-error="invalid"]');
  await page.getByLabel("الاسم", { exact: true }).fill(NAME);
  await expect(page.locator("[data-field-error]")).toHaveCount(2);
  await expect(page.locator("#contract-name-error")).toHaveCount(0);
  await expect(banner).toBeVisible();
  await page.getByLabel("الوصف", { exact: true }).fill(DESCRIPTION);
  await expect(page.locator("[data-field-error]")).toHaveCount(1);
  await expect(page.locator("#contract-content-error")).toBeVisible();

  // The text, one paragraph per tool.
  const lines = [
    "عنوان العقد",
    "نص عريض",
    "نص مائل",
    "نص مسطر",
    "نص يتوسطه خط",
    "نص ملون",
    "نص مظلل",
    "نص مرتفع",
    "نص منخفض",
    "اقتباس مهم",
    "كود 123",
    "البند الأول",
    "البند الثاني",
    "نقطة أولى",
    "نقطة ثانية",
    "نص للمسح",
  ];
  await editor(page).click();
  for (const [i, line] of lines.entries()) {
    if (i > 0) await page.keyboard.press("Enter");
    await page.keyboard.type(line);
  }
  await expect(page.locator("[data-field-error]")).toHaveCount(0);
  await expect(banner).toHaveCount(0);
  await expect(page.getByLabel("الاسم", { exact: true })).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );
  const words = lines.join(" ").split(" ").length;
  await expect(page.locator("[data-contract-words]")).toContainText(String(words));

  await select(page, "عنوان العقد");
  await tool(page, "block").selectOption("h2");
  await select(page, "عنوان العقد");
  await tool(page, "align-center").click();

  await select(page, "نص عريض");
  await tool(page, "bold").click();
  await expect(tool(page, "bold")).toHaveAttribute("aria-pressed", "true");
  expect(await editorHtml(page)).toMatch(/<b>نص عريض<\/b>/);
  // Undo / redo the bold.
  await tool(page, "undo").click();
  expect(await editorHtml(page)).not.toMatch(/<b>نص عريض<\/b>/);
  await tool(page, "redo").click();
  expect(await editorHtml(page)).toMatch(/<b>نص عريض<\/b>/);

  await select(page, "نص مائل");
  await tool(page, "italic").click();
  await select(page, "نص مائل");
  await tool(page, "align-right").click();
  await select(page, "نص مسطر");
  await tool(page, "underline").click();
  await select(page, "نص مسطر");
  await tool(page, "align-left").click();
  await select(page, "نص يتوسطه خط");
  await tool(page, "strike").click();
  await select(page, "نص ملون");
  await tool(page, "color").fill("#aa0000");
  await select(page, "نص مظلل");
  await tool(page, "highlight").click();
  await select(page, "نص مرتفع");
  await tool(page, "superscript").click();
  await select(page, "نص منخفض");
  await tool(page, "subscript").click();
  await select(page, "اقتباس مهم");
  await tool(page, "quote").click();
  await select(page, "اقتباس مهم");
  await tool(page, "align-justify").click();
  await select(page, "كود 123");
  await tool(page, "code").click();
  await select(page, "البند الأول", "البند الثاني");
  await tool(page, "numbers").click();
  await select(page, "نقطة أولى", "نقطة ثانية");
  await tool(page, "bullets").click();
  // Indent the second bullet (a nested list), then outdent it again.
  await select(page, "نقطة ثانية");
  await tool(page, "indent").click();
  expect(await editorHtml(page)).toMatch(/<ul>[\s\S]*<ul>[\s\S]*نقطة ثانية/);
  await select(page, "نقطة ثانية");
  await tool(page, "outdent").click();
  expect(await editorHtml(page)).not.toMatch(/<ul>[\s\S]*<ul>/);
  // Bold + italic, then "clear formatting".
  await select(page, "نص للمسح");
  await tool(page, "bold").click();
  await tool(page, "italic").click();
  expect(await editorHtml(page)).toMatch(/<(b|i)>(<(b|i)>)?نص للمسح/);
  await select(page, "نص للمسح");
  await tool(page, "clear").click();
  expect(await editorHtml(page)).toMatch(/<p>نص للمسح<\/p>/);

  await snap(page, "add-filled");
  await page.getByRole("button", { name: "حفظ" }).click();
  await page.waitForURL("**/ar/business/contracts?notice=created");
  await expect(page.locator('[data-notice="created"]')).toHaveText("تمت إضافة العقد.");

  // The saved row: the owner's, active, every format kept as tags, no style="".
  const saved = await one(
    "SELECT id, unique_id, name, description, active, content, user_id FROM contracts WHERE user_id = $1",
    [ownerId],
  );
  contractId = String(saved.id);
  contractNumber = String(saved.unique_id);
  expect(saved).toMatchObject({ name: NAME, description: DESCRIPTION, active: true });
  const content = String(saved.content);
  for (const pattern of [
    /<h2 align="center">عنوان العقد<\/h2>/,
    /<strong>نص عريض<\/strong>/,
    /<p align="right"><em>نص مائل<\/em><\/p>/,
    /<p align="left"><u>نص مسطر<\/u><\/p>/,
    /<s>نص يتوسطه خط<\/s>/,
    /<font color="#aa0000">نص ملون<\/font>/,
    /<mark>نص مظلل<\/mark>/,
    /<sup>نص مرتفع<\/sup>/,
    /<sub>نص منخفض<\/sub>/,
    /<blockquote[^>]*align="justify"[^>]*>(<p[^>]*>)?اقتباس مهم|<blockquote>(<p align="justify">)اقتباس مهم/,
    /<pre>كود 123<\/pre>/,
    /<ol><li>البند الأول<\/li><li>البند الثاني<\/li><\/ol>/,
    /<ul><li>نقطة أولى<\/li><li>نقطة ثانية<\/li><\/ul>/,
    /<p>نص للمسح<\/p>/,
  ]) {
    expect(content, String(pattern)).toMatch(pattern);
  }
  expect(content).not.toMatch(/style=|<span|<script|on\w+=/);
  const read = await api("GET", `business/contract/${contractId}`);
  expect(read.status).toBe(200);
  expect(read.body?.data).toMatchObject({ id: contractId, name: NAME, active: true, content });

  const row = tableRows(page).first();
  await expect(row).toContainText(`#${contractNumber}`);
  await expect(row).toContainText(NAME);
  await expect(row).toContainText(DESCRIPTION);
  await expect(row.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  await snap(page, "list-created");
});

test("lists, filters, toggles, edits and deletes the owner's contracts", async ({ page }) => {
  await login(page, "/ar/business/contracts");

  // 11 more contracts of this owner (6 inactive), created one minute apart after the first one,
  // so the numbers and the creation times go up together (#1 oldest, #12 newest).
  const firstAt = String(
    (await one("SELECT created_at::text AS at FROM contracts WHERE id = $1", [contractId])).at,
  );
  for (let i = 1; i <= 11; i += 1) {
    await db.query(
      `INSERT INTO contracts (id, name, description, active, content, user_id, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::timestamp + ($7 || ' minutes')::interval, now())`,
      [
        `عقد رقم ${i}`,
        "شقة سكنية",
        i % 2 === 0,
        `<p>بنود العقد ${i}</p>`,
        ownerId,
        firstAt,
        String(i),
      ],
    );
  }
  // Another owner's contract (through the API with that owner's token).
  const otherToken = await businessToken(OTHER_PHONE);
  const created = await api(
    "POST",
    "business/contract/add",
    { name: OTHER_NAME, description: "x", content: "<p>y</p>", active: true },
    otherToken,
  );
  expect(created.status).toBe(201);
  otherContractId = String((created.body?.data as Json).id);
  expect((await api("GET", `business/contract/${otherContractId}`)).status).toBe(404);

  const total = Number(
    (await one("SELECT count(*) AS n FROM contracts WHERE user_id = $1", [ownerId])).n,
  );
  expect(total).toBe(12);
  const activeCount = Number(
    (await one("SELECT count(*) AS n FROM contracts WHERE user_id = $1 AND active", [ownerId])).n,
  );

  const numbers = (
    await rows("SELECT unique_id FROM contracts WHERE user_id = $1 ORDER BY created_at DESC", [
      ownerId,
    ])
  ).map((r) => String(r.unique_id));

  // Pages: 10 + 2, newest first (#12 .. #3, then #2, #1), the other owner's contract nowhere.
  await page.goto("/ar/business/contracts");
  await expect(tableRows(page)).toHaveCount(10);
  const shownNumbers = await tableRows(page).locator("td:first-child").allInnerTexts();
  expect(shownNumbers.map((n) => n.trim())).toEqual(numbers.slice(0, 10).map((n) => `#${n}`));
  await expect(page.locator("[data-contracts-total]")).toHaveText("12 عقداً");
  await expect(page.locator("[data-contracts-shown]")).toHaveText("عرض 10 من أصل 12 عقداً");
  await expect(tableRows(page).first()).toContainText("عقد رقم 11");
  await expect(page.getByText(OTHER_NAME)).toHaveCount(0);
  await snap(page, "list-page-1");
  await page.getByRole("link", { name: "الصفحة 2" }).click();
  await page.waitForURL("**/ar/business/contracts?page=2");
  await expect(tableRows(page)).toHaveCount(2);
  await expect(tableRows(page).last()).toContainText(NAME);
  await expect(tableRows(page).last()).toContainText(`#${contractNumber}`);
  await snap(page, "list-page-2");
  await page.getByRole("link", { name: "الصفحة السابقة" }).click();
  await expect(tableRows(page)).toHaveCount(10);

  // Status tabs.
  await page.getByRole("link", { name: "فعال", exact: true }).click();
  await page.waitForURL("**/ar/business/contracts?status=active");
  await expect(tableRows(page)).toHaveCount(activeCount);
  for (const sw of await page.getByRole("switch").all()) {
    await expect(sw).toHaveAttribute("aria-checked", "true");
  }
  await snap(page, "tab-active");
  await page.getByRole("link", { name: "غير فعال", exact: true }).click();
  await page.waitForURL("**/ar/business/contracts?status=inactive");
  await expect(tableRows(page)).toHaveCount(total - activeCount);
  for (const sw of await page.getByRole("switch").all()) {
    await expect(sw).toHaveAttribute("aria-checked", "false");
  }
  await snap(page, "tab-inactive");
  await page.getByRole("link", { name: "الكل", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/ar/business/contracts" && !url.search);

  // Search by contract number.
  await page.getByPlaceholder("البحث برقم العقود").fill(`#${contractNumber}`);
  await page.getByPlaceholder("البحث برقم العقود").press("Enter");
  await page.waitForURL("**/ar/business/contracts?search=*");
  const allNumbers = (
    await rows("SELECT unique_id FROM contracts WHERE user_id = $1", [ownerId])
  ).map((r) => String(r.unique_id));
  await expect(tableRows(page)).toHaveCount(
    allNumbers.filter((n) => n.includes(contractNumber)).length,
  );
  await expect(tableRows(page).filter({ hasText: NAME })).toHaveCount(1);
  await snap(page, "search-number");
  await page.getByPlaceholder("البحث برقم العقود").fill("999999");
  await page.getByPlaceholder("البحث برقم العقود").press("Enter");
  await expect(page.getByText("لا توجد عقود مطابقة.")).toBeVisible();
  await page.getByRole("link", { name: "مسح البحث" }).click();
  await expect(tableRows(page)).toHaveCount(10);

  // Sort: oldest first.
  await page.locator('[data-dropdown="sort"] summary').click();
  await snap(page, "sort-menu");
  await page.locator('[data-sort="oldest"]').click();
  await page.waitForURL("**/ar/business/contracts?sort=oldest");
  await expect(tableRows(page).first()).toContainText(NAME);
  await expect(page.locator('[data-dropdown="sort"] summary')).toContainText("الأقدم أولاً");
  await page.locator('[data-dropdown="sort"] summary').click();
  await page.locator('[data-sort="newest"]').click();
  await expect(tableRows(page).first()).toContainText("عقد رقم 11");

  // Columns: hide the description, then show it again.
  await page.locator('[data-dropdown="columns"] summary').click();
  await snap(page, "columns-menu");
  await page.locator('[data-column="description"]').click();
  await page.waitForURL("**/ar/business/contracts?hide=description");
  await expect(page.getByRole("columnheader", { name: "الوصف" })).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "الاسم" })).toBeVisible();
  await snap(page, "columns-hidden");
  await page.locator('[data-dropdown="columns"] summary').click();
  await page.locator('[data-column="description"]').click();
  await expect(page.getByRole("columnheader", { name: "الوصف" })).toBeVisible();

  // The status switch: off, then on again (saved in the database each time). The first
  // contract is the oldest: on top with "oldest first".
  await page.goto("/ar/business/contracts?sort=oldest");
  const first = tableRows(page).filter({ hasText: NAME });
  await first.getByRole("switch").click();
  await expect(first.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await expect
    .poll(
      async () => (await one("SELECT active FROM contracts WHERE id = $1", [contractId])).active,
    )
    .toBe(false);
  await snap(page, "switch-off");
  await first.getByRole("switch").click();
  await expect(first.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(
      async () => (await one("SELECT active FROM contracts WHERE id = $1", [contractId])).active,
    )
    .toBe(true);

  // Edit from the row menu; "undo changes" puts the saved values back.
  await first.locator("summary").click();
  await snap(page, "row-menu");
  await first.getByRole("link", { name: "تعديل" }).click();
  await page.waitForURL(`**/ar/business/contracts/${contractId}/edit`);
  await expect(page.getByRole("heading", { level: 1, name: "تعديل عقد" })).toBeVisible();
  await expect(page.getByLabel("الاسم", { exact: true })).toHaveValue(NAME);
  await expect(page.getByLabel("الوصف", { exact: true })).toHaveValue(DESCRIPTION);
  await expect(editor(page).locator('h2[align="center"]')).toHaveText("عنوان العقد");
  await expect(editor(page).locator('font[color="#aa0000"]')).toHaveText("نص ملون");
  await snap(page, "edit-loaded");
  await page.getByLabel("الاسم", { exact: true }).fill("اسم سيُلغى");
  await page.getByRole("button", { name: "التراجع عن التغييرات" }).click();
  await expect(page.getByLabel("الاسم", { exact: true })).toHaveValue(NAME);

  // Saving without a description marks it; typing one clears the error and the banner.
  await page.getByLabel("الوصف", { exact: true }).fill("");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.locator("#contract-description-error")).toHaveText("هذا الحقل مطلوب.");
  await expect(page.locator('[data-form-error="invalid"]')).toBeVisible();
  await snap(page, "edit-required");
  await page.getByLabel("الوصف", { exact: true }).fill("وصف معدل");
  await expect(page.locator("[data-field-error]")).toHaveCount(0);
  await expect(page.locator('[data-form-error="invalid"]')).toHaveCount(0);

  const edited = `${NAME} (معدل)`;
  await page.getByLabel("الاسم", { exact: true }).fill(edited);
  await page.getByLabel("الوصف", { exact: true }).fill("وصف معدل");
  await select(page, "نص للمسح");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("بند إضافي");
  await snap(page, "edit-changed");
  await page.getByRole("button", { name: "حفظ" }).click();
  await page.waitForURL("**/ar/business/contracts?notice=updated");
  await expect(page.locator('[data-notice="updated"]')).toHaveText("تم حفظ تعديلات العقد.");
  const after = await one(
    "SELECT name, description, active, content FROM contracts WHERE id = $1",
    [contractId],
  );
  expect(after).toMatchObject({ name: edited, description: "وصف معدل", active: true });
  expect(String(after.content)).toMatch(/<p>بند إضافي<\/p>/);
  expect(String(after.content)).toMatch(/<strong>نص عريض<\/strong>/);
  await page.goto("/ar/business/contracts?sort=oldest");
  await expect(tableRows(page).first()).toContainText(edited);
  await page.goto("/ar/business/contracts");

  // Delete: cancel keeps it, confirm removes it.
  const victim = tableRows(page).filter({ hasText: "عقد رقم 11" });
  const victimId = String(await victim.getAttribute("data-contract"));
  await victim.locator("summary").click();
  await victim.getByRole("link", { name: "حذف" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("هل أنت متأكد من حذف العقد؟");
  await expect(dialog).toContainText("لا يمكنك استعادة هذا العقد بعد حذفه!");
  await snap(page, "delete-dialog");
  await dialog.getByRole("link", { name: "إلغاء" }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(await rows("SELECT id FROM contracts WHERE id = $1", [victimId])).toHaveLength(1);
  await victim.locator("summary").click();
  await victim.getByRole("link", { name: "حذف" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "تأكيد" }).click();
  await page.waitForURL("**/ar/business/contracts?notice=deleted");
  await expect(page.locator('[data-notice="deleted"]')).toHaveText("تم حذف العقد.");
  expect(await rows("SELECT id FROM contracts WHERE id = $1", [victimId])).toHaveLength(0);
  await expect(page.getByText("عقد رقم 11")).toHaveCount(0);
  await expect(page.locator("[data-contracts-total]")).toHaveText("11 عقداً");
  await snap(page, "list-deleted");

  // Another owner's contract: not editable here, and the API says 404 for this owner.
  await page.goto(`/ar/business/contracts/${otherContractId}/edit`);
  await expect(page.getByText("لم يتم العثور على العقد.")).toBeVisible();
  await snap(page, "other-owner-not-found");
  expect(
    (await api("POST", `business/contract/update/${otherContractId}`, { name: "x" })).status,
  ).toBe(404);
  expect((await api("DELETE", `business/contract/${otherContractId}`)).status).toBe(404);
  expect((await one("SELECT name FROM contracts WHERE id = $1", [otherContractId])).name).toBe(
    OTHER_NAME,
  );
});

test("phone width and English", async ({ page }) => {
  await login(page, "/ar/business/contracts");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(tableRows(page).first()).toBeVisible();
  await snap(page, "phone-list");
  await page.goto("/ar/business/contracts/new");
  await expect(page.locator('[role="toolbar"]')).toBeVisible();
  await snap(page, "phone-add");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/business/contracts");
  await expect(page.getByRole("heading", { level: 1, name: "Contracts" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add contract" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Status" })).toBeVisible();
  await snap(page, "english-list");
});
