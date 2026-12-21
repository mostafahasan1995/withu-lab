import { describe, expect, it, vi } from "vitest";
import { bookingRowsOf, lookupsOf, toBookingFull } from "@/lib/bookings/map";
import { noFilters } from "@/lib/bookings/query";
import type { BookingsList } from "@/lib/bookings/types";
import { BOOKING_ID, listPage, lookupsData, reservationRow } from "@/test/admin-bookings";
import { countOf, render } from "@/test/render";
import { BookingDetailsPage } from "./booking-details";
import { BookingExpanded, ExpandedBody } from "./booking-expanded";
import { BookingsCards, BookingsEmpty, BookingsError } from "./bookings-list";
import { BookingsToolbar } from "./bookings-toolbar";
import { PageHeading } from "./page-heading";
import { ConfirmDialog, RowMenu } from "./row-menu";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// next/form needs the App Router; a plain form is enough for markup tests.
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));
// The map is client-only (MapLibre); its place and its button label are enough here.
vi.mock("./location-block", () => ({
  LocationBlock: ({ label, enlarge }: { label: string; enlarge: string }) => (
    <div data-map="true" aria-label={label}>
      {enlarge}
    </div>
  ),
}));
vi.mock("@/lib/bookings/actions", () => ({
  cancelBookingAction: vi.fn(),
  deleteBookingAction: vi.fn(),
}));

const lookups = lookupsOf(lookupsData);
const rows = bookingRowsOf(listPage, "ar", lookups);
const list: BookingsList = { rows, total: 12, page: 1, lastPage: 2, perPage: 10 };
const full = toBookingFull(reservationRow, "ar", lookups)!;

describe("toolbar", () => {
  const html = render(<BookingsToolbar filters={{ q: "سالم", sort: "oldest", page: 3 }} />);

  it("is a GET search form with the design's placeholder and the current text", () => {
    expect(html).toContain('action="/ar/bookings"');
    expect(html).toContain('role="search"');
    expect(html).toContain('placeholder="البحث برقم الحجز أو اسم المستأجر"');
    expect(html).toContain('value="سالم"');
  });

  it("orders newest or oldest first, keeping the current order", () => {
    expect(html).toContain(">الأحدث أولاً<");
    expect(html).toMatch(/<option value="oldest" selected="">الأقدم أولاً<\/option>/);
  });
});

describe("cards", () => {
  const html = render(
    <BookingsCards list={list} filters={noFilters} expanded={null} details={null} />,
  );

  it("shows the number, tenant, property type, booking day and total of each booking", () => {
    expect(countOf(html, "<li data-booking=")).toBe(2);
    expect(html).toContain("#BN000010");
    expect(html).toContain("المستأجر:");
    expect(html).toContain("سالم السالم");
    expect(html).toContain(">شقة سكنية<");
    expect(html).toContain("2026-11-23");
    expect(html).toMatch(/data-amount="true"[^>]*>4,516<span[^>]*>SAR<\/span>/);
  });

  it("has a coloured status strip with the design's words", () => {
    expect(html).toMatch(/data-status="accept"[^>]*bg-success[^>]*><span[^>]*>مقبول</);
    expect(html).toMatch(/data-status="pending"[^>]*bg-highlight[^>]*><span[^>]*>بانتظار</);
  });

  it('shows "not shown" for a booking without a price', () => {
    expect(countOf(html, 'data-amount="none"')).toBe(1);
    expect(html).toContain("غير معروض");
  });

  it("expands a card through ?booking= and pages the list", () => {
    expect(html).toContain(`href="/bookings?booking=${BOOKING_ID}"`);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="عرض تفاصيل الحجز BN000010"');
    expect(html).toContain('href="/bookings?page=2"');
  });

  it("collapses an open card and shows its details under it", () => {
    const open = render(
      <BookingsCards
        list={list}
        filters={{ ...noFilters, q: "BN" }}
        expanded={BOOKING_ID}
        details={<p>details-here</p>}
      />,
    );
    expect(open).toContain('data-expanded="true"');
    expect(open).toContain(`href="/bookings?q=BN"`);
    expect(open).toContain('aria-label="إخفاء تفاصيل الحجز BN000010"');
    expect(countOf(open, "details-here")).toBe(1);
  });

  it("has empty and error states", () => {
    expect(render(<BookingsEmpty filters={noFilters} />)).toContain("لا توجد حجوزات بعد.");
    const filtered = render(<BookingsEmpty filters={{ ...noFilters, q: "x" }} />);
    expect(filtered).toContain("لا توجد حجوزات مطابقة.");
    expect(filtered).toContain('href="/bookings"');
    expect(render(<BookingsError filters={noFilters} />)).toContain('role="alert"');
  });
});

describe("row menu and dialogs", () => {
  it("opens from the ⋮ button", () => {
    const html = render(<RowMenu id={BOOKING_ID} code="BN000010" status="accept" />);
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-label="خيارات الحجز BN000010"');
  });

  it("asks before a delete, with the design's texts", () => {
    const html = render(<ConfirmDialog kind="delete" id={BOOKING_ID} onClose={() => {}} />);
    expect(html).toContain("هل أنت متأكد من الحذف؟");
    expect(html).toContain("لا يمكنك استعادة هذا الحجز بعد حذفه!");
    expect(html).toContain(">تأكيد<");
    expect(html).toContain(">إلغاء<");
  });

  it("asks before a cancel, with the design's texts", () => {
    const html = render(<ConfirmDialog kind="cancel" id={BOOKING_ID} onClose={() => {}} />);
    expect(html).toContain("هل انت متأكد من الإلغاء ؟");
    expect(html).toContain("لا يمكنك استعادة هذا الحجز بعد إلغائه!");
  });
});

describe("expanded card", () => {
  const html = render(<BookingExpanded booking={full} />);

  it("has the four boxes of the design", () => {
    for (const title of [
      "معلومات المستأجر",
      "معلومات الوحدة",
      "معلومات الدفع",
      "معلومات موقع العقار",
    ]) {
      expect(html).toContain(title);
    }
  });

  it("shows tenant, unit, payment and location values", () => {
    expect(html).toContain(">باليوم<");
    expect(html).toMatch(/data-field="identity"[\s\S]*?12345678/);
    expect(html).toContain("17 يوم");
    expect(html).toMatch(/data-field="method"[\s\S]*?كاش/);
    expect(countOf(html, ">كاش<")).toBe(1);
    expect(html).toContain(">withU<");
    expect(html).toContain("الرياض-شارع العليا-العليا");
    expect(html).toContain("الطابق 3");
    expect(html).toContain("12251");
    expect(html).toMatch(/data-field="remaining"[\s\S]*?4,316/);
    expect(html).toContain('data-map="true"');
    expect(html).toContain("تكبير الخريطة");
  });

  it("says so when the booking cannot be read", () => {
    expect(render(<ExpandedBody result={{ state: "not_found" }} />)).toContain(
      "لم يتم العثور على هذا الحجز.",
    );
  });
});

describe("booking page", () => {
  const html = render(<BookingDetailsPage booking={full} />);

  it("has the header with the number, the logo and a QR code of the number", () => {
    expect(html).toContain("#BN000010");
    expect(html).toContain('data-qr="BN000010"');
    expect(html).toContain('aria-label="رمز QR للحجز BN000010"');
  });

  it("has the lessor and tenant rows", () => {
    expect(html).toMatch(/data-field="commercial-register"[\s\S]*?11111111/);
    expect(html).toMatch(/data-field="tax-number"[\s\S]*?741/);
    expect(html).toContain("وائل الديري");
    expect(html).toMatch(/data-field="nationality"[\s\S]*?سعودي/);
  });

  it("has the unit, the period, the features, the rent table and the money", () => {
    expect(html).toMatch(/data-field="unit-number"[\s\S]*?>9</);
    expect(html).toMatch(/data-field="check-in"[^>]*>2026-11-26</);
    expect(html).toMatch(/data-field="days"[^>]*>17 يوم</);
    expect(html).toContain("مصعد خاص");
    expect(countOf(html, "data-rent-line=")).toBe(3);
    expect(html).toContain("الخميس");
    expect(html).toContain("3x250");
    expect(html).toMatch(/data-field="final"[^>]*>4,516</);
    expect(html).toContain("الضريبة 15%");
    expect(html).not.toContain('data-field="insurance"');
  });

  it("has the terms and the cancellation policy, cleaned", () => {
    expect(html).toContain("الشروط وسياسة الإلغاء");
    expect(html).toContain("سياسة الإلغاء");
    expect(html).toContain("الحفاظ على أثاث العقار.");
    expect(html).not.toContain("<script");
  });

  it("is in English too", () => {
    const en = render(<BookingDetailsPage booking={full} />, "en");
    expect(en).toContain("Financial summary");
    expect(en).toContain("17 days");
  });
});

describe("page heading", () => {
  it("names the page in the breadcrumb and hides in print", () => {
    const html = render(
      <PageHeading
        title="الحجوزات"
        trail={[{ label: "الحجوزات", href: "/bookings" }, { label: "تفاصيل الحجز" }]}
      />,
    );
    expect(html).toContain("print:hidden");
    expect(html).toContain('href="/bookings"');
    expect(html).toContain('aria-current="page">تفاصيل الحجز<');
  });
});
