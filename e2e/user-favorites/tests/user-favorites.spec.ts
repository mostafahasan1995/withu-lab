import { expect, type Locator, type Page } from "@playwright/test";
import {
  api,
  closeDb,
  finishSignIn,
  type Json,
  one,
  openDb,
  rows,
  signIn,
  snap,
  snapOf,
  test,
} from "./helpers";
import { seed, TITLE, type UnitKey, type World } from "./seed";

/**
 * «المفضلة» (design A08) against the real backend and web app, in Arabic at 1440 px, with an
 * English pass on a phone (390 px). Every change is checked in the database too.
 * 1. A guest's heart on the stays page -> the user sign-in with `next`, back on the page; the
 *    first heart of a user without lists -> «اضافة قائمة» (required / 50 characters), the list is
 *    made with the stay in it and the heart is filled.
 * 2. «المفضلة»: «اضف قائمة» twice (a name the user has: the backend's error); «إضافة الى» on the
 *    stays page: a stay into 3 lists, out of one (the check); a stay into another list; the home
 *    cards share the hearts; «المفضلة» shows 3 lists with their counts, «المفضلة» active.
 * 3. Rename (the name taken: refused) and delete with the confirmation: the list and its rows go,
 *    the units stay.
 * 4. A list page: «اضافة ملاحظة» (200 characters at most), «تعديل» of the note, the red heart takes
 *    a stay out at once with a notice, an empty list.
 * 5. «شوهدت مؤخراً»: the grids seen before (prefetched links) stored nothing; three stay pages (the
 *    third saved with the header heart) -> the row and the page, newest first, «آخر 3 وحدات»; a
 *    guest stores nothing; 21 stays opened -> 20 kept, the oldest dropped (API).
 * 6. Another user's list: refused in the browser and by every route (404).
 * 7. English on a phone: the pages, the popover and a dialog in LTR.
 */

let w: World;
const STAYS = "/ar/stays";
const FAVORITES = "/ar/account/favorites";

test.beforeAll(async () => {
  await openDb();
  w = await seed();
});

test.afterAll(async () => {
  await closeDb();
});

/* ---------- locators ---------- */

const card = (page: Page, key: UnitKey) =>
  page.locator("article").filter({ has: page.locator(`[data-favourite-heart="${w.unit[key]}"]`) });
const heart = (page: Page, key: UnitKey) =>
  page.locator(`[data-favourite-heart="${w.unit[key]}"] > button`).first();
const popover = (page: Page, key: UnitKey) =>
  page.locator(`[data-favourite-popover="${w.unit[key]}"]`);
const listRow = (pop: Locator, name: string) => pop.locator(`[data-favourite-list="${name}"]`);
const dialog = (page: Page, name: string) => page.locator(`dialog[data-dialog="${name}"]`);
const listCard = (page: Page, name: string) => page.locator(`article[data-favorite-list="${name}"]`);
const listUnit = (page: Page, key: UnitKey) => page.locator(`li[data-list-unit="${TITLE[key]}"]`);

/* ---------- database ---------- */

const listsOf = (userId: string) =>
  rows(
    `SELECT f.id, f.group_name, f.status,
       COALESCE(array_agg(uf.unit_id::text ORDER BY uf.created_at) FILTER (WHERE uf.id IS NOT NULL), '{}') AS units
     FROM favorites f LEFT JOIN unit_favorite uf ON uf.favorite_id = f.id
     WHERE f.user_ordinary_id = $1 AND f.status = false
     GROUP BY f.id ORDER BY f.created_at`,
    [userId],
  );
const unitsIn = async (listName: string) => {
  const found = (await listsOf(w.guest.id)).find((l) => l.group_name === listName);
  return ((found?.units as string[]) ?? []).slice().sort();
};
const idsOf = (...keys: UnitKey[]) => keys.map((k) => w.unit[k]).sort();
const listId = async (name: string) =>
  String(
    (await one("SELECT id FROM favorites WHERE user_ordinary_id = $1 AND group_name = $2", [w.guest.id, name]))
      .id,
  );

test("1. A guest's heart -> sign-in and back; the first heart makes the first list", async ({ page }) => {
  await page.goto(STAYS);
  await expect(card(page, "flat")).toBeVisible();
  await expect(heart(page, "flat")).toHaveAttribute("aria-pressed", "false");
  await snap(page, "ar-stays-guest", false);

  // A guest: the user sign-in, with this page as `next`.
  await heart(page, "flat").click();
  await page.waitForURL((url) => url.pathname === "/ar/login/user");
  expect(new URL(page.url()).searchParams.get("next")).toBe(STAYS);
  await snap(page, "ar-guest-heart-sign-in", false);
  await finishSignIn(page, w.guest.phone, STAYS);
  expect(new URL(page.url()).pathname).toBe(STAYS);

  // No list yet: the heart opens «اضافة قائمة».
  await heart(page, "flat").click();
  const add = dialog(page, "add-list");
  await expect(add).toBeVisible();
  await expect(add.getByRole("heading", { name: "اضافة قائمة" })).toBeVisible();
  await expect(add).toContainText("اضافة قائمة مفضلة جديدة");
  await expect(add.getByLabel("اسم القائمة")).toHaveAttribute("placeholder", "اسم القائمة");
  await snap(page, "ar-first-heart-add-list", false);

  // Required, then 50 characters at most (checked before the backend).
  await add.locator("[data-dialog-save]").click();
  await expect(add.locator("[data-field-error]")).toHaveText("اسم القائمة مطلوب.");
  await add.getByLabel("اسم القائمة").fill("ق".repeat(51));
  await add.locator("[data-dialog-save]").click();
  await expect(add.locator("[data-field-error]")).toHaveText("اسم القائمة طويل: 50 حرفاً كحد أقصى.");
  await snap(page, "ar-add-list-too-long", false);
  expect(await listsOf(w.guest.id)).toHaveLength(0);

  await add.getByLabel("اسم القائمة").fill("رحلة الصيف");
  await add.locator("[data-dialog-save]").click();
  await expect(add).toBeHidden();
  await expect(heart(page, "flat")).toHaveAttribute("aria-pressed", "true");
  await expect(heart(page, "villa")).toHaveAttribute("aria-pressed", "false");
  await snapOf(card(page, "flat"), "ar-card-saved");

  const lists = await listsOf(w.guest.id);
  expect(lists.map((l) => l.group_name)).toEqual(["رحلة الصيف"]);
  expect(await unitsIn("رحلة الصيف")).toEqual(idsOf("flat"));
  // The heart stays filled after a reload (the saved ids come from the backend).
  await page.reload();
  await expect(heart(page, "flat")).toHaveAttribute("aria-pressed", "true");
});

test("2. «إضافة الى»: one stay in several lists, out of one; the lists and their counts", async ({ page }) => {
  await signIn(page, w.guest.phone, FAVORITES);

  // «المفضلة» with one list; «اضف قائمة» twice, and a name the user already has.
  await expect(page.locator("[data-lists-count]")).toHaveText("قائمة واحدة");
  for (const name of ["عطلة نهاية الأسبوع", "إقامات العائلة"]) {
    await page.locator('[data-action="add-list"]').first().click();
    const add = dialog(page, "add-list");
    await add.getByLabel("اسم القائمة").fill(name);
    await add.locator("[data-dialog-save]").click();
    await expect(add).toBeHidden();
    await expect(listCard(page, name)).toBeVisible();
  }
  await page.locator('[data-action="add-list"]').first().click();
  const dup = dialog(page, "add-list");
  await dup.getByLabel("اسم القائمة").fill("رحلة الصيف");
  await dup.locator("[data-dialog-save]").click();
  await expect(dup.locator("[data-field-error]")).toHaveText("لديك قائمة بهذا الاسم. اختر اسمًا آخر.");
  await snap(page, "ar-add-list-duplicate", false);
  await dup.getByRole("button", { name: "إلغاء" }).click();
  await expect(dup).toBeHidden();
  expect(await listsOf(w.guest.id)).toHaveLength(3);

  // The stays page: the villa into the three lists, then out of «عطلة نهاية الأسبوع».
  await page.goto(STAYS);
  await heart(page, "villa").click();
  const pop = popover(page, "villa");
  await expect(pop).toBeVisible();
  await expect(pop).toContainText("إضافة الى");
  await expect(listRow(pop, "رحلة الصيف")).toHaveAttribute("data-has-unit", "false");
  await expect(pop.locator("[data-favourite-list]")).toHaveCount(3);
  await snap(page, "ar-popover-lists", false);
  for (const name of ["رحلة الصيف", "عطلة نهاية الأسبوع", "إقامات العائلة"]) {
    await listRow(pop, name).click();
    await expect(listRow(pop, name)).toHaveAttribute("data-has-unit", "true");
  }
  await snapOf(card(page, "villa"), "ar-popover-three-checks");
  await listRow(pop, "عطلة نهاية الأسبوع").click();
  await expect(listRow(pop, "عطلة نهاية الأسبوع")).toHaveAttribute("data-has-unit", "false");
  await expect(heart(page, "villa")).toHaveAttribute("aria-pressed", "true");
  await snapOf(card(page, "villa"), "ar-popover-removed-one");
  expect(await unitsIn("رحلة الصيف")).toEqual(idsOf("flat", "villa"));
  expect(await unitsIn("عطلة نهاية الأسبوع")).toEqual([]);
  expect(await unitsIn("إقامات العائلة")).toEqual(idsOf("villa"));

  // Esc closes it; the chalet into «عطلة نهاية الأسبوع».
  await page.keyboard.press("Escape");
  await expect(pop).toBeHidden();
  await heart(page, "chalet").click();
  const chalet = popover(page, "chalet");
  await expect(listRow(chalet, "رحلة الصيف")).toHaveAttribute("data-has-unit", "false");
  await listRow(chalet, "عطلة نهاية الأسبوع").click();
  await expect(listRow(chalet, "عطلة نهاية الأسبوع")).toHaveAttribute("data-has-unit", "true");
  await page.mouse.click(5, 5);
  await expect(chalet).toBeHidden();
  expect(await unitsIn("عطلة نهاية الأسبوع")).toEqual(idsOf("chalet"));
  // The API agrees: which of the user's lists hold the villa.
  const forVilla = await api(w.guest.token, "GET", `ordinaries/favorite-lists?unit_id=${w.unit.villa}`);
  expect((forVilla.body?.data as Json[]).map((l) => [l.name, l.has_unit, l.units_count])).toEqual([
    ["رحلة الصيف", true, 2],
    ["عطلة نهاية الأسبوع", false, 1],
    ["إقامات العائلة", true, 1],
  ]);
  await snap(page, "ar-stays-saved-hearts", false);

  // The home cards are the same cards, with the same hearts.
  await page.goto("/ar");
  await expect(heart(page, "villa")).toHaveAttribute("aria-pressed", "true");
  await expect(heart(page, "studio")).toHaveAttribute("aria-pressed", "false");

  // «المفضلة»: the three lists with their photo and count, «المفضلة» active in the sidebar.
  await page.goto(FAVORITES);
  await expect(page.locator("[data-lists-count]")).toHaveText("3 قوائم");
  await expect(listCard(page, "رحلة الصيف").locator("[data-units-count]")).toHaveText("وحدتان");
  await expect(listCard(page, "عطلة نهاية الأسبوع").locator("[data-units-count]")).toHaveText("وحدة واحدة");
  await expect(listCard(page, "إقامات العائلة").locator("[data-units-count]")).toHaveText("وحدة واحدة");
  await expect(listCard(page, "رحلة الصيف").locator("img")).toBeVisible();
  const active = page.locator('nav a[aria-current="page"]');
  await expect(active).toHaveCount(1);
  await expect(active).toContainText("المفضلة");
  await snap(page, "ar-favorites-lists");
});

test("3. Rename and delete a list (the units stay)", async ({ page }) => {
  await signIn(page, w.guest.phone, FAVORITES);

  // ⋮ «تعديل الاسم»: the name filled in; a name of another list is refused.
  await page.locator('[data-list-menu="عطلة نهاية الأسبوع"]').click();
  await expect(page.getByRole("menuitem", { name: "تعديل الاسم" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "حذف" })).toBeVisible();
  await snap(page, "ar-list-menu", false);
  await page.locator('[data-action="rename-list"]').click();
  const edit = dialog(page, "edit-list");
  await expect(edit.getByRole("heading", { name: "تعديل قائمة" })).toBeVisible();
  await expect(edit).toContainText("تعديل بيانات القائمة");
  await expect(edit.getByLabel("اسم القائمة")).toHaveValue("عطلة نهاية الأسبوع");
  await snap(page, "ar-rename-dialog", false);
  await edit.getByLabel("اسم القائمة").fill("إقامات العائلة");
  await edit.locator("[data-dialog-save]").click();
  await expect(edit.locator("[data-field-error]")).toHaveText("لديك قائمة بهذا الاسم. اختر اسمًا آخر.");
  await edit.getByLabel("اسم القائمة").fill("عطلة الويكند");
  await edit.locator("[data-dialog-save]").click();
  await expect(edit).toBeHidden();
  await expect(listCard(page, "عطلة الويكند")).toBeVisible();
  await expect(listCard(page, "عطلة نهاية الأسبوع")).toHaveCount(0);
  expect((await listsOf(w.guest.id)).map((l) => l.group_name)).toEqual([
    "رحلة الصيف",
    "عطلة الويكند",
    "إقامات العائلة",
  ]);

  // ⋮ «حذف»: the confirmation, «إلغاء» keeps it, «تأكيد» deletes it.
  const family = await listId("إقامات العائلة");
  await page.locator('[data-list-menu="إقامات العائلة"]').click();
  await page.locator('[data-action="delete-list"]').click();
  const del = dialog(page, "delete-list");
  await expect(del).toContainText("هل أنت متأكد من حذف القائمة؟");
  await expect(del).toContainText("لا يمكنك استعادة هذه القائمة بعد حذفها!");
  await snap(page, "ar-delete-confirm", false);
  await del.getByRole("button", { name: "إلغاء" }).click();
  await expect(del).toBeHidden();
  expect(await listsOf(w.guest.id)).toHaveLength(3);
  await page.locator('[data-list-menu="إقامات العائلة"]').click();
  await page.locator('[data-action="delete-list"]').click();
  await dialog(page, "delete-list").locator("[data-confirm-delete]").click();
  await expect(dialog(page, "delete-list")).toBeHidden();
  await expect(listCard(page, "إقامات العائلة")).toHaveCount(0);
  await expect(page.locator("[data-lists-count]")).toHaveText("قائمتان");
  expect((await rows("SELECT id FROM favorites WHERE id = $1", [family])).length).toBe(0);
  expect((await rows("SELECT id FROM unit_favorite WHERE favorite_id = $1", [family])).length).toBe(0);
  // The villa itself is untouched, and still in «رحلة الصيف».
  expect((await rows("SELECT id FROM units WHERE id = $1 AND deleted_at IS NULL", [w.unit.villa])).length).toBe(1);
  expect(await unitsIn("رحلة الصيف")).toEqual(idsOf("flat", "villa"));
  await snap(page, "ar-favorites-after-delete");
});

test("4. A list page: notes, the red heart, an empty list", async ({ page }) => {
  await signIn(page, w.guest.phone, FAVORITES);
  const summer = await listId("رحلة الصيف");
  await listCard(page, "رحلة الصيف").getByRole("link", { name: "فتح القائمة رحلة الصيف" }).click();
  await page.waitForURL((url) => url.pathname === `${FAVORITES}/${summer}`);
  await expect(page.locator("[data-page-title]")).toHaveText("رحلة الصيف");
  await expect(page.locator("[data-page-subtitle]")).toHaveText("وحدتان");
  await expect(listUnit(page, "flat")).toContainText("إقامة متاحة عبر WithU");
  await expect(listUnit(page, "flat")).toContainText("الرياض، العليا");
  await expect(listUnit(page, "flat")).toContainText("لا توجد ملاحظة");

  // «اضافة ملاحظة»: 200 characters at most, then the note.
  await listUnit(page, "flat").locator("[data-edit-note]").click();
  const note = dialog(page, "note");
  await expect(note.getByRole("heading", { name: "إضافة ملاحظة" })).toBeVisible();
  await expect(note).toContainText("ملاحظة على الوحدة");
  await snap(page, "ar-note-dialog", false);
  await note.getByLabel("الملاحظة").fill("ن".repeat(201));
  await note.locator("[data-dialog-save]").click();
  await expect(note.locator("[data-field-error]")).toHaveText("الملاحظة طويلة: 200 حرف كحد أقصى.");
  await note.getByLabel("الملاحظة").fill("قريب من البحر");
  await note.locator("[data-dialog-save]").click();
  await expect(note).toBeHidden();
  await expect(listUnit(page, "flat").locator("[data-note]")).toHaveText("قريب من البحر");
  await expect(listUnit(page, "flat").locator("[data-edit-note]")).toHaveText("تعديل");
  await expect(listUnit(page, "villa").locator("[data-edit-note]")).toHaveText("اضافة ملاحظة");
  const noteOf = async (key: UnitKey) =>
    (await one("SELECT note FROM unit_favorite WHERE favorite_id = $1 AND unit_id = $2", [summer, w.unit[key]]))
      .note;
  expect(await noteOf("flat")).toBe("قريب من البحر");
  await snap(page, "ar-list-page");

  // «تعديل»: the note filled in, changed.
  await listUnit(page, "flat").locator("[data-edit-note]").click();
  await expect(note.getByRole("heading", { name: "تعديل الملاحظة" })).toBeVisible();
  await expect(note.getByLabel("الملاحظة")).toHaveValue("قريب من البحر");
  await note.getByLabel("الملاحظة").fill("قريب من البحر والمطاعم");
  await note.locator("[data-dialog-save]").click();
  await expect(note).toBeHidden();
  await expect(listUnit(page, "flat").locator("[data-note]")).toHaveText("قريب من البحر والمطاعم");
  expect(await noteOf("flat")).toBe("قريب من البحر والمطاعم");

  // The red heart: out of this list at once, with a notice; the villa itself stays.
  await listUnit(page, "villa").locator("[data-remove-unit]").click();
  await expect(page.locator('[data-notice="removed"]')).toHaveText("تمت إزالة الوحدة من القائمة.");
  await expect(listUnit(page, "villa")).toHaveCount(0);
  await expect(page.locator("[data-page-subtitle]")).toHaveText("وحدة واحدة");
  await snap(page, "ar-list-unit-removed", false);
  expect(await unitsIn("رحلة الصيف")).toEqual(idsOf("flat"));
  expect((await rows("SELECT id FROM units WHERE id = $1 AND deleted_at IS NULL", [w.unit.villa])).length).toBe(1);

  // «عطلة الويكند»: its only stay out -> the empty list.
  await page.goto(FAVORITES);
  await listCard(page, "عطلة الويكند").getByRole("link", { name: "فتح القائمة عطلة الويكند" }).click();
  await listUnit(page, "chalet").locator("[data-remove-unit]").click();
  await expect(page.locator('[data-state="empty-list"]')).toContainText("لا توجد وحدات في هذه القائمة");
  await expect(page.locator("[data-page-subtitle]")).toHaveText("لا توجد وحدات");
  expect(await unitsIn("عطلة الويكند")).toEqual([]);
  await snap(page, "ar-list-empty", false);
});

test("5. «شوهدت مؤخراً»: newest first, the header heart, 20 kept", async ({ page }) => {
  await signIn(page, w.guest.phone, FAVORITES);
  // No stay page opened yet: the stays and home grids seen before (their links are prefetched)
  // stored nothing, and neither does the unit read of the API.
  await expect(page.locator("[data-recent-count]")).toHaveText("لا توجد وحدات");
  expect((await api(w.guest.token, "GET", `showUnitById/${w.unit.flat}`)).status).toBe(200);
  const viewsOf = async (userId: string) =>
    (
      await rows(
        "SELECT unit_id::text AS unit_id FROM unit_views WHERE user_ordinary_id = $1 ORDER BY viewed_at DESC",
        [userId],
      )
    ).map((v) => String(v.unit_id));
  expect(await viewsOf(w.guest.id)).toEqual([]);

  // Three stay pages: the chalet, the studio, then the resort (saved with the header heart).
  for (const key of ["chalet", "studio", "resort"] as UnitKey[]) {
    await page.goto(`/ar/stays/${w.unit[key]}`);
    await expect(page.locator("[data-stay-title]")).toHaveText(TITLE[key]);
    // Stored once the page is on the screen.
    await expect.poll(async () => (await viewsOf(w.guest.id))[0]).toBe(w.unit[key]);
  }
  const save = page.locator(`[data-favourite-heart="${w.unit.resort}"] > button`);
  await expect(save).toHaveText("حفظ");
  await save.click();
  const pop = popover(page, "resort");
  await listRow(pop, "رحلة الصيف").click();
  await expect(listRow(pop, "رحلة الصيف")).toHaveAttribute("data-has-unit", "true");
  await expect(save).toHaveText("محفوظ");
  await snap(page, "ar-stay-page-heart", false);
  expect(await unitsIn("رحلة الصيف")).toEqual(idsOf("flat", "resort"));

  expect(await viewsOf(w.guest.id)).toEqual([w.unit.resort, w.unit.studio, w.unit.chalet]);

  // The row on «المفضلة»: the count and the newest photo; then the page, newest first.
  await page.goto(FAVORITES);
  await expect(page.locator("[data-recent-count]")).toHaveText("3 وحدات");
  await expect(page.locator("[data-recent-row] img")).toBeVisible();
  await snapOf(page.locator("[data-recent-row]"), "ar-recent-row");
  await page.locator('[data-action="open-recent"]').click();
  await page.waitForURL((url) => url.pathname === `${FAVORITES}/recent`);
  await expect(page.locator("[data-page-title]")).toHaveText("شوهدت مؤخراً");
  await expect(page.locator("[data-page-subtitle]")).toHaveText("آخر 3 وحدات شوهدت مؤخرا");
  await expect(page.locator("li[data-recent-unit]")).toHaveText([
    new RegExp(TITLE.resort),
    new RegExp(TITLE.studio),
    new RegExp(TITLE.chalet),
  ]);
  // The hearts here are the stays page's hearts.
  await expect(heart(page, "resort")).toHaveAttribute("aria-pressed", "true");
  await expect(heart(page, "studio")).toHaveAttribute("aria-pressed", "false");
  await snap(page, "ar-recent-page");

  // A guest stores nothing.
  const before = (await rows("SELECT id FROM unit_views")).length;
  expect((await api("", "GET", `showUnitById/${w.unit.flat}`)).status).toBe(200);
  expect((await api("", "POST", "ordinaries/recent-views", { unit_id: w.unit.flat })).status).toBe(401);
  expect((await rows("SELECT id FROM unit_views")).length).toBe(before);

  // VIEWER opens 21 stays (5 public, then 16 switched off): 20 kept, the first one dropped.
  const order = [...Object.values(w.unit), ...w.hidden];
  expect(order).toHaveLength(21);
  for (const id of order) {
    const res = await api(w.viewer.token, "POST", "ordinaries/recent-views", { unit_id: id });
    expect(res.status, id).toBe(201);
  }
  const kept = await viewsOf(w.viewer.id);
  expect(kept).toHaveLength(20);
  expect(kept).toEqual(order.slice(1).reverse());
  // The API lists only the public ones among them, newest first.
  const recent = await api(w.viewer.token, "GET", "ordinaries/recent-views");
  expect(recent.status).toBe(200);
  expect((recent.body?.data as Json[]).map((u) => u.id)).toEqual(
    (["resort", "studio", "chalet", "villa"] as UnitKey[]).map((k) => w.unit[k]),
  );
});

test("6. Another user's list is refused", async ({ page }) => {
  // In the browser: not found.
  await signIn(page, w.guest.phone, FAVORITES);
  const res = await page.goto(`${FAVORITES}/${w.otherList}`);
  expect(res?.status()).toBe(404);
  await expect(page.getByText("قائمتي الخاصة")).toHaveCount(0);
  await snap(page, "ar-other-users-list", false);

  // Every route answers 404 and changes nothing.
  const summer = await listId("رحلة الصيف");
  const attempts = [
    api(w.guest.token, "GET", `ordinaries/favorite-lists/${w.otherList}`),
    api(w.guest.token, "PUT", `ordinaries/favorite-lists/${w.otherList}`, { name: "x" }),
    api(w.guest.token, "DELETE", `ordinaries/favorite-lists/${w.otherList}`),
    api(w.guest.token, "POST", `ordinaries/favorite-lists/${w.otherList}/units`, { unit_id: w.unit.flat }),
    api(w.guest.token, "PUT", `ordinaries/favorite-lists/${w.otherList}/units/${w.unit.villa}`, { note: "x" }),
    api(w.guest.token, "DELETE", `ordinaries/favorite-lists/${w.otherList}/units/${w.unit.villa}`),
    api(w.other.token, "GET", `ordinaries/favorite-lists/${summer}`),
    api(w.other.token, "DELETE", `ordinaries/favorite-lists/${summer}`),
  ];
  for (const answer of await Promise.all(attempts)) {
    expect(answer.status).toBe(404);
    expect(answer.body?.message).toBe("not found data");
  }
  const theirs = await listsOf(w.other.id);
  expect(theirs.map((l) => [l.group_name, l.units])).toEqual([["قائمتي الخاصة", [w.unit.villa]]]);
  expect(await unitsIn("رحلة الصيف")).toEqual(idsOf("flat", "resort"));
  const mine = await api(w.guest.token, "GET", "ordinaries/favorite-lists");
  expect((mine.body?.data as Json[]).map((l) => l.name)).toEqual(["رحلة الصيف", "عطلة الويكند"]);
});

test.describe("on a phone, in English", () => {
  test.use({ viewport: { width: 390, height: 844 }, locale: "en-US" });

  test("7. English on a phone: the pages, the popover and a dialog", async ({ page }) => {
    await signIn(page, w.guest.phone, "/en/account/favorites", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("[data-lists-count]")).toHaveText("2 lists");
    await expect(page.locator('article[data-favorite-list="رحلة الصيف"] [data-units-count]')).toHaveText("2 units");
    await expect(page.locator("[data-recent-count]")).toHaveText("3 units");
    await snap(page, "en-phone-favorites");
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(390);

    await page.locator('[data-action="add-list"]').first().click();
    const add = dialog(page, "add-list");
    await expect(add.getByRole("heading", { name: "Add list" })).toBeVisible();
    await add.locator("[data-dialog-save]").click();
    await expect(add.locator("[data-field-error]")).toHaveText("The list name is required.");
    await snap(page, "en-phone-add-list", false);
    await add.getByRole("button", { name: "Cancel" }).click();

    const summer = await listId("رحلة الصيف");
    await page.goto(`/en/account/favorites/${summer}`);
    await expect(page.locator("[data-page-subtitle]")).toHaveText("2 units");
    await expect(listUnit(page, "flat").locator("[data-note]")).toHaveText("قريب من البحر والمطاعم");
    await expect(listUnit(page, "resort")).toContainText("No note");
    await expect(listUnit(page, "resort")).toContainText("Add note");
    await snap(page, "en-phone-list-page");

    await page.goto("/en/account/favorites/recent");
    await expect(page.locator("[data-page-subtitle]")).toHaveText("The last 3 units you viewed");
    await snap(page, "en-phone-recent");

    await page.goto("/en/stays");
    await heart(page, "studio").click();
    const pop = popover(page, "studio");
    await expect(pop).toContainText("Add to");
    await expect(listRow(pop, "عطلة الويكند")).toHaveAttribute("data-has-unit", "false");
    await listRow(pop, "عطلة الويكند").click();
    await expect(listRow(pop, "عطلة الويكند")).toHaveAttribute("data-has-unit", "true");
    await expect(heart(page, "studio")).toHaveAttribute("aria-pressed", "true");
    await snapOf(card(page, "studio"), "en-phone-popover");
    expect(await unitsIn("عطلة الويكند")).toEqual(idsOf("studio"));
  });
});
