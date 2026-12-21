import { describe, expect, it, vi } from "vitest";
import type { DashboardData } from "@/lib/dashboard/types";
import {
  mockFollowUps,
  mockLatestBookings,
  mockOccupancy,
  mockPerformance,
  mockStats,
} from "@/mocks/dashboard";
import { countOf, render } from "@/test/render";
import { DashboardView } from "./dashboard-view";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));

const data = (locale: "ar" | "en" = "ar"): DashboardData => ({
  stats: mockStats,
  performance: mockPerformance,
  occupancy: mockOccupancy,
  latestBookings: mockLatestBookings(locale),
  followUps: mockFollowUps,
  sources: {
    stats: "mock",
    performance: "mock",
    occupancy: "mock",
    latest: "mock",
    followUps: "mock",
  },
});

describe("dashboard", () => {
  const html = render(<DashboardView data={data()} />);

  it("has the welcome title and subtitle", () => {
    expect(html).toContain("مرحباً بك في مساحة أعمالك");
    expect(html).toContain("إليك ملخص الإقامات والحجوزات وأهم ما يحتاج اهتمامك اليوم.");
  });

  it("shows the four stat cards with values and trend chips", () => {
    expect(countOf(html, "data-stat=")).toBe(4);
    for (const text of ["248", "186,420", "ر.س", "+12.8%", "+8.2%", "+3", "+2"]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("الوحدات النشطة");
  });

  it("hides a trend chip when there is no previous-period figure", () => {
    const noTrend = data();
    noTrend.stats = { ...mockStats, totalBookings: { value: 7, trend: null } };
    const out = render(<DashboardView data={noTrend} />);
    expect(out).not.toContain("+12.8%");
    expect(out).toContain("+8.2%");
  });

  it("draws the performance chart: two lines, revenue tab selected, period total", () => {
    expect(html).toContain('data-series="current"');
    expect(html).toContain('data-series="previous"');
    expect(html).toMatch(/aria-selected="true"[^>]*>الإيرادات</);
    expect(html).toMatch(/aria-selected="false"[^>]*>الحجوزات</);
    // y axis 0..60k as in the design
    for (const tick of [">0<", ">15k<", ">30k<", ">45k<", ">60k<"]) expect(html).toContain(tick);
    // One currency format on the whole page (QA A1).
    expect(html).toContain("186,420 ر.س");
    expect(html).not.toContain("SAR");
    expect(html).toContain("الإيرادات (ر.س)");
  });

  it("shows occupancy ring and the three status bars", () => {
    expect(html).toContain("معدل الإشغال");
    expect(countOf(html, "data-bar=")).toBe(3);
    expect(html).toContain('width="68%"');
    expect(html).toContain('width="24%"');
    expect(html).toContain('width="8%"');
  });

  it("lists the latest bookings with status pills and a view-all link", () => {
    expect(countOf(html, "<tr")).toBe(6); // header + 5 rows
    // the same 5 bookings as a list for phones (table and list each link to the booking)
    expect(countOf(html, 'aria-label="عرض الحجز WU-1042"')).toBe(2);
    expect(html).toContain("عبدالله العتيبي");
    expect(html).toContain("WU-1042");
    expect(html).toContain("03/12/2026");
    expect(html).toContain("1,450 ر.س");
    expect(html).toMatch(/data-status="accept"[^>]*>مؤكد/);
    expect(html).toMatch(/data-status="cancel"[^>]*>ملغي/);
    expect(html).toContain("عرض الكل");
  });

  it("lists follow-ups with Arabic plurals and the task count", () => {
    expect(countOf(html, "data-follow-up=")).toBe(3);
    expect(html).toContain("3 مهام");
    expect(html).toContain("طلبات حجز بانتظار الموافقة");
    expect(html).toContain("دفعتان بانتظار الاستكمال");
    expect(html).toContain("وحدة بانتظار المراجعة");
  });

  it("hides follow-ups with nothing waiting", () => {
    const quiet = data();
    quiet.followUps = { bookingRequests: 0, payments: 1, units: 0 };
    const out = render(<DashboardView data={quiet} />);
    expect(countOf(out, "data-follow-up=")).toBe(1);
    expect(out).toContain("مهمة واحدة");
  });

  it("has the four quick-access links", () => {
    for (const label of ["حجز استقبال", "إدارة الوحدات", "كشف الحساب", "فريق العمل"]) {
      expect(html).toContain(label);
    }
  });

  it("shows an empty state without bookings", () => {
    const empty = data();
    empty.latestBookings = [];
    expect(render(<DashboardView data={empty} />)).toContain("لا توجد حجوزات بعد.");
  });

  it("renders in English and never uses inline styles (blocked by the CSP)", () => {
    const en = render(<DashboardView data={data("en")} />, "en");
    expect(en).toContain("Welcome to your workspace");
    expect(en).toContain("Abdullah Alotaibi");
    expect(en).toContain("3 tasks");
    expect(en).toContain("1,450 SAR");
    expect(en).toContain("186,420 SAR");
    expect(en).not.toContain("ر.س");
    expect(html).not.toContain("style=");
    expect(en).not.toContain("style=");
  });
});
