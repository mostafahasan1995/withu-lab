import { existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { countOf, linkTag, render } from "@/test/render";
import { navigationState } from "@/test/navigation-mock";
import { AdminShell } from "./admin-shell";
import { adminNav, currentPage, isActive, routes } from "./nav";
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
      ["employees", "warehouse", "references"],
      ["statements", "payments", "invoices"],
      ["settings"],
    ]);
  });

  it("has a page file for every route", () => {
    const app = new URL("../../app/[locale]/(app)/", import.meta.url).pathname;
    for (const path of Object.values(routes)) {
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
    expect(countOf(html, "<li")).toBe(12);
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
    expect(html).toContain('aria-controls="admin-drawer"');
    // The drawer is closed until the menu button is pressed.
    expect(html).not.toContain('id="admin-drawer"');
    expect(html).not.toContain("style=");
  });
});
