import { existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { countOf, linkTag, render } from "@/test/render";
import { navigationState } from "@/test/navigation-mock";
import { AdminShell } from "./admin-shell";
import { adminNav, breadcrumbOf, currentPage, isActive, routes, settingsRoutes } from "./nav";
import { SidebarContent } from "./sidebar";
import type { Workspace } from "./workspace-switcher";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/auth-actions", () => ({ logoutAction: async () => {} }));

const admin: Workspace = {
  key: "admin",
  title: "مساحة الادمن",
  subtitle: "إدارة المنصة",
  initial: "W",
  href: "/ar",
};

beforeEach(() => {
  navigationState.pathname = "/";
});

describe("admin nav config", () => {
  it("has the design's groups and items, in order", () => {
    expect(adminNav.map((g) => g.items.map((i) => i.key))).toEqual([
      ["dashboard"],
      ["properties", "bookings", "amenities", "customers"],
      // "الإعدادات" sits right after "الوظائف" under "التشغيل والإدارة", like the design.
      ["employees", "settings", "warehouse", "references"],
      ["statements", "payments", "invoices"],
    ]);
  });

  it("opens الإعدادات to the batch-5 pages, in the design's order, on the fixed routes", () => {
    const settings = adminNav.flatMap((g) => g.items).find((i) => i.key === "settings");
    expect(settings?.href).toBe("/settings");
    expect(settings?.children).toEqual([
      { key: "banners", href: "/settings/banners" },
      { key: "privacy", href: "/settings/privacy" },
      { key: "terms", href: "/settings/terms" },
      { key: "contactUs", href: "/settings/contact-us" },
      { key: "contactMessages", href: "/settings/contact-messages" },
      { key: "footer", href: "/settings/footer" },
    ]);
    // No other item has pages under it.
    expect(adminNav.flatMap((g) => g.items).filter((i) => i.children)).toHaveLength(1);
  });

  it("has a page file for every route (privacy, terms and contact-us are built on their own branch)", () => {
    const app = new URL("../../app/[locale]/(app)/", import.meta.url).pathname;
    const built = [
      ...Object.values(routes),
      settingsRoutes.banners,
      settingsRoutes.footer,
      settingsRoutes.contactMessages,
    ];
    for (const path of built) {
      expect(existsSync(`${app}${path === "/" ? "" : path.slice(1)}/page.tsx`), path).toBe(true);
    }
  });

  it("marks the current section active ('/' only on itself)", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/bookings", "/")).toBe(false);
    expect(isActive("/bookings/42", "/bookings")).toBe(true);
    expect(isActive("/bookingsx", "/bookings")).toBe(false);
    expect(currentPage("/payments")?.key).toBe("payments");
    expect(currentPage("/bookings/42")?.key).toBe("bookings");
    expect(currentPage("/unknown")).toBeUndefined();
    expect(currentPage("/settings/banners")?.key).toBe("banners");
    expect(currentPage("/settings/contact-us")?.key).toBe("contactUs");
    expect(currentPage("/settings")?.key).toBe("settings");
  });

  it("names the page and the item it sits under for the breadcrumb", () => {
    expect(breadcrumbOf("/settings/banners")).toEqual(["banners", "settings"]);
    expect(breadcrumbOf("/settings/footer")).toEqual(["footer", "settings"]);
    expect(breadcrumbOf("/settings/privacy")).toEqual(["privacy", "settings"]);
    expect(breadcrumbOf("/settings/terms")).toEqual(["terms", "settings"]);
    expect(breadcrumbOf("/settings/contact-us")).toEqual(["contactUs", "settings"]);
    expect(breadcrumbOf("/settings/contact-messages")).toEqual(["contactMessages", "settings"]);
    expect(breadcrumbOf("/bookings/42")).toEqual(["bookings"]);
    expect(breadcrumbOf("/unknown")).toEqual([]);
  });
});

describe("sidebar", () => {
  const sidebar = () => (
    <SidebarContent badges={{ bookings: 3 }} workspaces={[admin]} currentWorkspace="admin" />
  );

  it("renders the logo, the workspace card, group titles and every item in Arabic", () => {
    const html = render(sidebar());
    expect(html).toContain('aria-label="ويذ يو"');
    expect(html).toContain('data-testid="workspace-card"');
    expect(html).toContain("مساحة الادمن");
    expect(html).toContain("إدارة المنصة");
    for (const title of ["نظرة عامة", "إدارة الإقامات", "التشغيل والإدارة", "المعاملات المالية"]) {
      expect(html).toContain(title);
    }
    for (const label of ["لوحة التحكم", "عقاراتي ووحداتي", "القوائم والإعدادات المرجعية"]) {
      expect(html).toContain(label);
    }
    // 12 items (الإعدادات included) and its 6 pages (the contact messages included).
    expect(countOf(html, "<li")).toBe(18);
    expect(html).toContain("الإعدادات");
    expect(html).toContain("رسائل تواصل معنا");
  });

  it("lists the settings pages under الإعدادات, open on one of them", () => {
    navigationState.pathname = "/payments";
    const closed = render(sidebar());
    expect(closed).toMatch(/<details data-nav-parent="settings">/);
    for (const label of ["البنرات", "سياسة الخصوصية", "الشروط والاحكام", "تواصل معنا", "الفوتر"]) {
      expect(closed).toContain(`>${label}</span>`);
    }

    navigationState.pathname = "/settings/banners";
    const html = render(sidebar());
    expect(html).toMatch(/<details open="" data-nav-parent="settings">/);
    expect(countOf(html, 'aria-current="page"')).toBe(1);
    expect(linkTag(html, "/settings/banners")).toContain('aria-current="page"');
    for (const href of [
      "/settings/privacy",
      "/settings/terms",
      "/settings/contact-us",
      "/settings/footer",
    ]) {
      expect(linkTag(html, href), href).not.toContain("aria-current");
    }
    // The design's order: banners, privacy, terms, contact us, footer.
    const at = (href: string) => html.indexOf(`href="${href}"`);
    expect(at("/settings/banners")).toBeLessThan(at("/settings/privacy"));
    expect(at("/settings/privacy")).toBeLessThan(at("/settings/terms"));
    expect(at("/settings/terms")).toBeLessThan(at("/settings/contact-us"));
    expect(at("/settings/contact-us")).toBeLessThan(at("/settings/footer"));
    // Right after "الموظفون" (employees) and before the warehouse.
    expect(at("/employees")).toBeLessThan(html.indexOf('data-nav-parent="settings"'));
    expect(html.indexOf('data-nav-parent="settings"')).toBeLessThan(at("/warehouse"));
  });

  it("marks only the current page with aria-current", () => {
    navigationState.pathname = "/payments";
    const html = render(sidebar());
    expect(countOf(html, 'aria-current="page"')).toBe(1);
    expect(linkTag(html, "/payments")).toContain('aria-current="page"');
    expect(linkTag(html, "/")).toContain('href="/"');
    expect(linkTag(html, "/")).not.toContain("aria-current");
  });

  it("shows the bookings badge with an accessible label", () => {
    const html = render(sidebar());
    expect(html).toContain('aria-label="3 بانتظار الإجراء"');
  });

  it("renders in English", () => {
    const html = render(sidebar(), "en");
    expect(html).toContain("Properties &amp; units");
    expect(html).toContain("Finance");
  });
});

describe("admin shell", () => {
  it("renders sidebar, breadcrumb, search with Ctrl K, two notification buttons and the menu", () => {
    navigationState.pathname = "/bookings";
    const html = render(
      <AdminShell
        badges={{}}
        workspaces={[admin]}
        currentWorkspace="admin"
        signedInAs="مسجّل الدخول كـ مدير"
      >
        <p>page body</p>
      </AdminShell>,
    );
    expect(html).toContain("<p>page body</p>");
    expect(html).toMatch(/<li[^>]*aria-current="page"[^>]*>الحجوزات<\/li>/);
    expect(html).toContain('placeholder="ابحث عن حجز أو عقار..."');
    expect(html).toContain("Ctrl K");
    expect(html).toContain('aria-label="الإشعارات"');
    expect(html).toContain('aria-label="التنبيهات"');
    // Notifications and alerts have their own icons (QA A1).
    const icon = (label: string) =>
      new RegExp(`aria-label="${label}"[^>]*>(<svg[\\s\\S]*?</svg>)`).exec(html)?.[1];
    expect(icon("الإشعارات")).toBeTruthy();
    expect(icon("التنبيهات")).toBeTruthy();
    expect(icon("الإشعارات")).not.toBe(icon("التنبيهات"));
    expect(html).toContain('aria-controls="admin-drawer"');
    // The drawer is closed until the menu button is pressed.
    expect(html).not.toContain('id="admin-drawer"');
    expect(html).not.toContain("style=");
  });

  it("names a settings page and الإعدادات in the breadcrumb", () => {
    navigationState.pathname = "/settings/footer";
    const html = render(
      <AdminShell badges={{}} workspaces={[admin]} currentWorkspace="admin" signedInAs="x">
        <p>page body</p>
      </AdminShell>,
    );
    expect(html).toMatch(/<li[^>]*aria-current="page"[^>]*>الفوتر<\/li>/);
    expect(html).toMatch(/<li class="[^"]*text-muted-foreground[^"]*">الإعدادات<\/li>/);
  });
});
