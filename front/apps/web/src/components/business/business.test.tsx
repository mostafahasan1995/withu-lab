import { existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockOverview } from "@/lib/business/overview";
import { noFilters, pageOf } from "@/lib/business/query";
import type { OverviewData } from "@/lib/business/types";
import { mockBusinessBookings } from "@/mocks/business";
import { navigationState } from "@/test/navigation-mock";
import { countOf, linkTag, render } from "@/test/render";
import ar from "../../../messages/ar.json";
import en from "../../../messages/en.json";
import { BookingDrawerBody, DrawerFrame } from "./bookings/booking-drawer";
import { BookingsFilters } from "./bookings/bookings-filters";
import { BookingsEmpty, BookingsError, BookingsTable } from "./bookings/bookings-table";
import { OverviewView } from "./overview/overview-view";
import { BusinessShell } from "./shell/business-shell";
import { businessNav, businessRoutes, currentPage, isActive } from "./shell/nav";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/auth-actions", () => ({ logoutAction: async () => {} }));
// next/form needs the App Router; a plain form is enough for markup tests.
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const workspace = { title: "مساحة المالك", subtitle: "حساب أعمال", initial: "م" };
const list = (locale: "ar" | "en" = "ar", page = 1) => pageOf(mockBusinessBookings(locale), page);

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
  it("has the overview, bookings, properties and contracts, each with a page file", () => {
    expect(businessNav.map((i) => i.key)).toEqual([
      "overview",
      "bookings",
      "properties",
      "contracts",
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

describe("business bookings", () => {
  it("has status tabs and a GET form for the date range", () => {
    const html = render(<BookingsFilters filters={{ ...noFilters, status: "pending" }} />);
    expect(countOf(html, "data-status-tab=")).toBe(5);
    expect(html).toMatch(/aria-current="page"[^>]*data-status-tab="pending"/);
    expect(html).toContain('action="/ar/business/bookings"');
    expect(html).toContain('<input type="hidden" name="status" value="pending"/>');
    expect(countOf(html, 'type="date"')).toBe(2);
    expect(html).toContain("مسح الفلاتر");
    expect(render(<BookingsFilters filters={noFilters} />)).not.toContain("مسح الفلاتر");
  });

  it("lists one page with status, dates, unit, guest and amount", () => {
    const html = render(<BookingsTable list={list()} filters={noFilters} selected={null} />);
    expect(countOf(html, "<tr")).toBe(11); // header + 10 rows
    expect(html).toContain("1–10 من 12");
    expect(html).toContain("سارة القحطاني");
    expect(html).toContain("WU-2011");
    expect(html).toContain("12/12/2026");
    expect(html).toContain("فيلا النخيل");
    expect(html).toContain("2,650 ر.س");
    expect(html).toMatch(/data-status="accept"[^>]*>مؤكد/);
    expect(html).toContain('href="/business/bookings?booking=mock-booking-WU-2012"');
    expect(html).toMatch(/href="\/business\/bookings\?page=2"[^>]*aria-label="الصفحة 2"/);
  });

  it("keeps the filters when opening a booking and marks the open one", () => {
    const html = render(
      <BookingsTable
        list={list()}
        filters={{ ...noFilters, status: "accept" }}
        selected="mock-booking-WU-2011"
      />,
    );
    expect(html).toContain(
      'href="/business/bookings?status=accept&amp;booking=mock-booking-WU-2011"',
    );
    expect(html).toMatch(/data-booking="mock-booking-WU-2011" data-selected="true"/);
  });

  it("has empty and error states", () => {
    expect(render(<BookingsEmpty filters={noFilters} />)).toContain("لا توجد حجوزات بعد.");
    const filtered = render(<BookingsEmpty filters={{ ...noFilters, status: "cancel" }} />);
    expect(filtered).toContain("لا توجد حجوزات مطابقة.");
    expect(filtered).toContain('href="/business/bookings"');
    const error = render(<BookingsError filters={{ ...noFilters, page: 2 }} />);
    expect(error).toContain('role="alert"');
    expect(error).toContain('href="/business/bookings?page=2"');
  });

  it("shows the details drawer, view only, in both languages", () => {
    const booking = mockBusinessBookings("ar")[1]!;
    const html = render(
      <DrawerFrame closeHref="/business/bookings?status=accept">
        <BookingDrawerBody result={{ state: "ok", source: "mock", booking }} retryHref="/x" />
      </DrawerFrame>,
    );
    expect(html).toContain('role="dialog"');
    expect(countOf(html, 'href="/business/bookings?status=accept"')).toBe(2); // backdrop + close
    for (const text of ["تفاصيل الحجز", "الإقامة", "الضيف", "الوحدة", "الدفع", "WU-2011"]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("12/12/2026 · 16:00");
    expect(html).toContain("2,650 ر.س");
    expect(html).not.toMatch(/<button|<form/);
    expect(html).not.toContain("style=");
    expect(render(<BookingDrawerBody result={{ state: "not_found" }} retryHref="/x" />)).toContain(
      "لم يتم العثور على هذا الحجز.",
    );
    const en = render(
      <BookingDrawerBody
        result={{ state: "ok", source: "mock", booking: mockBusinessBookings("en")[0]! }}
        retryHref="/x"
      />,
      "en",
    );
    expect(en).toContain("Abdullah Alotaibi");
    expect(en).toContain("2 nights");
  });
});
