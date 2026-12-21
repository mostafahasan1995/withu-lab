import { describe, expect, it, vi } from "vitest";
import { toCalendarMonth, type CalendarMonth } from "@/lib/business/calendar";
import { countOf, linkTag, render } from "@/test/render";
import { BusinessCalendar } from "./business-calendar";
import { NightPanel } from "./night-panel";
import { SettingsPanel } from "./settings-panel";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The panels call server actions; markup tests only need functions.
vi.mock("@/lib/business/calendar-actions", () => ({
  saveCalendarDaysAction: async () => ({ ok: true }),
  saveBasePriceAction: async () => ({ ok: true }),
  saveTimingAction: async () => ({ ok: true }),
  saveDiscountAction: async () => ({ ok: true }),
}));

const UNIT = "1b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a01";
const BOOKING = "4b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a04";

const calendar = toCalendarMonth({
  unit: {
    id: UNIT,
    title: "الوحدة 1",
    property_name: "561",
    rent_type: "day",
    base_price: 120,
    less_time_reservation: 0,
    more_time_reservation: 0,
    availability_window: "3",
    discounts: [
      { id: "d1", name: "خصم 180 يوم", enabled: true, percent: 10 },
      { id: "d2", name: "العرض الترويجي للمسكن الجديد", enabled: false, percent: null },
    ],
  },
  month: "2026-11",
  today: "2026-11-30",
  days: Array.from({ length: 30 }, (_, i) => {
    const date = `2026-11-${String(i + 1).padStart(2, "0")}`;
    return {
      date,
      price: 120,
      source: "base",
      blocked: false,
      past: date < "2026-11-30",
      booking: date === "2026-11-10" ? { id: BOOKING, unique_id: "BN000123", guest: "سالم" } : null,
    };
  }),
}) as CalendarMonth;

const units = [{ id: UNIT, title: "الوحدة 1", propertyName: "561", rentType: "day" as const }];

describe("calendar page", () => {
  it("shows the month, the discounts counter, the arrows, today and the unit picker", () => {
    const html = render(<BusinessCalendar units={units} calendar={calendar} />);
    expect(html).toContain("نوفمبر 2026");
    expect(html).toContain("الخصومات : 1");
    expect(html).toContain('aria-label="الشهر السابق"');
    expect(html).toContain(`href="/business/calendar?unit=${UNIT}&amp;month=2026-10"`);
    expect(html).toContain(`href="/business/calendar?unit=${UNIT}&amp;month=2026-12"`);
    expect(html).toContain(">اليوم<");
    expect(html).toContain("اختر الوحدة");
    expect(html).toContain("561 · الوحدة 1");
    // Sunday first, then the 30 days and 5 days of December.
    expect(html.indexOf("الأحد")).toBeLessThan(html.indexOf("الإثنين"));
    expect(countOf(html, "data-day=")).toBe(35);
    expect(countOf(html, 'data-state="outside"')).toBe(5);
    expect(countOf(html, 'data-state="past"')).toBe(28);
    // Today is the only day that opens the panel.
    expect(countOf(html, 'data-state="open"')).toBe(1);
    expect(html).toContain('data-price="120"');
    // The booked day opens the booking.
    expect(linkTag(html, `/business/bookings/${BOOKING}`)).toContain('data-state="booked"');
    expect(html).toContain("#BN000123");
    // Settings, availability tab first.
    expect(html).toContain("الإعدادات");
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("مدة الحجز");
    expect(html).toContain("اقل عدد ليالي");
    expect(html).toContain("ثلاث شهور الى الامام");
  });

  it("speaks English", () => {
    const html = render(<BusinessCalendar units={units} calendar={calendar} />, "en");
    expect(html).toContain("November 2026");
    expect(html).toContain("Discounts: 1");
    expect(html).toContain("3 months ahead");
  });

  it("shows the night panel of one day and of a range", () => {
    const one = render(
      <NightPanel
        unit={calendar.unit}
        selection={{ anchor: "2026-11-30", end: "2026-11-30" }}
        summary={{
          days: ["2026-11-30"],
          editable: [calendar.days[29]!],
          booked: 0,
          status: "available",
          price: 120,
        }}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    );
    expect(one).toContain(">ليلة<");
    expect(one).toContain('aria-pressed="true"');
    expect(one).toContain("متاح");
    expect(one).toContain("محجوز");
    expect(one).toContain('value="120"');
    const range = render(
      <NightPanel
        unit={calendar.unit}
        selection={{ anchor: "2026-11-30", end: "2026-11-27" }}
        summary={{ days: ["a", "b", "c", "d"], editable: [], booked: 2, status: null, price: null }}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    );
    expect(range).toContain("4 ليالي");
    expect(range).toContain("يومان عليهما حجز فعلي لن يتغيرا.");
  });

  it("uses the shared tab bar for الإتاحة / التسعير", () => {
    const html = render(<SettingsPanel unit={calendar.unit} onSaved={() => {}} />);
    expect(html).toContain("الإتاحة");
    expect(html).toContain("التسعير");
    expect(html).toContain('role="tablist"');
    expect(html).toContain("tab-bar tab-bar-line");
  });
});
