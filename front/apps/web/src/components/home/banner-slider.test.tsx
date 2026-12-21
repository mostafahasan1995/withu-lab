import { describe, expect, it } from "vitest";
import { type HomeBanner, titleLines } from "@/lib/catalog/banners";
import { countOf, render } from "@/test/render";
import { BannerSlider } from "./banner-slider";

const banner = (id: string, title: string, external = false): HomeBanner => ({
  id,
  title: titleLines(title),
  plainTitle: title.replace(/\*/g, ""),
  description: "اكتشف إقامات استثنائية، واختر المساحة التي تشبهك.",
  button: external
    ? { text: "انضم كمزود خدمة", href: "https://partners.example.com/join", external: true }
    : { text: "عرض الاقامات", href: "/ar/stays", external: false },
  image: `/media/images/Banner/${id}.jpg`,
});

const three = [
  banner("a", "مكانك المفضل\nقد يكون *أقرب مما تتخيل.*"),
  banner("b", "عندك عقار؟\nاجعل الفرص تصلك.", true),
  banner("c", "لحظات تستحق أن تعيشها"),
];

describe("home banner slider (design A06)", () => {
  const html = render(<BannerSlider slot={1} banners={three} priority />);

  it("is a labelled carousel with one slide shown and the others inert", () => {
    expect(html).toContain('aria-roledescription="عرض شرائح"');
    expect(html).toContain('aria-label="البنر 1"');
    expect(html).toContain('data-slider="1"');
    expect(countOf(html, "data-slide=")).toBe(3);
    expect(countOf(html, 'data-active="true"')).toBe(1);
    expect(countOf(html, "inert=")).toBe(2);
    expect(countOf(html, 'aria-hidden="true" data-slide')).toBe(0);
    expect(html).toContain('aria-label="1 من 3"');
    expect(html).not.toContain("style=");
  });

  it("shows the title on two lines with its starred words orange, stars hidden", () => {
    expect(html).toContain(
      '<span class="block">مكانك المفضل</span><span class="block">قد يكون <span class="text-highlight" data-highlight="true">أقرب مما تتخيل.</span></span>',
    );
    expect(html).not.toContain("*");
  });

  it("has the description, the button and the photo", () => {
    expect(html).toContain("اكتشف إقامات استثنائية، واختر المساحة التي تشبهك.");
    expect(html).toMatch(/<a href="\/ar\/stays" data-slide-button="true"[^>]*>عرض الاقامات<\/a>/);
    expect(html).toMatch(
      /<a href="https:\/\/partners\.example\.com\/join" target="_blank" rel="noopener noreferrer"[^>]*>انضم كمزود خدمة<span class="sr-only"> \(يفتح في نافذة جديدة\)<\/span><\/a>/,
    );
    expect(html).toContain("%2Fmedia%2Fimages%2FBanner%2Fa.jpg");
  });

  it("has the 01 / 03 indicator and a bar per slide, the first one current", () => {
    expect(html).toMatch(
      /data-slider-counter="true"><span[^>]*>01<\/span><span aria-hidden="true">\/<\/span><span[^>]*>03<\/span>/,
    );
    expect(countOf(html, "data-slider-bar=")).toBe(3);
    expect(html).toContain('aria-label="عرض الشريحة 1 من 3" aria-current="true"');
    expect(html).toContain('aria-label="عرض الشريحة 3 من 3"');
  });

  it("has no indicator for a single slide and nothing without slides", () => {
    const one = render(<BannerSlider slot={2} banners={[three[0]!]} />);
    expect(one).toContain('data-slider="2"');
    expect(one).not.toContain("data-slider-indicator");
    expect(one).not.toContain("inert");
    expect(render(<BannerSlider slot={2} banners={[]} />)).toBe("");
  });

  it("renders in English", () => {
    const en = render(<BannerSlider slot={2} banners={three} />, "en");
    expect(en).toContain('aria-roledescription="carousel"');
    expect(en).toContain('aria-label="Banner 2"');
    expect(en).toContain('aria-label="Show slide 2 of 3"');
    expect(en).toContain("(opens in a new tab)");
  });
});
