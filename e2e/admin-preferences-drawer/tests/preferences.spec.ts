import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

/**
 * The admin preferences drawer (الإعدادات, opened from the topbar ☰) against the real backend
 * and the admin app, in Arabic, signed in as the seeded admin:
 * 1. the drawer: end side (left in Arabic, right in English), title, sections and options in
 *    the design's order, close with X, Escape and the backdrop;
 * 2. language: العربية -> English -> العربية switches the /ar | /en route (lang, dir, labels);
 * 3. appearance: داكن and back to فاتح apply at once (html class, page colours), are saved in
 *    the cookie and are rendered by the server after a reload (no flash: the HTML has them);
 * 4. colours: every swatch applies its accent at once (data-accent, --primary, the active
 *    sidebar link) and is saved; dark + a colour survive a reload and a language switch;
 * 5. phone width: ☰ opens the sidebar, its الإعدادات row opens the drawer;
 * 6. no Content-Security-Policy violation anywhere (no inline styles).
 * Arabic screenshots of the dashboard and the bookings list in light, dark and two colours.
 */

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@withu.test";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Admin@12345";
const SHOTS = path.resolve(__dirname, "..", "shots");

const THEME_COOKIE = "withu_admin_theme";
const ACCENT_COOKIE = "withu_admin_accent";

/** In the design's order. primary = the light primary, dark = the dark-theme primary. */
const ACCENTS = [
  { key: "brand", ar: "الهوية", swatch: "#5a409b", primary: "#5a409b", dark: "#b7a2db" },
  { key: "black", ar: "أسود", swatch: "#171717", primary: "#171717", dark: "#e4e4e7" },
  { key: "turquoise", ar: "فيروزي", swatch: "#0d9289", primary: "#057a72", dark: "#97d0c9" },
  { key: "violet", ar: "بنفسجي", swatch: "#783de8", primary: "#783de8", dark: "#bda9ff" },
  { key: "pink", ar: "وردي", swatch: "#d91d53", primary: "#d91d53", dark: "#ff9ca9" },
  { key: "yellow", ar: "أصفر", swatch: "#b77f00", primary: "#996900", dark: "#e6c38f" },
] as const;
type AccentKey = (typeof ACCENTS)[number]["key"];
const accentOf = (key: AccentKey) => ACCENTS.find((a) => a.key === key)!;

const LIGHT_BACKGROUND = "rgb(252, 251, 253)"; // neutral-50
const DARK_BACKGROUND = "rgb(26, 25, 31)"; // night-900, the design's dark preview

const rgb = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

/* ---------- page helpers ---------- */

let shot = 0;
/** Whole page; with `overlay` (an open drawer) only the viewport, which the drawer covers. */
async function snap(page: Page, name: string, target?: Locator | "overlay") {
  shot += 1;
  const file = path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`);
  if (target === "overlay") await page.screenshot({ path: file });
  else if (target) await target.screenshot({ path: file });
  else await page.screenshot({ path: file, fullPage: true });
}

const drawer = (page: Page) => page.locator("dialog#admin-preferences");
const topbarButton = (page: Page) => page.locator('header button[aria-controls="admin-preferences"]');
const option = (page: Page, group: "language" | "theme" | "accent", value: string) =>
  drawer(page).locator(`[data-preference="${group}"] label[data-option="${value}"]`);
const radio = (page: Page, group: "language" | "theme" | "accent", value: string) =>
  option(page, group, value).locator("input[type=radio]");

async function htmlState(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const style = getComputedStyle(root);
    return {
      lang: root.lang,
      dir: root.dir,
      dark: root.classList.contains("dark"),
      accent: root.dataset.accent ?? null,
      primary: style.getPropertyValue("--primary").trim().toLowerCase(),
      colorScheme: style.colorScheme,
      body: getComputedStyle(document.body).backgroundColor,
    };
  });
}

async function cookieOf(context: BrowserContext, name: string) {
  return (await context.cookies()).find((c) => c.name === name)?.value;
}

/** The <html> tag as the server sends it (with the browser's cookies): proves there is no flash. */
async function serverHtmlTag(page: Page, route: string) {
  const res = await page.request.get(route);
  expect(res.status()).toBe(200);
  const tag = /<html[^>]*>/.exec(await res.text())?.[0] ?? "";
  expect(tag).not.toBe("");
  return tag;
}

/** Waits for the slide-in to end, before measuring the drawer or taking a picture. */
async function slidIn(page: Page) {
  await expect(drawer(page)).toBeVisible();
  await expect
    .poll(async () => drawer(page).evaluate((d) => getComputedStyle(d).translate))
    .toMatch(/^(none|0px)$/);
}

async function openDrawer(page: Page) {
  await topbarButton(page).click();
  await expect(topbarButton(page)).toHaveAttribute("aria-expanded", "true");
  await slidIn(page);
  // The pointer stays where ☰ was, over the close button: move it to the drawer body.
  const box = (await drawer(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 120);
}

async function closeWithX(page: Page) {
  await drawer(page).getByRole("button", { name: /إغلاق الإعدادات|Close settings/ }).click();
  await expect(drawer(page)).toBeHidden();
}

async function pickTheme(page: Page, theme: "light" | "dark") {
  await option(page, "theme", theme).click();
  await expect(radio(page, "theme", theme)).toBeChecked();
  await expect(option(page, "theme", theme)).toHaveAttribute("data-checked", "");
}

async function pickAccent(page: Page, key: AccentKey) {
  await option(page, "accent", key).click();
  await expect(radio(page, "accent", key)).toBeChecked();
}

/** The applied accent: html data-accent, the --primary token and the active sidebar link. */
async function expectAccent(page: Page, key: AccentKey, dark: boolean) {
  const accent = accentOf(key);
  const primary = dark ? accent.dark : accent.primary;
  await expect.poll(async () => (await htmlState(page)).accent).toBe(key === "brand" ? null : key);
  expect((await htmlState(page)).primary).toBe(primary);
  await expect(page.locator('aside nav a[aria-current="page"]').first()).toHaveCSS(
    "color",
    rgb(primary),
  );
}

/**
 * The bookings list with its rows (not the error state). The API allows 60 calls a minute per
 * account and every admin page makes several, so before a list screenshot that follows many
 * reloads, let the minute pass (`rested`).
 */
async function bookingsWithRows(page: Page, rested = true) {
  if (rested) await page.waitForTimeout(61_000);
  await page.goto("/ar/bookings");
  await expect(page.locator("tbody tr[data-booking]").first()).toBeVisible();
  await expect(page.locator('[data-state="error"]')).toHaveCount(0);
}

async function login(page: Page) {
  await page.goto("/ar/login");
  await page.locator("#identifier").fill(ADMIN_EMAIL);
  await page.locator("#password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL(/\/ar\/?$/);
  await expect(topbarButton(page)).toBeVisible();
}

/* ---------- scenario ---------- */

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

test("admin preferences drawer: language, light/dark and colours, saved across reloads", async ({
  page,
  context,
}) => {
  const cspViolations: string[] = [];
  page.on("console", (msg) => {
    if (/Content Security Policy|Refused to (apply|load|execute)/i.test(msg.text())) {
      cspViolations.push(msg.text());
    }
  });
  page.on("pageerror", (error) => cspViolations.push(`pageerror: ${error.message}`));

  await login(page);

  // ---- defaults: light, brand colour, nothing saved yet ----
  let state = await htmlState(page);
  expect(state).toMatchObject({ lang: "ar", dir: "rtl", dark: false, accent: null });
  expect(state.primary).toBe("#5a409b");
  expect(state.body).toBe(LIGHT_BACKGROUND);
  expect(await cookieOf(context, THEME_COOKIE)).toBeUndefined();
  expect(await cookieOf(context, ACCENT_COOKIE)).toBeUndefined();
  await snap(page, "dashboard-light");
  await bookingsWithRows(page, false);
  await snap(page, "bookings-light");
  await page.goto("/ar");

  // ---- the drawer: end side, design texts in order, current choices ----
  await expect(topbarButton(page)).toHaveAttribute("aria-label", "الإعدادات");
  await expect(topbarButton(page)).toHaveAttribute("aria-expanded", "false");
  await openDrawer(page);
  await expect(page.getByRole("dialog", { name: "الإعدادات" })).toBeVisible();
  const box = (await drawer(page).boundingBox())!;
  expect(Math.round(box.x)).toBe(0); // left side in Arabic
  expect(Math.round(box.width)).toBe(300); // 18.75rem at 1440px
  expect(Math.round(box.height)).toBe(900);
  const texts = await drawer(page).innerText();
  const order = [
    "الإعدادات",
    "اللغات",
    "العربية",
    "English",
    "المظهر",
    "فاتح",
    "داكن",
    "الألوان",
    ...ACCENTS.map((a) => a.ar),
    "تُطبق التغييرات مباشرة",
  ];
  const positions = order.map((t) => texts.indexOf(t));
  expect(positions.every((p) => p >= 0), `${texts}`).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  await expect(radio(page, "language", "ar")).toBeChecked();
  await expect(radio(page, "theme", "light")).toBeChecked();
  await expect(radio(page, "accent", "brand")).toBeChecked();
  await expect(drawer(page).locator("input[type=radio]:checked")).toHaveCount(3);
  // Each swatch shows its own colour (step 600, the design's), whatever the page accent.
  for (const accent of ACCENTS) {
    await expect(
      option(page, "accent", accent.key).locator(`[data-accent="${accent.key}"]`),
    ).toHaveCSS("background-color", rgb(accent.swatch));
  }
  // There is no save button: changes apply at once.
  await expect(drawer(page).getByRole("button")).toHaveCount(1); // only the close X
  await snap(page, "drawer-light", "overlay");
  await snap(page, "drawer-light-panel", drawer(page));

  // Close: X, Escape, the backdrop. Focus returns to ☰.
  await closeWithX(page);
  await expect(topbarButton(page)).toBeFocused();
  await expect(topbarButton(page)).toHaveAttribute("aria-expanded", "false");
  await openDrawer(page);
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toBeHidden();
  await openDrawer(page);
  await page.mouse.click(1000, 450); // the backdrop, outside the drawer
  await expect(drawer(page)).toBeHidden();

  // ---- language: English and back ----
  await openDrawer(page);
  await option(page, "language", "en").click();
  await page.waitForURL(/\/en\/?$/);
  await expect.poll(async () => (await htmlState(page)).lang).toBe("en");
  state = await htmlState(page);
  expect(state.dir).toBe("ltr");
  await expect(page.locator("header nav li[aria-current=page]")).toHaveText("Dashboard");
  await expect(drawer(page)).toBeHidden(); // the page is rendered again in the other language
  await expect(topbarButton(page)).toHaveAttribute("aria-label", "Settings");
  await openDrawer(page);
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  const enBox = (await drawer(page).boundingBox())!;
  expect(Math.round(enBox.x + enBox.width)).toBe(1440); // right side in English
  await expect(radio(page, "language", "en")).toBeChecked();
  await expect(drawer(page)).toContainText("Appearance");
  await expect(drawer(page)).toContainText("Changes apply instantly");
  await expect(option(page, "language", "ar")).toContainText("العربية");
  await snap(page, "drawer-english", "overlay");
  await option(page, "language", "ar").click();
  await page.waitForURL(/\/ar\/?$/);
  await expect.poll(async () => (await htmlState(page)).lang).toBe("ar");
  expect((await htmlState(page)).dir).toBe("rtl");
  await expect(page.locator("header nav li[aria-current=page]")).toHaveText("لوحة التحكم");
  // Language switch keeps the query and the page.
  await page.goto("/ar/bookings?status=1");
  await openDrawer(page);
  await option(page, "language", "en").click();
  await page.waitForURL(/\/en\/bookings\?status=1$/);
  await openDrawer(page);
  await option(page, "language", "ar").click();
  await page.waitForURL(/\/ar\/bookings\?status=1$/);
  await page.goto("/ar");

  // ---- appearance: dark at once, saved, rendered by the server ----
  await openDrawer(page);
  await pickTheme(page, "dark");
  state = await htmlState(page);
  expect(state.dark).toBe(true);
  expect(state.colorScheme).toBe("dark");
  expect(state.body).toBe(DARK_BACKGROUND);
  expect(state.primary).toBe(accentOf("brand").dark);
  expect(await cookieOf(context, THEME_COOKIE)).toBe("dark");
  await expect(drawer(page)).toBeVisible(); // stays open: choices apply without closing
  await expect(drawer(page)).toHaveCSS("background-color", "rgb(33, 31, 39)"); // night-850 card
  await snap(page, "drawer-dark", "overlay");
  await snap(page, "drawer-dark-panel", drawer(page));
  await closeWithX(page);
  await snap(page, "dashboard-dark");
  expect(await serverHtmlTag(page, "/ar")).toMatch(/class="[^"]*\bdark\b[^"]*"/);
  await page.reload();
  state = await htmlState(page);
  expect(state.dark).toBe(true);
  expect(state.body).toBe(DARK_BACKGROUND);
  await bookingsWithRows(page);
  expect((await htmlState(page)).dark).toBe(true);
  await snap(page, "bookings-dark");
  await openDrawer(page);
  await expect(radio(page, "theme", "dark")).toBeChecked();
  await pickTheme(page, "light");
  state = await htmlState(page);
  expect(state.dark).toBe(false);
  expect(state.colorScheme).toBe("light");
  expect(state.body).toBe(LIGHT_BACKGROUND);
  expect(await cookieOf(context, THEME_COOKIE)).toBe("light");
  await closeWithX(page);
  expect(await serverHtmlTag(page, "/ar/bookings")).not.toMatch(/class="[^"]*\bdark\b/);
  await page.goto("/ar");

  // ---- colours: every swatch, in the design's order ----
  for (const accent of ACCENTS) {
    await openDrawer(page);
    await pickAccent(page, accent.key);
    await expect(option(page, "accent", accent.key)).toHaveAttribute("data-checked", "");
    await expect(drawer(page).locator('[data-preference="accent"] [data-checked]')).toHaveCount(1);
    // The check mark is on the chosen swatch only.
    await expect(drawer(page).locator('[data-preference="accent"] label svg')).toHaveCount(1);
    await expect(option(page, "accent", accent.key).locator("svg")).toHaveCount(1);
    await expectAccent(page, accent.key, false);
    expect(await cookieOf(context, ACCENT_COOKIE)).toBe(accent.key);
    await snap(page, `drawer-accent-${accent.key}`, drawer(page));
    await closeWithX(page);
    await page.reload();
    await expectAccent(page, accent.key, false);
    const tag = await serverHtmlTag(page, "/ar");
    if (accent.key === "brand") expect(tag).not.toContain("data-accent");
    else expect(tag).toContain(`data-accent="${accent.key}"`);
    if (accent.key === "turquoise" || accent.key === "pink") {
      await snap(page, `dashboard-${accent.key}`);
      await bookingsWithRows(page);
      await expectAccent(page, accent.key, false);
      await snap(page, `bookings-${accent.key}`);
      await page.goto("/ar");
    }
  }

  // ---- dark + a colour: survive a reload, other pages and the other language ----
  await openDrawer(page);
  await pickTheme(page, "dark");
  await pickAccent(page, "violet");
  await expectAccent(page, "violet", true);
  await closeWithX(page);
  await page.reload();
  state = await htmlState(page);
  expect(state).toMatchObject({ dark: true, accent: "violet", primary: "#bda9ff" });
  await openDrawer(page);
  await expect(radio(page, "theme", "dark")).toBeChecked();
  await expect(radio(page, "accent", "violet")).toBeChecked();
  await closeWithX(page);
  await snap(page, "dashboard-dark-violet");
  await page.goto("/en/bookings");
  state = await htmlState(page);
  expect(state).toMatchObject({ lang: "en", dark: true, accent: "violet" });
  await expectAccent(page, "violet", true);
  // Every accent in dark keeps a readable primary.
  await page.goto("/ar");
  for (const accent of ACCENTS) {
    await openDrawer(page);
    await pickAccent(page, accent.key);
    await expectAccent(page, accent.key, true);
    await closeWithX(page);
  }

  // ---- phone width: ☰ opens the sidebar; its الإعدادات row opens the drawer ----
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(topbarButton(page)).toBeHidden();
  await page.locator('header button[aria-controls="admin-drawer"]').click();
  const sidebar = page.locator("#admin-drawer");
  await expect(sidebar).toBeVisible();
  await expect(sidebar).toContainText("تسجيل الخروج");
  // The account block is at the bottom of the sidebar: show it in the picture.
  await sidebar.getByRole("button", { name: "الإعدادات" }).scrollIntoViewIfNeeded();
  await snap(page, "phone-sidebar-account", "overlay");
  await sidebar.getByRole("button", { name: "الإعدادات" }).click();
  await expect(sidebar).toBeHidden();
  await slidIn(page);
  const phoneBox = (await drawer(page).boundingBox())!;
  expect(Math.round(phoneBox.x)).toBe(0);
  expect(Math.round(phoneBox.width)).toBe(300);
  await pickTheme(page, "light");
  await pickAccent(page, "brand");
  expect(await htmlState(page)).toMatchObject({ dark: false, accent: null, primary: "#5a409b" });
  // Colours fade (120 ms): the old choice (dark yellow) is plain again, light brand soft shade.
  await expect(option(page, "accent", "yellow")).toHaveCSS("border-top-color", rgb("#eeeaf2"));
  await expect(option(page, "language", "ar")).toHaveCSS("background-color", rgb("#f4f0fa"));
  await snap(page, "phone-drawer", "overlay");
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toBeHidden();

  // ---- back to the defaults, saved ----
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  expect(await htmlState(page)).toMatchObject({ dark: false, accent: null, primary: "#5a409b" });
  expect(await cookieOf(context, THEME_COOKIE)).toBe("light");
  expect(await cookieOf(context, ACCENT_COOKIE)).toBe("brand");

  expect(cspViolations, cspViolations.join("\n")).toEqual([]);
});
