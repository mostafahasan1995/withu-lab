import { describe, expect, it, vi } from "vitest";
import { MyBookingPayment } from "@/components/account/my-booking-payment";
import { PayWindow } from "@/components/account/pay-now";
import { PaymentResultWindow } from "@/components/account/payment-result-window";
import { toResultBooking, type ResultBooking } from "@/lib/stays/checkout";
import type { StayDetails } from "@/lib/stays/stay-details";
import { countOf, render } from "@/test/render";
import { BookingResult } from "./booking-result";
import { CheckoutPage } from "./checkout-page";
import { PayChoiceList } from "./pay-choice";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <span data-image={src} title={alt} />,
}));
// Markup tests only need functions for the server actions.
vi.mock("@/lib/stays/checkout-actions", () => ({
  quoteCheckoutAction: async () => ({ ok: false, problem: "unavailable" }),
  bookStayAction: async () => ({ ok: false, problem: "unavailable" }),
  payBookingAction: async () => ({ ok: false, problem: "unavailable" }),
}));
vi.mock("@/lib/stays/stay-actions", () => ({
  contactHostAction: async () => ({ ok: true }),
  reportReasonsAction: async () => ({ ok: true, reasons: [] }),
  reportStayAction: async () => ({ ok: true }),
}));

const UNIT = "94185325-4afe-4ba2-8c8b-eadd9c135677";
const ID = "0b6c1c9e-0000-4000-8000-0000000000a1";

const booking = (over: Record<string, unknown> = {}): ResultBooking =>
  toResultBooking(
    {
      id: ID,
      unique_id: "BN000124",
      status: "payment_pending",
      rent_type: "day",
      from: "2026-12-12 00:00:00",
      to: "2026-12-15 00:00:00",
      num_days: 3,
      final_price: "3833.05",
      received_amount: "0",
      remaining_amount: "3833.05",
      price_calculation_details: {
        details_unit_prices: [{ deposit: 30 }],
        partial_amount: 1152.9,
        balance: 2680.15,
      },
      property: { name: "عقار", user: { username: "أحمد" } },
      units: [{ id: UNIT, title: "شقة سكنية كسوة ديلوكس" }],
      ...over,
    },
    "ar",
  )!;

describe("booking result pages", () => {
  it("says the request was sent, without a payment", () => {
    const html = render(
      <BookingResult
        view="requested"
        booking={booking({ status: "pending" })}
        retry="full"
        reason={null}
      />,
    );
    expect(html).toContain('data-result="requested"');
    expect(html).toContain("تم إرسال طلبك للمضيف");
    expect(html).toContain("بانتظار موافقة المضيف");
    expect(html).toContain("BN000124");
    expect(html).toContain("12 ديسمبر 2026");
    expect(html).toContain("15 ديسمبر 2026");
    expect(html).toContain("3 ليالٍ");
    expect(html).toContain("متابعة حجوزاتي");
    expect(html).toContain("راسل المضيف");
    expect(html).toContain(`href="/account/bookings/${ID}"`);
  });

  it("waits on a pending payment, without retry or contact", () => {
    const html = render(
      <BookingResult view="pending" booking={booking()} retry="deposit" reason={null} />,
    );
    expect(html).toContain("جارٍ تأكيد عملية الدفع");
    expect(html).toContain("جارٍ التحقق من الحالة");
    expect(html).toContain("data-polling");
    expect(html).not.toContain("data-retry");
    expect(html).not.toContain("راسل المضيف");
  });

  it("shows what was paid and what is left on success", () => {
    const html = render(
      <BookingResult
        view="success"
        booking={booking({
          status: "accept",
          received_amount: "1152.9",
          remaining_amount: "2680.15",
        })}
        retry="deposit"
        reason={null}
      />,
    );
    expect(html).toContain("تم تأكيد حجزك!");
    expect(html).toContain('data-amount-of="paid" data-amount="1152.9"');
    expect(html).toContain('data-amount-of="remaining" data-amount="2680.15"');
    expect(html).toContain("المتبقي يُدفع للمؤجر عند الوصول.");
    expect(html).toContain("عرض حجوزاتي");
  });

  it("offers a retry with the same choice and names the reason on failure", () => {
    const html = render(
      <BookingResult view="failed" booking={booking()} retry="deposit" reason="card_declined" />,
    );
    expect(html).toContain("لم تكتمل عملية الدفع");
    expect(html).toContain('data-retry="deposit"');
    expect(html).toContain("إعادة المحاولة");
    expect(html).toContain("رُفضت البطاقة.");
    expect(html).toContain("لديك 24 ساعة لإتمام الدفع.");
  });

  it("speaks English", () => {
    const html = render(
      <BookingResult view="failed" booking={booking()} retry="full" reason={null} />,
      "en",
    );
    expect(html).toContain("The payment was not completed");
    expect(html).toContain("You have 24 hours to complete the payment.");
  });
});

describe("payment choice", () => {
  it("offers the deposit only when the unit has one, with what is left", () => {
    const withDeposit = render(
      <PayChoiceList
        value="deposit"
        onChange={() => {}}
        deposit={1152.9}
        total={3833.05}
        balance={2680.15}
      />,
    );
    expect(countOf(withDeposit, "data-pay-choice=")).toBe(2);
    expect(withDeposit).toContain("دفع العربون فقط");
    expect(withDeposit).toContain('data-pay-later="true" data-amount="2680.15"');
    const fullOnly = render(
      <PayChoiceList value="full" onChange={() => {}} deposit={null} total={3833.05} balance={0} />,
    );
    expect(countOf(fullOnly, "data-pay-choice=")).toBe(1);
    expect(fullOnly).not.toContain("data-pay-later");
  });
});

describe("my booking payment strip", () => {
  it("offers to pay a booking that waits for its payment", () => {
    const html = render(<MyBookingPayment booking={booking()} />);
    expect(html).toContain(`data-pay-now="${ID}"`);
    expect(html).toContain("ادفع الآن");
  });

  it("shows paid and remaining of a confirmed booking, with the arrival note", () => {
    const html = render(
      <MyBookingPayment
        booking={booking({
          status: "accept",
          received_amount: "1152.9",
          remaining_amount: "2680.15",
        })}
      />,
    );
    expect(html).toContain("المدفوع");
    expect(html).toContain('data-money-of="remaining" data-amount="2680.15"');
    expect(html).toContain("المتبقي يُدفع للمؤجر عند الوصول.");
    const paidAll = render(
      <MyBookingPayment
        booking={booking({ status: "accept", received_amount: "3833.05", remaining_amount: "0" })}
      />,
    );
    expect(paidAll).not.toContain("data-remaining-note");
    expect(render(<MyBookingPayment booking={booking({ status: "pending" })} />)).toBe("");
  });
});

describe("checkout page", () => {
  const stay: Pick<
    StayDetails,
    | "id"
    | "title"
    | "city"
    | "district"
    | "photos"
    | "rating"
    | "instant"
    | "services"
    | "capacity"
    | "minStay"
    | "maxStay"
    | "terms"
  > = {
    id: UNIT,
    title: "شقة سكنية كسوة ديلوكس",
    city: "جدة",
    district: "حي الشاطئ",
    photos: ["/media/images/PropertySection/Unit/a.webp"],
    rating: {
      overall: 3.8,
      count: 5,
      scores: { cleanliness: 4, accuracy: 4, checkIn: 4, communication: 4, value: 4 },
    },
    instant: true,
    services: [
      { id: "s1", name: "تقديم وجبات", price: 100, required: true },
      { id: "s2", name: "تنظيف إضافي", price: 100, required: false },
    ],
    capacity: 6,
    minStay: 0,
    maxStay: 0,
    terms: {
      conditions: null,
      insurance: 500,
      cancellationPolicy: null,
      freeCancellationDays: null,
    },
  };
  const page = (instant: boolean, mode: "day" | "hour" = "day") =>
    render(
      <CheckoutPage
        stay={{ ...stay, instant }}
        calendar={{ taken: [], closed: [], hours: {} }}
        initial={
          mode === "day"
            ? { mode, from: "2026-12-12", to: "2026-12-15", adults: 2, children: 1, services: [] }
            : {
                mode,
                from: "2026-12-12 16:00:00",
                to: "2026-12-12 18:00:00",
                adults: 1,
                children: 0,
                services: [],
              }
        }
        today="2026-12-01"
        hourNow={9}
      />,
    );

  it("has every card of the design and the pay button of an instant unit", () => {
    const html = page(true);
    for (const name of ["unit", "trip", "services", "coupon", "note", "gift", "terms", "price"]) {
      expect(html).toContain(`data-card="${name}"`);
    }
    expect(html).toContain("راجع تفاصيل حجزك");
    expect(html).toContain("12–15 ديسمبر");
    expect(html).toContain("3 ضيوف · 2 بالغ · 1 طفل");
    expect(html).toContain("خدمة الزامية");
    expect(countOf(html, 'data-submit="pay"')).toBe(2);
    expect(html).toContain("data-pay-bar");
  });

  it("asks for a request on a unit that books on request; shows the hours of an hour booking", () => {
    expect(page(false)).toContain('data-submit="request"');
    expect(page(false)).toContain("طلب حجز");
    const hourly = page(true, "hour");
    expect(hourly).toContain('data-mode="hour"');
    expect(hourly).toContain("12/12/2026");
    expect(hourly).toContain("4:00 م - 6:00 م");
  });
});

describe("pay now from My Bookings (designs حجوزاتي 02-05)", () => {
  it("opens «اتمام الدفع»: the unit, deposit or full, what is left for later, pay / cancel", () => {
    const b = booking({
      property: { name: "عقار", location: { city: "جدة", neighborhood: "حي الشاطئ" } },
      units: [
        {
          id: UNIT,
          title: "شقة سكنية كسوة ديلوكس",
          "main-image": "images/PropertySection/Unit/a.webp",
          rating_details: { current_overall_rating: 3.8 },
        },
      ],
    });
    const html = render(
      <PayWindow id={ID} options={b.pay!} unit={b.unitCard} onClose={() => {}} />,
    );
    expect(html).toContain('data-dialog="pay-now"');
    expect(html).toContain("اتمام الدفع");
    expect(html).toContain("الدفع من اجل الحجز");
    expect(html).toContain("ملخص الوحدة");
    expect(html).toContain("شقة سكنية كسوة ديلوكس");
    expect(html).toContain("جدة · حي الشاطئ");
    expect(html).toContain("3.8");
    expect(html).toContain("دفع العربون فقط");
    expect(html).toContain("دفع المبلغ كاملاً");
    expect(html).toContain('data-amount="1152.9"');
    expect(html).toContain('data-amount="3833.05"');
    expect(html).toContain("المتبقي لاحقاً");
    expect(html).toContain('data-amount="2680.15"');
    expect(html).toContain("data-pay-submit");
  });

  it("shows the payment result in a window over My Bookings, the retry coming back there", () => {
    const html = render(
      <PaymentResultWindow closeHref="/account/bookings" labelledBy="payment-result-title">
        <BookingResult
          view="failed"
          booking={booking()}
          retry="deposit"
          reason={null}
          back="bookings"
          headingId="payment-result-title"
        />
      </PaymentResultWindow>,
    );
    expect(html).toContain('data-dialog="payment-result"');
    expect(html).toContain('aria-labelledby="payment-result-title"');
    expect(html).toContain('id="payment-result-title"');
    expect(html).toContain('data-result="failed"');
    expect(html).toContain('data-retry="deposit"');
    expect(html).toContain("لديك 24 ساعة لإتمام الدفع");
  });
});
