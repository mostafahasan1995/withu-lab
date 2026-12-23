import { existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockOverview } from "@/lib/business/overview";
import type { OverviewData } from "@/lib/business/types";
import { navigationState } from "@/test/navigation-mock";
import { countOf, linkTag, render } from "@/test/render";
import ar from "../../../messages/ar.json";
import en from "../../../messages/en.json";
import { OverviewView } from "./overview/overview-view";
import { BusinessShell } from "./shell/business-shell";
import { businessNav, businessRoutes, currentPage, isActive } from "./shell/nav";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/auth-actions", () => ({ logoutAction: async () => {} }));

const workspace = { title: "مساحة المالك", subtitle: "حساب أعمال", initial: "م" };

function keys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

beforeEach(() => {
  navigationState.pathname = "/business";
});

describe("business messages", () => {
  it("has the same keys in Arabic and English", () => {
    expect(keys(en.web.business).sort()).toEqual(keys(ar.web.business).sort());
  });
});

describe("business nav", () => {
  it("has the pages and the batch-4 sections in the design's order, each business route with a page file", () => {
    expect(businessNav.map((i) => i.key)).toEqual([
      "overview",
      "bookings",
      "properties",
      "terms",
      "contracts",
      "pricing",
      "calendar",
      "reviews",
      "customers",
      "chat",
      "hr",
      "hrNotifications",
      "financialTransactionsSection",
      "accountStatement",
      "payments",
      "accountingSection",
      "journals",
      "purchases",
      "custody",
      "suppliers",
      "costCenters",
      "accountingSettings",
      "eInvoicingSection",
      "eInvoices",
      "bankAccounts",
      "inventorySection",
      "inventory",
      "accountSettingsSection",
      "personal",
      "security",
      "location",
      "branding",
      "notifications",
    ]);
    const app = new URL("../../app/[locale]/", import.meta.url).pathname;
    for (const path of Object.values(businessRoutes)) {
      // The overview sits in a route group: its loading.tsx covers only that page.
      const page = path === businessRoutes.overview ? `${path}/(overview)` : path;
      expect(existsSync(`${app}${page.slice(1)}/page.tsx`), path).toBe(true);
    }
  });

  it("marks the current section ('/business' only on itself)", () => {
    expect(isActive("/business", "/business")).toBe(true);
    expect(isActive("/business/bookings", "/business")).toBe(false);
    expect(isActive("/business/bookings", "/business/bookings")).toBe(true);
    expect(currentPage("/business/bookings")?.key).toBe("bookings");
    expect(currentPage("/business/properties/abc/units/new")?.key).toBe("properties");
    expect(currentPage("/business/contracts/abc/edit")?.key).toBe("contracts");
    expect(currentPage("/business/pricing/coupons")?.key).toBe("coupons");
    expect(currentPage("/business/pricing/deals")?.key).toBe("deals");
    expect(currentPage("/business/calendar")?.key).toBe("calendar");
    expect(currentPage("/business/reviews/units")?.key).toBe("unitReviews");
    expect(currentPage("/business/reviews/facility")?.key).toBe("facilityReviews");
    expect(currentPage("/business/customers/abc")?.key).toBe("customers");
    expect(currentPage("/business/account-statement")?.key).toBe("accountStatement");
    expect(currentPage("/business/accounting/journal-entries/new")?.key).toBe("journalEntries");
    expect(currentPage("/business/accounting/custody/abc")?.key).toBe("custody");
    expect(currentPage("/business/accounting/purchases/new")?.key).toBe("purchases");
    expect(currentPage("/business/accounting/suppliers")?.key).toBe("suppliers");
    expect(currentPage("/business/accounting/cost-centers")?.key).toBe("costCenters");
    expect(currentPage("/business/accounting/settings")?.key).toBe("accountingSettings");
    expect(currentPage("/business/e-invoices")?.key).toBe("eInvoices");
    expect(currentPage("/business/bank-accounts")?.key).toBe("bankAccounts");
    expect(currentPage("/business/inventory/warehouses/abc")?.key).toBe("warehouses");
    expect(currentPage("/business/inventory/products")?.key).toBe("products");
    expect(currentPage("/business/inventory/products/brands")?.key).toBe("products");
    expect(currentPage("/business/settings/personal")?.key).toBe("personal");
    expect(currentPage("/business/settings/security")?.key).toBe("security");
    expect(currentPage("/business/settings/location")?.key).toBe("location");
    expect(currentPage("/business/settings/branding")?.key).toBe("branding");
    // "اشعارات" is in the sidebar twice (design); the first one names the page.
    expect(currentPage("/business/settings/notifications")?.key).toBe("hrNotifications");
    expect(currentPage("/stays")).toBeUndefined();
  });
});

describe("business shell", () => {
  const shell = (locale: "ar" | "en" = "ar") =>
    render(
      <BusinessShell workspace={workspace} signedInAs="مسجّل الدخول كـ حساب أعمال">
        <p>page body</p>
      </BusinessShell>,
      locale,
    );

  it("renders the sidebar, breadcrumb and menu buttons around the page", () => {
    navigationState.pathname = "/business/bookings";
    const html = shell();
    expect(html).toContain("<p>page body</p>");
    expect(html).toContain('data-testid="workspace-card"');
    expect(html).toContain("مساحة المالك");
    expect(html).toContain("نظرة عامة");
    expect(html).toMatch(/<li[^>]*aria-current="page"[^>]*>الحجوزات<\/li>/);
    expect(countOf(html, 'aria-current="page"')).toBe(2); // sidebar link + breadcrumb
    expect(linkTag(html, "/business/bookings")).toContain('aria-current="page"');
    expect(linkTag(html, "/business")).not.toContain("aria-current");
    expect(html).toContain("العودة إلى الموقع");
    expect(html).toContain('aria-controls="business-drawer"');
    // The drawer and the account menu stay closed until their buttons are pressed.
    expect(html).not.toContain('id="business-drawer"');
    expect(html).not.toContain('id="business-account-menu"');
    expect(html).not.toContain("style=");
  });

  it("shows the section headers and opens the journal entries group on its page", () => {
    navigationState.pathname = "/business/accounting/journal-entries/new";
    const html = shell();
    expect(countOf(html, "data-nav-section=")).toBe(5);
    // "اشعارات" twice, like the design: after the HR group and under account settings.
    expect(countOf(html, 'href="/business/settings/notifications"')).toBe(2);
    expect(countOf(html, ">اشعارات</span>")).toBe(2);
    for (const title of [
      "المعاملات المالية",
      "المحاسبة",
      "الفواتير الالكترونية",
      "المخزون",
      "اعدادات الحساب",
    ]) {
      expect(html).toContain(title);
    }
    expect(html).toMatch(/<details open=""[^>]*data-nav-group="journals"/);
    expect(html).toMatch(/<li[^>]*aria-current="page"[^>]*>القيود اليدوية<\/li>/);
    expect(linkTag(html, "/business/accounting/journal-entries")).toContain('aria-current="page"');
    for (const href of [
      "/business/accounting/purchases",
      "/business/accounting/custody",
      "/business/accounting/suppliers",
      "/business/e-invoices",
      "/business/bank-accounts",
      "/business/inventory/warehouses",
      "/business/settings/security",
      "/business/settings/location",
      "/business/settings/branding",
      "/business/settings/notifications",
    ]) {
      expect(linkTag(html, href), href).not.toContain("aria-current");
    }
  });

  it("lists product settings after the warehouses and keeps it current on its lists", () => {
    navigationState.pathname = "/business/inventory/products/units";
    const html = shell();
    expect(html).toMatch(/<details open=""[^>]*data-nav-group="inventory"/);
    const warehouses = html.indexOf('href="/business/inventory/warehouses"');
    const products = html.indexOf('href="/business/inventory/products"');
    expect(warehouses).toBeGreaterThan(0);
    expect(products).toBeGreaterThan(warehouses);
    expect(linkTag(html, "/business/inventory/products")).toContain('aria-current="page"');
    expect(linkTag(html, "/business/inventory/warehouses")).not.toContain("aria-current");
    expect(html).toMatch(/<li[^>]*aria-current="page"[^>]*>اعدادات المنتجات<\/li>/);
    // No entries for the pages without a design (المعلومات الشخصية now has one, listed first).
    expect(html).not.toContain("الوثائق");
    expect(html).toContain("معلومات شخصية");
  });

  it("renders in English", () => {
    const html = shell("en");
    expect(html).toContain("Overview");
    expect(html).toContain("Back to the site");
  });
});

describe("business overview", () => {
  const data = mockOverview("ar", "2026-11-28");

  it("shows four key figures, the sample note, recent bookings and quick links", () => {
    const html = render(<OverviewView data={data} today="2026-11-28" />);
    expect(countOf(html, "data-stat=")).toBe(4);
    for (const title of ["إجمالي الحجوزات", "الوصول القادم", "الإيرادات", "الوحدات النشطة"]) {
      expect(html).toContain(title);
    }
    expect(html).toContain("15,020");
    expect(html).toContain('data-sample-note="true"');
    expect(html).toContain("بيانات تجريبية");
    expect(countOf(html, "data-booking=")).toBe(5);
    expect(html).toContain('href="/business/bookings?booking=mock-booking-WU-2012"');
    expect(html).toContain('href="/business/bookings?status=accept&amp;from=2026-11-28"');
    expect(html).toContain('href="/business/bookings?status=pending"');
    expect(countOf(html, "data-quick=")).toBe(4);
    expect(html).not.toContain("style=");
  });

  it("has no sample badge with real data and an empty state without bookings", () => {
    const real: OverviewData = {
      state: "ok",
      stats: { totalBookings: 2, upcoming: 0, revenue: 0, activeUnits: 1 },
      recent: [],
      sources: {
        totalBookings: "api",
        upcoming: "api",
        revenue: "api",
        activeUnits: "api",
        recent: "api",
      },
    };
    const html = render(<OverviewView data={real} today="2026-11-28" />);
    expect(html).not.toContain("data-sample");
    expect(html).toContain('data-state="empty"');
    expect(html).toContain("لا توجد حجوزات بعد.");
  });

  it("shows the error state and renders in English", () => {
    const error = render(<OverviewView data={{ state: "error" }} today="2026-11-28" />);
    expect(error).toContain('role="alert"');
    expect(error).not.toContain("data-stat=");
    const html = render(
      <OverviewView data={mockOverview("en", "2026-11-28")} today="2026-11-28" />,
      "en",
    );
    expect(html).toContain("Upcoming check-ins");
    expect(html).toContain("Sample data");
    expect(html).toContain("Abdullah Alotaibi");
  });
});
