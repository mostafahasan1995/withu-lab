import { describe, expect, it, vi } from "vitest";
import { emptyDraft, type BookingFormData } from "@/lib/business/booking-form";
import { toBookingFull } from "@/lib/business/map";
import { noFilters } from "@/lib/business/query";
import type { BookingRow, BookingsList } from "@/lib/business/types";
import { BOOKING_ID, designRow, reservationRow } from "@/test/business-bookings";
import { countOf, render } from "@/test/render";
import { BookingDetailsPage } from "./booking-details";
import { DrawerFrame } from "./booking-drawer";
import { BookingExpanded, ExpandedBody } from "./booking-expanded";
import { BookingsCards } from "./bookings-list";
import { BookingsEmpty, BookingsError } from "./bookings-table";
import { BookingsToolbar } from "./bookings-toolbar";
import { BookingForm } from "./new/booking-form";
import { BookingSummary } from "./new/booking-summary";
import { EditBooking } from "./edit-booking";
import { RefundFields } from "./refund-fields";
import { OwnerBookingBanner, PaymentDueBanner, RefusedBanner } from "./booking-banners";
import { RequestActions, RequestDialog } from "./request-actions";
import { RowMenu } from "./row-menu";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// next/form needs the App Router; a plain form is enough for markup tests.
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));
// The map is client-only (MapLibre); its place is enough here.
vi.mock("./location-block", () => ({
  LocationBlock: ({ label }: { label: string }) => <div data-map="true" aria-label={label} />,
}));
vi.mock("@/lib/business/bookings-actions", () => ({
  acceptBookingAction: vi.fn(),
  refuseBookingAction: vi.fn(),
  cancelBookingAction: vi.fn(),
  refundOptionsAction: vi.fn(async () => ({ methods: null, methodsProblem: null, banks: [] })),
  updateBookingAction: vi.fn(),
  deleteBookingAction: vi.fn(),
  quoteBookingAction: vi.fn(),
  createBookingAction: vi.fn(),
  searchCustomersAction: vi.fn(),
  addCustomerAction: vi.fn(),
}));

const full = toBookingFull(reservationRow, "ar")!;
const row = (id: string, status: BookingRow["status"]): BookingRow => ({ ...full, id, status });
const list: BookingsList = {
  rows: [row(BOOKING_ID, "accept"), row("b2", "pending"), row("b3", "cancel")],
  total: 13,
  page: 1,
  lastPage: 2,
  perPage: 10,
};

describe("bookings toolbar", () => {
  it("searches by booking number or guest, orders and links to the add form", () => {
    const html = render(
      <BookingsToolbar filters={{ ...noFilters, search: "BN10", sort: "oldest" }} />,
    );
    expect(html).toContain('action="/ar/business/bookings"');
    expect(html).toContain('name="q"');
    expect(html).toContain('value="BN10"');
    expect(html).toContain("البحث برقم الحجز أو اسم المستأجر");
    expect(html).toMatch(/<option value="oldest" selected="">الأقدم أولاً<\/option>/);
    expect(html).toContain("الأحدث أولاً");
    expect(html).toContain('href="/business/bookings/new"');
    expect(html).toContain("اضافة حجز");
    expect(html).not.toContain("data-filter-chip");
  });

  it("keeps the overview's status filter as a chip that clears it", () => {
    const html = render(<BookingsToolbar filters={{ ...noFilters, status: "pending" }} />);
    expect(html).toContain('<input type="hidden" name="status" value="pending"/>');
    expect(html).toContain('data-filter-chip="true"');
    expect(html).toContain("بالانتظار");
  });
});

describe("bookings cards", () => {
  it("shows number, guest, unit, day, amount, status strip, menu and expand link", () => {
    const html = render(
      <BookingsCards list={list} filters={noFilters} expanded={null} details={null} />,
    );
    expect(countOf(html, "data-booking=")).toBe(3);
    expect(html).toContain("#BN000010");
    expect(html).toContain("سالم السالم");
    expect(html).toContain("شقة غير مفروشة");
    expect(html).toContain("2026-11-23");
    expect(html).toContain("655.5 ر.س");
    expect(html).toMatch(/data-status="accept"[^>]*><span[^>]*>مقبول/);
    expect(html).toMatch(/data-status="pending"[^>]*><span[^>]*>بالانتظار/);
    expect(html).toContain(`href="/business/bookings?booking=${BOOKING_ID}"`);
    expect(countOf(html, 'aria-haspopup="menu"')).toBe(3);
    expect(html).toMatch(/href="\/business\/bookings\?page=2"/);
    expect(html).not.toContain("style=");
  });

  it("expands one card with its details and a link that closes it", () => {
    const html = render(
      <BookingsCards
        list={list}
        filters={{ ...noFilters, search: "سالم" }}
        expanded={BOOKING_ID}
        details={<ExpandedBody result={{ state: "ok", booking: full }} />}
      />,
    );
    expect(html).toContain('data-expanded="true"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('href="/business/bookings?q=%D8%B3%D8%A7%D9%84%D9%85"');
    expect(html).toContain(`data-expanded-body="${BOOKING_ID}"`);
  });

  it("has the menu closed until it is opened", () => {
    const html = render(<RowMenu id={BOOKING_ID} code="BN000010" status="accept" received={200} />);
    expect(html).toContain('aria-label="خيارات الحجز BN000010"');
    expect(html).not.toContain('role="menu"');
  });

  it("has empty (with add booking) and error states", () => {
    const empty = render(<BookingsEmpty filters={noFilters} />);
    expect(empty).toContain("لا توجد حجوزات بعد.");
    expect(empty).toContain('href="/business/bookings/new"');
    const filtered = render(<BookingsEmpty filters={{ ...noFilters, search: "zz" }} />);
    expect(filtered).toContain("لا توجد حجوزات مطابقة.");
    expect(filtered).toContain('href="/business/bookings"');
    const error = render(<BookingsError filters={{ ...noFilters, page: 2 }} />);
    expect(error).toContain('role="alert"');
    expect(error).toContain('href="/business/bookings?page=2"');
  });
});

describe("expanded booking", () => {
  it("shows the guest, unit, payment and location boxes", () => {
    const html = render(<BookingExpanded booking={full} />);
    for (const text of [
      "معلومات المستأجر",
      "معلومات الوحدة",
      "معلومات الدفع",
      "معلومات موقع العقار",
      "باليوم",
      "1234567890",
      "سعودي",
      "عقار سكني",
      "3 ليالٍ",
      "2026-11-26",
      "2026-11-29",
      "نقدي · Cash، تحويل بنكي",
      "استقبال",
      "85.5 ر.س",
      "200 ر.س",
      "455.5 ر.س",
      "الطابق 3",
      "12251",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain('data-map="true"');
    expect(html).not.toContain("style=");
  });

  it("lists each payment with its bank, and the platform fee only when there is one", () => {
    const html = render(<BookingExpanded booking={full} />);
    expect(countOf(html, 'data-field="payment-line"')).toBe(2);
    expect(html).toMatch(/نقدي · Cash<\/dt><dd[^>]*>150 ر\.س/);
    expect(html).toMatch(/تحويل بنكي — بنك الراجحي<\/dt><dd[^>]*>50 ر\.س/);
    expect(html).not.toContain('data-field="platform-fee"');
    // A WithU booking: its provider's payment and the platform fee (tenant commission).
    const online = toBookingFull(
      {
        ...reservationRow,
        reservation_source: "with_u",
        tenant_commission: 2,
        tenant_commission_amount: "21",
        payment_lines: [{ name: "moyasar", amount: "386.4", bank_id: null }],
      },
      "ar",
    )!;
    const withU = render(<BookingExpanded booking={online} />);
    expect(withU).toContain('data-field="platform-fee"');
    expect(withU).toMatch(/رسوم المنصة<\/dt><dd[^>]*>21 ر\.س/);
    expect(withU).toMatch(/moyasar<\/dt><dd[^>]*>386\.4 ر\.س/);
    // A deferred line without an amount is a method, not a payment line.
    const deferred = toBookingFull(
      {
        ...reservationRow,
        payment_lines: [{ name: "DeferredPayment", amount: null, bank_id: null }],
      },
      "ar",
    )!;
    const later = render(<BookingExpanded booking={deferred} />);
    expect(later).toContain("آجل");
    expect(countOf(later, 'data-field="payment-line"')).toBe(0);
  });

  it("says when the booking is gone or failed, in English too", () => {
    expect(render(<ExpandedBody result={{ state: "not_found" }} />)).toContain(
      "لم يتم العثور على هذا الحجز.",
    );
    const en = render(<BookingExpanded booking={toBookingFull(reservationRow, "en")!} />, "en");
    expect(en).toContain("Guest information");
    expect(en).toContain("Cash, Bank transfer");
    expect(en).toContain("Bank transfer — بنك الراجحي");
    expect(en).toContain("Reception");
  });
});

describe("booking page", () => {
  it("shows parties, unit, period, features, rent table, money and terms", () => {
    const html = render(<BookingDetailsPage booking={full} />);
    for (const text of [
      "#BN000010",
      "وائل الديري",
      "11111111",
      "741",
      "سالم السالم",
      "1234567890",
      "رقم الوحدة",
      "مصعد خاص",
      "الخميس",
      "الأيام الأخرى",
      "تقديم وجبات",
      "400 ر.س",
      "الضريبة 15%",
      "655.5",
      "سياسة الإلغاء للعقارات المؤجرة",
      "الحفاظ على أثاث العقار.",
      "عقد إيجار للاختبار",
    ]) {
      expect(html).toContain(text);
    }
    expect(countOf(html, "<tr")).toBe(4); // header + 3 lines
    // Terms and contract as formatted HTML.
    expect(html).toContain('data-rich-html="cancel-policy"');
    expect(html).toContain("<p>سياسة الإلغاء للعقارات المؤجرة</p>");
    expect(html).toContain('aria-label="رمز QR للحجز BN000010"');
    expect(html).toMatch(/<path d="M\d/);
    expect(html).not.toContain("style=");
  });
});

describe("booking page v2 (design)", () => {
  const design = toBookingFull(designRow, "ar")!;
  const html = render(<BookingDetailsPage booking={design} />);

  it("shows the money card in the design's order, the struck total and the colours", () => {
    const order = [
      'data-line="rent"',
      'data-line="discount"',
      'data-line="tax"',
      'data-line="received"',
      'data-line="remaining"',
    ].map((needle) => html.indexOf(needle));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("<bdi>شقة غير مفروشة</bdi> × 17 ليلة");
    expect(html).toContain("قيمة الخصم 10%");
    expect(html).toContain("الضريبة 15%");
    expect(html).toMatch(/data-field="final"[^>]*>9,056.25</);
    expect(html).toMatch(/<del[^>]*data-field="before-discount"[^>]*>.*10,062.5<\/del>/);
    expect(html).toMatch(/text-success[^"]*"><span data-amount="200">200</);
    expect(html).toMatch(/text-destructive[^"]*"><span data-amount="8856.25">8,856.25</);
    // No insurance line (not part of the total), no booking type, no "null".
    expect(html).not.toContain("التأمين");
    expect(html).not.toContain("نوع الحجز");
    expect(html).not.toContain("null");
    const plain = render(
      <BookingDetailsPage
        booking={{ ...design, summary: { ...design.summary, beforeDiscount: null } }}
      />,
    );
    expect(plain).not.toContain("before-discount");
  });

  it("groups the rent rows, shows the unit price column and the feature chips", () => {
    expect(html).toContain("السعر الافرادي");
    expect(countOf(html, "data-rent-row=")).toBe(4);
    expect(html).toMatch(/data-cell="label">الخميس<\/span> <span[^>]*>3×750</);
    expect(html).toMatch(/data-cell="label">الأيام الأخرى<\/span> <span[^>]*>8×250</);
    expect(html).toContain("2,250 ر.س");
    // No unit name under the rows.
    expect(countOf(html.slice(html.indexOf("data-rent-table")), "شقة غير مفروشة")).toBe(1);
    expect(countOf(html, "data-feature=")).toBe(6);
    expect(html).toContain("md:grid-cols-3");
    expect(html).toContain('data-field="stay" data-stay-unit="nights">17 ليلة<');
    expect(html).toContain('data-status="accept"');
    expect(html).toContain("صقلية-سعودية");
  });

  it("says days for a day use, and reads in English", () => {
    const dayUse = toBookingFull(
      {
        ...designRow,
        units: [{ ...designRow.units[0], access_time: "08:00", leaving_time: "22:00" }],
      },
      "ar",
    )!;
    const days = render(<BookingDetailsPage booking={dayUse} />);
    expect(days).toContain(">17 يوم<");
    expect(days).toContain("<bdi>شقة غير مفروشة</bdi> × 17 يوم");
    const en = render(<BookingDetailsPage booking={toBookingFull(designRow, "en")!} />, "en");
    expect(en).toContain("Unit price");
    expect(en).toContain("Discount 10%");
    expect(en).toContain("× 17 nights");
    expect(en).toContain("Total before discount");
  });

  it("renders the full cancellation policy formatted, without inline styles", () => {
    const policy =
      "<h2>سياسة الإلغاء للعقارات المؤجرة</h2><h3>أولاً: التعريفات</h3><ul><li><strong>المنصة:</strong> الجهة المشغلة.</li><li><strong>المؤجر:</strong> مالك العقار.</li></ul>";
    const page = render(
      <BookingDetailsPage
        booking={{ ...design, terms: { ...design.terms, cancellationPolicy: policy } }}
      />,
    );
    expect(page).toContain(policy);
    expect(page).not.toContain("style=");
  });
});

describe("edit and refund", () => {
  it("shows the edit button of the booking page and the notes", () => {
    const html = render(
      <EditBooking
        id={BOOKING_ID}
        start={{ from: "2026-11-26", to: "2026-11-29", note: "" }}
        hourly={false}
        datesAllowed
      />,
    );
    expect(html).toContain('data-edit-booking="true"');
    expect(html).toContain("تعديل");
    expect(html).not.toContain("<dialog");
    const page = render(<BookingDetailsPage booking={{ ...full, notes: ["وصول متأخر"] }} />);
    expect(page).toContain("ملاحظات");
    expect(page).toContain("وصول متأخر");
  });

  it("asks how much of the received amount is paid back", () => {
    const html = render(
      <RefundFields
        received={200}
        value={{ methodId: "", bankId: "", amount: "200" }}
        onChange={() => undefined}
      />,
    );
    expect(html).toContain("المبلغ المقبوض 200 ر.س");
    expect(html).toContain('id="refund-amount"');
    expect(html).toContain('value="200"');
    expect(html).toContain('id="refund-method"');
  });
});

describe("add booking form", () => {
  const data: BookingFormData = {
    units: [
      {
        id: "0b6c1c9e-0000-4000-8000-0000000000a1",
        title: "شقة سكنية",
        propertyId: "p1",
        propertyName: "عقار سكني",
        rentType: "day",
        price: 300,
        guests: 2,
        services: [],
      },
    ],
    contracts: [],
    methods: [{ id: "m1", name: "Cash" }],
    methodsProblem: null,
    banks: [],
  };

  it("opens on the first of three steps with the summary beside it", () => {
    const html = render(<BookingForm data={data} />);
    expect(countOf(html, "data-step-tab=")).toBe(3);
    expect(html).toMatch(/aria-current="step"[^>]*data-step-tab="booking"/);
    for (const text of [
      "الحجز والعميل",
      "العقد والتسعير",
      "معلومات الدفع",
      "نوع الحجز",
      "استقبال",
      "عقار سكني",
      "ملخص الحجز",
      "متابعة",
    ]) {
      expect(html).toContain(text);
    }
    // No price yet: the summary shows the booking, the dates and the guest only (design 05).
    expect(html).not.toContain('data-summary="final"');
    expect(html).not.toContain("السعر النهائي");
    expect(html).not.toContain("style=");
  });

  it("sums the payments against the quote in the summary", () => {
    const html = render(
      <BookingSummary
        draft={{
          ...emptyDraft(),
          unitIds: ["0b6c1c9e-0000-4000-8000-0000000000a1"],
          payments: [{ methodId: "m1", amount: "100", bankId: "" }],
        }}
        data={data}
        quote={{
          state: "ok",
          quote: {
            lines: [],
            total: 300,
            discount: 0,
            tax: 45,
            taxRate: 15,
            insurance: 0,
            final: 345,
          },
        }}
      />,
    );
    expect(html).toContain("345 ر.س");
    expect(html).toContain("100 ر.س");
    expect(html).toContain("245 ر.س");
    expect(html).toContain("مبلغ الضريبة 15%");
  });

  it("names the nights of each rent line", () => {
    const html = render(
      <BookingSummary
        draft={{ ...emptyDraft(), unitIds: ["0b6c1c9e-0000-4000-8000-0000000000a1"] }}
        data={data}
        quote={{
          state: "ok",
          quote: {
            lines: [
              { kind: "saturday", title: null, count: 1, price: 300, total: 300 },
              { kind: "other_days", title: null, count: 3, price: 300, total: 900 },
              { kind: "service", title: "تقديم وجبات", count: 1, price: 100, total: 100 },
            ],
            total: 1300,
            discount: 0,
            tax: 0,
            taxRate: null,
            insurance: 0,
            final: 1300,
          },
        }}
      />,
    );
    expect(html).toContain('السبت <span dir="ltr">300 × 1</span> ليلة');
    expect(html).toContain('الأيام الأخرى <span dir="ltr">300 × 3</span> ليالٍ');
    expect(html).toContain('تقديم وجبات <span dir="ltr">100 × 1</span></dt>');
  });
});

describe("drawer frame (properties)", () => {
  it("still frames the unit drawer of the property page", () => {
    const html = render(
      <DrawerFrame closeHref="/business/properties/p1" title="الوحدة">
        <p>unit</p>
      </DrawerFrame>,
    );
    expect(html).toContain('role="dialog"');
    expect(countOf(html, 'href="/business/properties/p1"')).toBe(2);
  });
});

describe("booking requests (design A-12)", () => {
  const request = {
    id: "r1",
    code: "BN000123",
    guest: "محمد علي",
    checkIn: "2026-12-15 15:00:00",
    checkOut: "2026-12-18 12:00:00",
    amount: 1407.6,
  };

  it("shows accept / refuse before the amount of an expanded request only", () => {
    const html = render(
      <BookingsCards
        list={list}
        filters={noFilters}
        expanded="b2"
        details={<p>details</p>}
        lead={(b, open) => (open && b.status === "pending" ? <RequestActions booking={b} /> : null)}
      />,
    );
    expect(countOf(html, "data-request-actions=")).toBe(1);
    expect(html).toContain('data-request-actions="b2"');
    expect(html).toContain('data-request-action="accept"');
    expect(html).toContain(">قبول<");
    expect(html).toContain(">رفض<");
    expect(html.indexOf("data-request-actions")).toBeLessThan(
      html.indexOf('data-amount="true"', html.indexOf('data-booking="b2"')),
    );
  });

  it("strips a booking waiting for its payment in the brand colour and notes it under the line", () => {
    const html = render(
      <BookingsCards
        list={{ ...list, rows: [{ ...row("p1", "payment_pending"), paymentDueIn: 85491 }] }}
        filters={noFilters}
        expanded={null}
        details={null}
        notice={(b) => <p data-note={b.id}>note</p>}
      />,
    );
    expect(html).toMatch(
      /data-status="payment_pending" class="[^"]*bg-primary text-primary-foreground/,
    );
    expect(html).toContain('data-note="p1"');
  });

  it("shows «غير معروض» instead of an amount the booking does not have yet", () => {
    const html = render(
      <BookingsCards
        list={{
          ...list,
          rows: [
            { ...row("n1", "pending"), amount: null },
            { ...row("n2", "accept"), amount: 0 },
          ],
        }}
        filters={noFilters}
        expanded={null}
        details={null}
      />,
    );
    expect(countOf(html, "data-no-price")).toBe(2);
    expect(html).toContain("غير معروض");
    expect(html).not.toContain('data-amount="true"');
  });

  it("notes the time left to pay, by the server's seconds", () => {
    const html = render(<PaymentDueBanner seconds={85491} title="بانتظار الدفع" body="body" />);
    expect(html).toContain('data-banner="payment_due"');
    expect(html).toContain("23 : 44 : 51");
    expect(html).toContain('data-countdown="85491"');
    expect(html).toContain('role="timer"');
  });

  it("notes a refusal with its reason, and the owner's waiting-for-payment note", () => {
    const refused = render(<RefusedBanner reason="الوحدة تحت الصيانة" />);
    expect(refused).toContain("ملغي");
    expect(refused).toContain("تم رفض الطلب من المؤجر");
    expect(refused).toContain("السبب: الوحدة تحت الصيانة");
    expect(render(<RefusedBanner reason={null} />)).not.toContain("data-refusal-reason");

    const waiting = render(
      <OwnerBookingBanner booking={{ status: "payment_pending", paymentDueIn: 3600 }} />,
    );
    expect(waiting).toContain("بانتظار الدفع");
    expect(waiting).toContain("ويُلغى الحجز تلقائياً إذا لم يتم الدفع خلال 24 ساعة");
    expect(waiting).toContain("01 : 00 : 00");
    expect(
      render(
        <OwnerBookingBanner booking={{ status: "cancel", refused: true, refusalReason: null }} />,
      ),
    ).toContain('data-banner="refused"');
    // A cancellation that was no refusal, and a confirmed booking, have no note.
    expect(render(<OwnerBookingBanner booking={{ status: "cancel", refused: false }} />)).toBe("");
    expect(render(<OwnerBookingBanner booking={{ status: "accept", paymentDueIn: null }} />)).toBe(
      "",
    );
  });

  it("puts the owner's note in the expanded card, and the arrival note in the guest's", () => {
    const owner = render(
      <BookingExpanded booking={{ ...full, status: "payment_pending", paymentDueIn: 60 }} />,
    );
    expect(owner).toContain('data-banner="payment_due"');
    expect(owner).not.toContain("data-remaining-note");
    const guest = render(
      <BookingExpanded
        side="guest"
        booking={{ ...full, status: "accept", price: { ...full.price, remaining: 200 } }}
      />,
    );
    expect(guest).toContain("يتم دفع المبلغ المتبقي للمؤجر عند الوصول");
    expect(guest).not.toContain("data-banner");
    const nothingLeft = render(
      <BookingExpanded
        side="guest"
        booking={{ ...full, status: "accept", price: { ...full.price, remaining: 0 } }}
      />,
    );
    expect(nothingLeft).not.toContain("data-remaining-note");
  });

  it("asks before refusing (design 04): the booking, an optional reason, cancel / back", () => {
    const html = render(<RequestDialog kind="refuse" booking={request} onClose={() => {}} />);
    expect(html).toContain('data-request-dialog="refuse"');
    expect(html).toContain("إلغاء الحجز");
    expect(html).toContain("سيتم رفض طلب الحجز وتغيير حالته إلى «ملغي».");
    expect(html).toContain("محمد علي");
    expect(html).toContain("#BN000123");
    expect(html).toContain("2026-12-15 – 2026-12-18");
    expect(html).toContain("1,407.6 ر.س");
    expect(html).toContain("سبب الرفض (اختياري)");
    expect(html).toContain('maxLength="500"');
    expect(html).toContain(">الغاء الحجز<");
    expect(html).toContain(">رجوع<");
  });

  it("asks before accepting: the 24 hours the guest has to pay", () => {
    const html = render(
      <RequestDialog
        kind="accept"
        booking={{ ...request, checkOut: "2026-12-15 19:00:00", hourly: true }}
        onClose={() => {}}
      />,
      "en",
    );
    expect(html).toContain("Accept the booking request");
    expect(html).toContain("within 24 hours");
    expect(html).toContain("2026-12-15 15:00 – 2026-12-15 19:00");
    expect(html).toContain(">Accept request<");
    expect(html).not.toContain("data-refusal-reason-input");
  });
});
