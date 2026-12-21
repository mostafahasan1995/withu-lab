import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import { ClauseNav } from "./clause-nav";
import { ContactForm } from "./contact-form";
import { ContentHero, SavedTitle } from "./content-hero";

const FROM = "#281D3C"; // style-lint-ignore (data: the design's gradient)
const TO = "#644896"; // style-lint-ignore

vi.mock("@/lib/content/contact-actions", () => ({
  sendContactMessageAction: vi.fn(),
}));

describe("content hero", () => {
  it("draws the admin's gradient as SVG stops and highlights the saved title", () => {
    const html = render(
      <ContentHero
        badge="معك في كل خطوة · WithU"
        title={<SavedTitle title="تجربة واضحة.. وشروط شفافة" />}
        description="اطّلع على الشروط"
        colorFrom={FROM}
        colorTo={TO}
      />,
    );
    expect(html).toContain(`stop-color="${FROM}"`);
    expect(html).toContain(`stop-color="${TO}"`);
    expect(html).not.toContain("style=");
    expect(html).toContain('<span class="text-highlight">وشروط شفافة</span>');
    expect(html).toContain("معك في كل خطوة · WithU");
  });

  it("uses the theme colours when the backend sent none", () => {
    const html = render(
      <ContentHero badge="b" title="t" description="d" colorFrom={null} colorTo={null} />,
    );
    expect(html).toContain("[stop-color:var(--scrim)]");
    expect(html).toContain("[stop-color:var(--primary)]");
    expect(html).not.toContain("stop-color=");
  });
});

describe("clause side list", () => {
  it("links every clause to its anchor; the first one is active", () => {
    const html = render(
      <ClauseNav
        label="محتويات الصفحة"
        items={[
          { number: 1, title: "مقدمة" },
          { number: 2, title: "المعلومات التي قد نجمعها" },
        ]}
      />,
    );
    expect(html).toContain('aria-label="محتويات الصفحة"');
    expect(html).toMatch(/href="#clause-1"[^>]*aria-current="location"/);
    expect(html).toMatch(/href="#clause-2"(?![^>]*aria-current)/);
    expect(html).toContain("المعلومات التي قد نجمعها");
  });
});

describe("contact form", () => {
  it("has the designed fields, a phone placeholder (not an e-mail) and the send button", () => {
    const html = render(<ContactForm locale="ar" />);
    for (const label of ["الاسم الكامل", "البريد الإلكتروني", "رقم الجوال", "رسالتك"]) {
      expect(html).toContain(label);
    }
    expect(html).toMatch(/id="contact-phone"[^>]*placeholder="05XXXXXXXX"/);
    expect(html).toMatch(/id="contact-email"[^>]*placeholder="name@example.com"/);
    expect(html).toContain("إرسال الرسالة");
    expect(html).toContain('name="locale" value="ar"');
  });

  it("English", () => {
    const html = render(<ContactForm locale="en" />, "en");
    expect(html).toContain("Send message");
    expect(html).toContain("Full name");
  });
});
