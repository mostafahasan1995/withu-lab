import { describe, expect, it } from "vitest";
import type { HostReview } from "@/lib/hosts/host-profile";
import { countOf, render } from "@/test/render";
import { HostReviews } from "./host-reviews";

const reviews: HostReview[] = Array.from({ length: 12 }, (_, i) => ({
  id: `r${i + 1}`,
  name: `ضيف ${i + 1}`,
  date: "2026-12-08",
  rating: 4,
  text: `تعليق ${i + 1}`,
}));

describe("HostReviews", () => {
  it("shows the average with one decimal, the count, the first 5 reviews and «عرض المزيد»", () => {
    const html = render(<HostReviews rating={3.8333} count={23} reviews={reviews} />);
    expect(html).toContain("تقييمات الضيوف");
    expect(html).toContain(">3.8<");
    expect(html).toContain("23 تقييماً");
    expect(countOf(html, "data-review=")).toBe(5);
    expect(html).toContain("ضيف 1<");
    expect(html).toContain("ضيف 5<");
    expect(html).not.toContain("ضيف 6<");
    expect(html).toContain("عرض المزيد");
  });

  it("no «عرض المزيد» when every review fits", () => {
    const html = render(<HostReviews rating={4} count={3} reviews={reviews.slice(0, 3)} />);
    expect(countOf(html, "data-review=")).toBe(3);
    expect(html).not.toContain("data-reviews-more");
  });

  it("no reviews: no numbers, only «لا توجد تقييمات بعد»", () => {
    const html = render(<HostReviews rating={0} count={0} reviews={[]} />);
    expect(html).toContain("لا توجد تقييمات بعد");
    expect(html).not.toContain("data-reviews-average");
    expect(html).not.toContain("data-review=");
  });

  it("English", () => {
    const html = render(
      <HostReviews rating={4.25} count={1} reviews={reviews.slice(0, 1)} />,
      "en",
    );
    expect(html).toContain("Guest reviews");
    expect(html).toContain("1 review");
    expect(html).toContain(">4.3<");
  });
});
