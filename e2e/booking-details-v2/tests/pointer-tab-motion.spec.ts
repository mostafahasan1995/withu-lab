import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { businessToken, closeDb, mobile, one, openDb, rows, signIn } from "./helpers";

/**
 * App-wide pointer cursor and tab motion (fix/web-pointer-tab-motion), in Arabic at 1440 px:
 * 1. the computed cursor: pointer on links, buttons, a <summary>, a select, a label[for], a
 *    role="switch" and a role="tab"; "not allowed" on a disabled control;
 * 2. the contracts status tabs: one underline slides from the old tab to the new one (sampled
 *    every frame), the list under the tabs is mounted again and fades in, hover / focus / pressed
 *    states, and nothing moves with prefers-reduced-motion;
 * 3. a pill bar (properties status) grows the new pill in; a segmented bar (sign-in method)
 *    slides its raised card.
 * Shots (before / during / after) go to shots-motion/; the videos show every switch.
 */

const SHOTS = path.resolve(__dirname, "..", "shots-motion");
const OWNER = mobile("7");
let owner = { token: "", id: "" };

let shot = 0;
async function snap(target: Page | Locator, name: string) {
  shot += 1;
  const file = path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`);
  if ("goto" in target) await target.screenshot({ path: file });
  else await target.screenshot({ path: file });
}

const cursorOf = (locator: Locator) => locator.evaluate((el) => getComputedStyle(el).cursor);

/**
 * Clicks `tab` and records, every animation frame for `ms`, the left / right of the bar's
 * sliding marker (`::after`) and of the active tab.
 */
async function recordSlide(page: Page, bar: Locator, tab: Locator, ms = 1500) {
  await bar.evaluate((el, duration) => {
    const samples: { t: number; left: number; right: number; active: string | null }[] = [];
    (window as unknown as { __slide: typeof samples }).__slide = samples;
    const start = performance.now();
    const box = el.getBoundingClientRect();
    const frame = () => {
      const after = getComputedStyle(el, "::after");
      const active = el.querySelector('[aria-current]:not([aria-current="false"]), [aria-selected="true"]');
      samples.push({
        t: performance.now() - start,
        left: parseFloat(after.left),
        right: box.width - parseFloat(after.right),
        active: active?.textContent ?? null,
      });
      if (performance.now() - start < duration) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }, ms);
  await tab.click();
  await page.waitForTimeout(ms + 200);
  return page.evaluate(() => (window as unknown as { __slide: { t: number; left: number; right: number; active: string | null }[] }).__slide);
}

/** Left / right of an element inside the bar, in the bar's own coordinates. */
async function spanIn(bar: Locator, item: Locator) {
  const [b, i] = [await bar.boundingBox(), await item.boundingBox()];
  return { left: i!.x - b!.x, right: i!.x - b!.x + i!.width };
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  await openDb();
  owner = await businessToken(OWNER);
  // Two active contracts and one inactive one, so each status tab lists something different.
  for (const [name, active] of [
    ["عقد الإيجار القياسي", true],
    ["عقد الإيجار الشهري", true],
    ["عقد قديم", false],
  ] as const) {
    await rows(
      `INSERT INTO contracts (id, name, description, active, content, user_id, updated_at)
       VALUES (gen_random_uuid(), $1, 'e2e', $2, '<p>نص العقد</p>', $3, now())`,
      [name, active, owner.id],
    );
  }
  expect((await one("SELECT count(*)::int AS n FROM contracts WHERE user_id = $1", [owner.id])).n).toBe(3);
});

test.afterAll(async () => {
  await closeDb();
});

test("1. pointer on clickables, not-allowed on disabled ones", async ({ page }) => {
  await signIn(page, OWNER, "/ar/business/contracts");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const checks: [string, Locator, string][] = [
    ["a link (status tab)", page.locator('[data-status-tab="active"]'), "pointer"],
    ["a link button (add contract)", page.locator("main a[href$='/contracts/new']").first(), "pointer"],
    ["a <summary> (sort menu)", page.locator("main summary").first(), "pointer"],
    ["a role=switch button", page.locator("[data-contract-switch]").first(), "pointer"],
    ["a header <button>", page.locator("header button:visible").first(), "pointer"],
    ["a disabled pager edge (aria-disabled)", page.locator('main [aria-disabled="true"]').first(), "not-allowed"],
  ];
  for (const [what, locator, cursor] of checks) {
    await expect(locator, what).toBeVisible();
    expect(await cursorOf(locator), what).toBe(cursor);
  }
  // A plain <button> keeps the pointer even though Tailwind's preflight leaves it on "default",
  // and a disabled one says "not allowed".
  const made = await page.evaluate(() => {
    const host = document.querySelector("main")!;
    const make = (html: string) => {
      const wrap = document.createElement("div");
      wrap.innerHTML = html;
      host.append(wrap);
      return wrap.firstElementChild as HTMLElement;
    };
    const cursor = (el: Element) => getComputedStyle(el).cursor;
    const result = {
      button: cursor(make("<button type='button'>x</button>")),
      disabledButton: cursor(make("<button type='button' disabled>x</button>")),
      select: cursor(make("<select><option>x</option></select>")),
      labelFor: cursor(make("<label for='e2e-x'>x</label>")),
      checkbox: cursor(make("<input type='checkbox'>")),
      textInput: cursor(make("<input type='text'>")),
      roleTab: cursor(make("<div role='tab'>x</div>")),
      paragraph: cursor(make("<p>x</p>")),
    };
    return result;
  });
  expect(made).toEqual({
    button: "pointer",
    disabledButton: "not-allowed",
    select: "pointer",
    labelFor: "pointer",
    checkbox: "pointer",
    textInput: "text",
    roleTab: "pointer",
    paragraph: "auto",
  });
  await page.locator('[data-status-tab="active"]').hover();
  await snap(page, "pointer-over-a-tab");
});

test("2. contracts tabs: the underline slides, the list fades in; hover, focus, press; reduced motion", async ({
  page,
}) => {
  await signIn(page, OWNER, "/ar/business/contracts");
  const bar = page.locator("ul.tab-bar");
  const all = page.locator('[data-status-tab="all"]');
  const active = page.locator('[data-status-tab="active"]');
  const inactive = page.locator('[data-status-tab="inactive"]');
  await expect(all).toHaveAttribute("aria-current", "page");
  await expect(page.locator("main tbody tr")).toHaveCount(3);
  const card = page.locator('section[aria-labelledby="contracts-card-title"]');
  await snap(card, "tabs-before-all");

  // The marker sits under "الكل" at first.
  const marker = await bar.evaluate((el) => {
    const after = getComputedStyle(el, "::after");
    return { left: parseFloat(after.left), height: after.height, colour: after.backgroundColor, duration: after.transitionDuration };
  });
  const fromSpan = await spanIn(bar, all);
  expect(Math.abs(marker.left - fromSpan.left)).toBeLessThan(2);
  expect(marker.height).toBe("2px");
  expect(marker.duration).toMatch(/0\.2s|200ms/);

  // Hover an inactive tab: a quiet underline preview; press: a short press-in.
  await inactive.hover();
  await page.waitForTimeout(300);
  expect(await inactive.evaluate((el) => getComputedStyle(el).boxShadow)).toContain("inset");
  await snap(card, "tabs-hover-inactive");
  await page.mouse.down();
  await page.waitForTimeout(250);
  expect(await inactive.evaluate((el) => getComputedStyle(el).transform)).toMatch(/^matrix\(0\.97/);
  // Released away from the tab: no click, the tab stays "الكل".
  await page.mouse.move(0, 0);
  await page.mouse.up();
  await page.waitForTimeout(300);
  await expect(all).toHaveAttribute("aria-current", "page");

  // Mark the old list, then switch to "فعال" and sample the marker every frame.
  await page.locator("[data-tab-panel]").evaluate((el) => el.setAttribute("data-old-panel", "1"));
  const samples = await recordSlide(page, bar, active);
  await page.waitForURL(/status=active/);
  await expect(active).toHaveAttribute("aria-current", "page");
  await expect(page.locator("main tbody tr")).toHaveCount(2);
  const toSpan = await spanIn(bar, active);
  const lefts = samples.map((s) => s.left).filter((v) => Number.isFinite(v));
  const first = lefts[0]!;
  const last = lefts[lefts.length - 1]!;
  expect(Math.abs(first - fromSpan.left)).toBeLessThan(2);
  expect(Math.abs(last - toSpan.left)).toBeLessThan(2);
  // Slid: several frames strictly between the old and the new place (not a jump).
  const lo = Math.min(first, last) + 1;
  const hi = Math.max(first, last) - 1;
  const between = lefts.filter((v) => v > lo && v < hi).length;
  console.log(`slide: ${lefts.length} frames sampled, ${between} between the two tabs`);
  expect(between).toBeGreaterThanOrEqual(1);
  // The list under the tabs is a new element and runs the fade/slide-in.
  await expect(page.locator("[data-old-panel]")).toHaveCount(0);
  expect(await page.locator("[data-tab-panel]").evaluate((el) => getComputedStyle(el).animationName)).toBe("tab-panel-in");
  await snap(card, "tabs-after-active");

  // Mid-slide shot: switch back to "الكل" and shoot right away.
  await all.click();
  await expect(all).toHaveAttribute("aria-current", "page");
  await snap(card, "tabs-during-slide-back");
  await page.waitForTimeout(400);
  await snap(card, "tabs-back-on-all");

  // Keyboard: the focused tab shows the focus outline.
  await all.focus();
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const s = getComputedStyle(el);
    return { tab: el.getAttribute("data-status-tab"), outline: s.outlineStyle, width: s.outlineWidth };
  });
  expect(focused.tab).toBe("active");
  expect(focused.outline).not.toBe("none");
  await snap(card, "tabs-keyboard-focus");

  // prefers-reduced-motion: no slide, no fade.
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await bar.evaluate((el) => getComputedStyle(el, "::after").transitionDuration)).toBe("0s");
  expect(await page.locator("[data-tab-panel]").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // No inline style anywhere in the tab bar (CSP).
  expect(await bar.locator("[style]").count()).toBe(0);
  expect(await bar.getAttribute("style")).toBeNull();
  expect(await page.locator("[data-tab-panel]").getAttribute("style")).toBeNull();
});

test("3. a pill bar grows the new pill in; the sign-in segmented control slides", async ({ page }) => {
  await signIn(page, OWNER, "/ar/business/properties");
  const pills = page.locator("ul.tab-bar-pill");
  await expect(pills).toBeVisible();
  const second = pills.locator("[data-status-tab]").nth(1);
  await second.click();
  await expect(second).toHaveAttribute("aria-current", "page");
  expect(await second.evaluate((el) => getComputedStyle(el).animationName)).toBe("tab-pill-in");
  expect(await page.locator("[data-tab-panel]").evaluate((el) => getComputedStyle(el).animationName)).toBe("tab-panel-in");
  await snap(pills, "pill-bar-after-switch");

  // Signed out: the sign-in page's phone / e-mail method switch.
  await page.context().clearCookies();
  await page.goto("/ar/login/user");
  const segment = page.locator("nav.tab-bar-segment");
  await expect(segment).toBeVisible();
  const email = segment.locator("a").nth(1);
  const fromSpan = await spanIn(segment, segment.locator("a").nth(0));
  await snap(segment, "segment-before-phone");
  const samples = await recordSlide(page, segment, email);
  await expect(email).toHaveAttribute("aria-current", "page");
  const toSpan = await spanIn(segment, email);
  const lefts = samples.map((s) => s.left).filter((v) => Number.isFinite(v));
  expect(Math.abs(lefts[0]! - fromSpan.left)).toBeLessThan(2);
  expect(Math.abs(lefts[lefts.length - 1]! - toSpan.left)).toBeLessThan(2);
  const lo = Math.min(fromSpan.left, toSpan.left) + 1;
  const hi = Math.max(fromSpan.left, toSpan.left) - 1;
  const between = lefts.filter((v) => v > lo && v < hi).length;
  console.log(`slide: ${lefts.length} frames sampled, ${between} between the two tabs`);
  expect(between).toBeGreaterThanOrEqual(1);
  await snap(segment, "segment-after-email");
  await snap(page, "sign-in-email-method");
});
