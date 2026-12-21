import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { AdminShell } from "@/components/shell/admin-shell";
import {
  ACCENT_COOKIE,
  ACCENTS,
  DEFAULT_PREFERENCES,
  htmlAttributesOf,
  preferenceCookie,
  readPreferences,
  THEME_COOKIE,
  type Preferences,
} from "@/lib/preferences";
import { countOf, render } from "@/test/render";
import { PreferencesDrawer } from "./preferences-drawer";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/auth-actions", () => ({ logoutAction: async () => {} }));

const cookieJar = (values: Record<string, string>) => ({
  get: (name: string) => (name in values ? { value: values[name] as string } : undefined),
});

describe("preferences cookies", () => {
  it("defaults to light and the brand colour", () => {
    expect(readPreferences(cookieJar({}))).toEqual({ theme: "light", accent: "brand" });
    expect(DEFAULT_PREFERENCES).toEqual({ theme: "light", accent: "brand" });
  });

  it("reads the saved theme and accent, and ignores unknown values", () => {
    expect(
      readPreferences(cookieJar({ [THEME_COOKIE]: "dark", [ACCENT_COOKIE]: "turquoise" })),
    ).toEqual({ theme: "dark", accent: "turquoise" });
    expect(
      readPreferences(cookieJar({ [THEME_COOKIE]: "sepia", [ACCENT_COOKIE]: "red;x=1" })),
    ).toEqual({ theme: "light", accent: "brand" });
  });

  it("maps to the <html> class and data-accent (none for the default colour)", () => {
    expect(htmlAttributesOf({ theme: "dark", accent: "pink" })).toEqual({
      dark: true,
      accent: "pink",
    });
    expect(htmlAttributesOf({ theme: "light", accent: "brand" })).toEqual({
      dark: false,
      accent: undefined,
    });
  });

  it("stores a preference for a year on the whole site, Secure on https", () => {
    expect(preferenceCookie(THEME_COOKIE, "dark", false)).toBe(
      "withu_admin_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax",
    );
    expect(preferenceCookie(ACCENT_COOKIE, "violet", true)).toBe(
      "withu_admin_accent=violet; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
    );
  });
});

describe("preferences drawer", () => {
  const drawer = (initial: Preferences = DEFAULT_PREFERENCES) => (
    <PreferencesDrawer open={false} onClose={() => {}} initial={initial} />
  );

  it("renders the design's sections, options and footer in Arabic, in order", () => {
    const html = render(drawer());
    expect(html).toContain('id="admin-preferences"');
    expect(html).toMatch(/<dialog[^>]*>/);
    expect(html).not.toMatch(/<dialog[^>]*\sopen/);
    const order = [
      "الإعدادات",
      "اللغات",
      "العربية",
      "English",
      "المظهر",
      "فاتح",
      "داكن",
      "الألوان",
      "الهوية",
      "أسود",
      "فيروزي",
      "بنفسجي",
      "وردي",
      "أصفر",
      "تُطبق التغييرات مباشرة",
    ];
    const positions = order.map((text) => html.indexOf(text));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(html).toContain('aria-label="إغلاق الإعدادات"');
    expect(countOf(html, 'role="radiogroup"')).toBe(3);
    expect(countOf(html, 'type="radio"')).toBe(2 + 2 + ACCENTS.length);
    expect(html).not.toContain("style=");
  });

  it("checks the current language, theme and accent", () => {
    const html = render(drawer({ theme: "dark", accent: "violet" }));
    const checked = [...html.matchAll(/<input[^>]*checked=""[^>]*>/g)].map(
      (m) => /value="([^"]+)"/.exec(m[0])?.[1],
    );
    expect(checked).toEqual(["ar", "dark", "violet"]);
    expect(countOf(html, "data-checked")).toBe(3);
  });

  it("shows each swatch in its own colour and pins each preview to its theme", () => {
    const html = render(drawer());
    for (const accent of ACCENTS) expect(html).toContain(`data-accent="${accent}"`);
    expect(html).toMatch(/<span[^>]*dir="ltr"[^>]*class="light /);
    expect(html).toMatch(/<span[^>]*dir="ltr"[^>]*class="dark /);
  });

  it("renders in English", () => {
    const html = render(drawer(), "en");
    for (const text of ["Settings", "Languages", "Appearance", "Colors", "Turquoise", "Pink"]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("العربية");
    expect(html).toContain("Changes apply instantly");
  });
});

describe("admin shell with the preferences drawer", () => {
  const shell = () =>
    render(
      <AdminShell
        badges={{}}
        workspaces={[
          { key: "admin", title: "مساحة الادمن", subtitle: "", initial: "W", href: "/ar" },
        ]}
        currentWorkspace="admin"
        signedInAs="مسجّل الدخول كـ مدير"
        preferences={{ theme: "light", accent: "brand" }}
      >
        <p>page</p>
      </AdminShell>,
    );

  it("opens the drawer from the topbar ☰ (lg+) and keeps ☰ for the sidebar below lg", () => {
    const html = shell();
    expect(html).toMatch(
      /<button[^>]*aria-label="الإعدادات"[^>]*aria-controls="admin-preferences"/,
    );
    expect(html).toContain('aria-controls="admin-drawer"');
    expect(html).not.toContain("admin-account-menu");
  });

  it("puts the account block (preferences row, sign out) under the desktop sidebar", () => {
    const html = shell();
    expect(html).toContain("مسجّل الدخول كـ مدير");
    expect(html).toContain("تسجيل الخروج");
    expect(countOf(html, 'aria-controls="admin-preferences"')).toBe(2);
    expect(html).not.toContain("style=");
  });
});

describe("admin-themes.css", () => {
  const css = readFileSync(
    new URL("../../../../../packages/theme/admin-themes.css", import.meta.url),
    "utf8",
  );
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    expect(start, selector).toBeGreaterThanOrEqual(0);
    return css.slice(start, css.indexOf("}", start));
  };
  const tokens = (body: string) => [...body.matchAll(/^\s+(--[\w-]+):/gm)].map((m) => m[1]);

  it("has a palette for every accent, with the design's swatch colours as step 600", () => {
    // The design's swatches as hex digits: colour literals belong in packages/theme only.
    const swatches: Record<string, string> = {
      black: "171717",
      turquoise: "0d9289",
      violet: "783de8",
      pink: "d91d53",
      yellow: "b77f00",
    };
    expect(block('[data-accent="brand"]')).toContain("--tint-600: var(--brand-600)");
    for (const accent of ACCENTS.filter((a) => a !== "brand")) {
      const body = block(`[data-accent="${accent}"]`);
      expect(body).toContain(`--tint-600: #${swatches[accent]};`);
      expect(tokens(body).filter((t) => /^--tint-\d+$/.test(t ?? ""))).toHaveLength(10);
    }
  });

  it("gives the dark theme a value for every token of the light one", () => {
    const light = tokens(block(".light"));
    const dark = tokens(block(".dark"));
    expect(light.length).toBeGreaterThan(25);
    expect(dark).toEqual(light);
  });

  it("is imported by the admin app only", () => {
    const admin = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
    const web = readFileSync(
      new URL("../../../../web/src/app/globals.css", import.meta.url),
      "utf8",
    );
    expect(admin).toContain('@import "@withu/theme/admin-themes.css"');
    expect(web).not.toContain("admin-themes");
  });
});
