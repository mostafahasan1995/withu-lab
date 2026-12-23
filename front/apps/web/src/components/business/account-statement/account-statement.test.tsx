import { describe, expect, it, vi } from "vitest";
import type { StatementResult, StatementRow } from "@/lib/business/account-statement";
import { countOf, render } from "@/test/render";
import { StatementView } from "./statement-view";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));

const row = (over: Partial<StatementRow>): StatementRow => ({
  id: "r1",
  reservation: "BN000009",
  guest: "سالم السالم",
  total: 10,
  ownerCommission: 10,
  commissionTax: 10,
  net: 10,
  receivedForOwner: 10,
  date: "2026-11-24T06:30:00.000000Z",
  ...over,
});

const sums = { commissionTax: 7800, receivedForOwner: 7800, net: 7800, totalBookings: 7800 };

const okResult: StatementResult = {
  state: "ok",
  rows: [row({ id: "r1" }), row({ id: "r2" })],
  sums,
};

const filters = { search: null, from: null, to: null };

describe("account statement view", () => {
  it("shows the title, four tiles with the summed amounts and the toolbar", () => {
    const html = render(<StatementView result={okResult} filters={filters} />);
    expect(html).toContain("كشف الحسابات");
    expect(countOf(html, "data-tile=")).toBe(4);
    for (const key of ["commissionTax", "receivedForOwner", "net", "totalBookings"]) {
      expect(html).toContain(`data-tile="${key}"`);
    }
    expect(html).toContain("7,800.00");
    for (const title of ["ضريبة العمولة", "المستلم للمالك", "الصافي", "إجمالي الحجوزات"]) {
      expect(html).toContain(title);
    }
    // The search box and both date filters.
    expect(html).toContain("البحث برقم الجوال او رقم الحجز");
    expect(countOf(html, 'type="date"')).toBe(2);
    // Export menu (نسخ / Excel / طباعة).
    expect(html).toContain('data-export="copy"');
    expect(html).toContain('data-export="excel"');
    expect(html).toContain('data-export="print"');
  });

  it("renders the table rows, the % pill and a totals row from the sums", () => {
    const html = render(<StatementView result={okResult} filters={filters} />);
    expect(countOf(html, 'data-row="r')).toBe(2);
    expect(html).toContain('data-cell="reservation"');
    expect(html).toContain("BN000009");
    expect(html).toContain("سالم السالم");
    expect(html).toContain("data-percent");
    expect(html).toContain("10%");
    // Totals row: the label and the four money sums.
    expect(html).toContain('data-row="totals"');
    expect(html).toContain("المجموع");
    expect(html).toContain('data-total="total"');
    expect(html).toContain('data-total="receivedForOwner"');
    expect(countOf(html, "7,800.00")).toBeGreaterThanOrEqual(5); // 4 tiles + totals cells
  });

  it("shows the empty state when there are no rows", () => {
    const html = render(
      <StatementView result={{ state: "ok", rows: [], sums }} filters={filters} />,
    );
    expect(html).toContain('data-state="empty"');
    expect(html).toContain("لا توجد حسابات بعد");
    expect(html).not.toContain('data-row="r');
  });

  it("shows a filtered empty state message when a search is set", () => {
    const html = render(
      <StatementView
        result={{ state: "ok", rows: [], sums }}
        filters={{ search: "BN0", from: null, to: null }}
      />,
    );
    expect(html).toContain("لا توجد نتائج مطابقة");
  });

  it("shows the error card when the backend fails, and still shows the tiles at zero", () => {
    const html = render(<StatementView result={{ state: "error" }} filters={filters} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain('data-state="error"');
    expect(html).toContain("تعذر تحميل كشف الحسابات");
    expect(countOf(html, "data-tile=")).toBe(4);
  });

  it("renders in English", () => {
    const html = render(<StatementView result={okResult} filters={filters} />, "en");
    expect(html).toContain("Account statement");
    expect(html).toContain("Received for owner");
    expect(html).toContain("Booking total");
  });
});
