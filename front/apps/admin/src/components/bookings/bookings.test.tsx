import { describe, expect, it, vi } from "vitest";
import { pageOf } from "@/lib/bookings/query";
import type { BookingFilters } from "@/lib/bookings/types";
import { mockBookings } from "@/mocks/bookings";
import { countOf, render } from "@/test/render";
import { BookingDrawerBody, DrawerFrame } from "./booking-drawer";
import { BookingsFilters } from "./bookings-filters";
import { BookingsEmpty, BookingsError, BookingsSkeleton, BookingsTable } from "./bookings-table";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// next/form needs the App Router; a plain form is enough for markup tests.
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const none: BookingFilters = { q: "", status: null, from: null, to: null, page: 1 };
const list = (locale: "ar" | "en" = "ar", page = 1) => pageOf(mockBookings(locale), page);

describe("bookings filters", () => {
  const html = render(<BookingsFilters filters={{ ...none, status: "pending", q: "سارة" }} />);

  it("has a status tab per status plus all, with the active one marked", () => {
    expect(countOf(html, "data-status-tab=")).toBe(5);
    expect(html).toMatch(/aria-current="page"[^>]*data-status-tab="pending"/);
    expect(html).toContain(">بانتظار الموافقة<");
    expect(html).toContain('href="/bookings?q=%D8%B3%D8%A7%D8%B1%D8%A9&amp;status=cancel"');
  });

  it("is a GET search form that keeps the status and shows the current values", () => {
    expect(html).toContain('action="/ar/bookings"');
    expect(html).toContain('role="search"');
    expect(html).toContain('<input type="hidden" name="status" value="pending"/>');
    expect(html).toContain('name="q"');
    expect(html).toContain('value="سارة"');
    expect(countOf(html, 'type="date"')).toBe(2);
    expect(html).toContain("مسح الفلاتر");
  });

  it("hides the clear link without filters", () => {
    expect(render(<BookingsFilters filters={none} />)).not.toContain("مسح الفلاتر");
  });
});

describe("bookings table", () => {
  const html = render(<BookingsTable list={list()} filters={none} selected={null} />);

  it("lists one page with status chips, amounts and stay dates", () => {
    expect(countOf(html, "<tr")).toBe(11); // header + 10 rows
    expect(html).toContain("1–10 من 14");
    expect(html).toContain("عبدالله العتيبي");
    expect(html).toContain("WU-1042");
    expect(html).toContain("03/12/2026");
    expect(html).toContain("05/12/2026");
    expect(html).toContain("ليلتان");
    expect(html).toContain("1,450 ر.س");
    expect(html).toMatch(/data-status="accept"[^>]*>مؤكد/);
    expect(html).toMatch(/data-status="payment_pending"[^>]*>بانتظار الدفع/);
  });

  it("opens the drawer through ?booking= and keeps the filters", () => {
    const filtered = render(
      <BookingsTable list={list()} filters={{ ...none, status: "accept" }} selected={null} />,
    );
    expect(filtered).toContain('href="/bookings?status=accept&amp;booking=mock-booking-WU-1042"');
    // table + phone list each have a labelled link to the booking
    expect(countOf(html, 'aria-label="عرض تفاصيل الحجز WU-1042"')).toBe(2);
  });

  it("marks the open booking", () => {
    const open = render(
      <BookingsTable list={list()} filters={none} selected="mock-booking-WU-1041" />,
    );
    expect(open).toMatch(/data-booking="mock-booking-WU-1041" data-selected="true"/);
  });

  it("has pagination links with the current page", () => {
    expect(html).toContain('aria-label="صفحات الحجوزات"');
    expect(html).toMatch(/href="\/bookings\?page=2"[^>]*aria-label="الصفحة 2"/);
    expect(html).toMatch(/aria-current="page"[^>]*>1</);
    expect(html).toContain('aria-disabled="true"');
    const second = render(<BookingsTable list={list("ar", 2)} filters={none} selected={null} />);
    expect(second).toContain("11–14 من 14");
    expect(second).toContain('href="/bookings"');
  });

  it("hides pagination on a single page and notes a limited search", () => {
    const one = { ...pageOf(mockBookings("ar").slice(0, 3), 1), searchLimited: true };
    const out = render(<BookingsTable list={one} filters={{ ...none, q: "x" }} selected={null} />);
    expect(out).not.toContain("صفحات الحجوزات");
    expect(out).toContain("البحث النصي يشمل أحدث 100 حجز فقط");
  });
});

describe("states", () => {
  it("has an empty state with and without filters", () => {
    expect(render(<BookingsEmpty filters={none} />)).toContain("لا توجد حجوزات بعد.");
    const filtered = render(<BookingsEmpty filters={{ ...none, status: "cancel" }} />);
    expect(filtered).toContain("لا توجد حجوزات مطابقة.");
    expect(filtered).toContain('href="/bookings"');
  });

  it("has an error state with a retry link and a loading skeleton", () => {
    const error = render(<BookingsError filters={{ ...none, page: 2 }} />);
    expect(error).toContain('role="alert"');
    expect(error).toContain('href="/bookings?page=2"');
    expect(render(<BookingsSkeleton />)).toContain('aria-busy="true"');
  });
});

describe("booking drawer", () => {
  const booking = mockBookings("ar")[3]!;
  const html = render(
    <DrawerFrame closeHref="/bookings?status=accept">
      <BookingDrawerBody result={{ state: "ok", source: "mock", booking }} retryHref="/x" />
    </DrawerFrame>,
  );

  it("is a labelled dialog that closes back to the list", () => {
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("تفاصيل الحجز");
    expect(countOf(html, 'href="/bookings?status=accept"')).toBe(2); // backdrop + close
    expect(html).toContain('aria-label="إغلاق التفاصيل"');
  });

  it("shows stay, guest, property and payment details, view only", () => {
    for (const text of ["الإقامة", "الضيف", "العقار", "الدفع", "WU-1039", "نورة الشهري"]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("08/12/2026 · 16:00");
    expect(html).toContain("+966544567890");
    expect(html).toContain("1,450 ر.س");
    expect(html).toMatch(/data-status="payment_pending"/);
    expect(html).not.toMatch(/<button|<form/);
  });

  it("shows not-found and error bodies", () => {
    expect(render(<BookingDrawerBody result={{ state: "not_found" }} retryHref="/x" />)).toContain(
      "لم يتم العثور على هذا الحجز.",
    );
    const error = render(<BookingDrawerBody result={{ state: "error" }} retryHref="/retry" />);
    expect(error).toContain("تعذّر تحميل تفاصيل الحجز.");
    expect(error).toContain('href="/retry"');
  });

  it("renders in English and never uses inline styles (blocked by the CSP)", () => {
    const en = render(
      <>
        <BookingsFilters filters={none} />
        <BookingsTable list={list("en")} filters={none} selected={null} />
        <DrawerFrame closeHref="/bookings">
          <BookingDrawerBody
            result={{ state: "ok", source: "mock", booking: mockBookings("en")[0]! }}
            retryHref="/x"
          />
        </DrawerFrame>
      </>,
      "en",
    );
    expect(en).toContain("Booking details");
    expect(en).toContain("Abdullah Alotaibi");
    expect(en).toContain("2 nights");
    expect(en).toContain("1–10 of 14");
    expect(en).toContain("Check-in from");
    expect(en).not.toContain("style=");
    expect(html).not.toContain("style=");
  });
});
