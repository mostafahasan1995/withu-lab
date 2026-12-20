import { describe, expect, it, vi } from "vitest";
import { countOf, render } from "@/test/render";
import { ReviewStayButton, ReviewStayWindow } from "./review-stay";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/account/stay-review-actions", () => ({
  reviewMyStayAction: async () => ({ ok: true }),
}));

const unit = { title: "شقة غير مفروشة", address: "الرياض-شارع العليا-العليا" };
const done = "/account/bookings?notice=reviewed";

describe("rate your stay (design A07)", () => {
  it("the card's outline button, closed", () => {
    const html = render(<ReviewStayButton id="b1" code="BN000010" unit={unit} doneHref={done} />);
    expect(html).toContain('data-review-stay="b1"');
    expect(html).toContain("قيّم إقامتك");
    expect(html).toContain('aria-label="قيّم إقامتك في الحجز BN000010"');
    expect(html).not.toContain("<dialog");
    const en = render(
      <ReviewStayButton id="b1" code="BN000010" unit={unit} doneHref={done} />,
      "en",
    );
    expect(en).toContain("Rate your stay");
  });

  it("the window: unit, five required criteria with the overall chip, comment, host", () => {
    const html = render(
      <ReviewStayWindow id="b1" unit={unit} doneHref={done} onClose={() => {}} />,
    );
    for (const text of [
      "قيّم إقامتك",
      "شاركنا رأيك في الاقامة",
      "شقة غير مفروشة",
      "الرياض-شارع العليا-العليا",
      "تقييم الوحدة",
      "جميع المعايير إلزامية",
      "التقييم العام",
      "النظافة",
      "دقة الوصف",
      "تسجيل الوصول",
      "التواصل",
      "القيمة مقابل السعر",
      "تعليق على الوحدة",
      "اختياري",
      "اكتب تعليقك على الوحدة...",
      "تقييم المضيف",
      "سبب التقييم",
      "إلزامي",
      "اكتب سبب تقييمك للمضيف...",
      "ارسال",
      "إلغاء",
    ]) {
      expect(html, text).toContain(text);
    }
    // Five criteria + the host: six rows of five radios each.
    expect(countOf(html, 'role="radiogroup"')).toBe(6);
    expect(countOf(html, 'type="radio"')).toBe(30);
    expect(html).toContain('data-overall="–"');
    expect(countOf(html, "<textarea")).toBe(2);
    expect(countOf(html, 'maxLength="1000"')).toBe(2);
    expect(html).toContain('data-dialog="review-stay"');
    expect(html).toContain('aria-labelledby="');
    expect(html).not.toContain('role="alert"');
    // CSP: no inline styles.
    expect(html).not.toContain('style="');
  });

  it("speaks English too", () => {
    const html = render(
      <ReviewStayWindow id="b1" unit={null} doneHref={done} onClose={() => {}} />,
      "en",
    );
    for (const text of [
      "Rate your stay",
      "Unit rating",
      "All criteria are required",
      "Overall",
      "Cleanliness",
      "Value for money",
      "Host rating",
      "Reason for the rating",
      "Send",
      "Cancel",
      "1 star of 5",
      "5 stars of 5",
    ]) {
      expect(html, text).toContain(text);
    }
    expect(html).not.toContain("data-review-unit");
  });
});
