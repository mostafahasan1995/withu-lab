import { describe, expect, it, vi } from "vitest";
import { countOf, render } from "@/test/render";
import { BusinessAuthForm } from "./business-auth-form";

const action = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));

vi.mock("@/lib/business-auth-actions", () => ({ businessAuthAction: vi.fn() }));
// The form's state as the server action answered it.
vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>();
  return { ...react, useActionState: () => [action.state, vi.fn(), false] };
});

const codeStep = {
  step: "code",
  typed: "550610408",
  phone: "0550610408",
  sentTo: "966550610408",
  channel: "sms",
  sentAt: 1,
  seq: 1,
};

describe("business flow form (B03)", () => {
  it("phone step: +966, the phone, a WhatsApp and an SMS button, the providers note", () => {
    action.state = {};
    const html = render(<BusinessAuthForm locale="ar" next="/ar/business/units" />);
    expect(html).toContain('data-step="phone"');
    expect(html).toContain("رقم الجوال");
    expect(html).toContain("+966");
    expect(html).toMatch(/<input(?=[^>]*name="phone")[^>]*placeholder="5XXXXXXXX"/);
    expect(html).toMatch(/<button(?=[^>]*name="channel")[^>]*value="whatsapp"/);
    expect(html).toMatch(/<button(?=[^>]*name="channel")[^>]*value="sms"/);
    expect(html).toContain("إرسال الرمز عبر واتساب");
    expect(html).toContain("إرسال الرمز عبر SMS");
    expect(html).toContain("مساحة دخول مخصصة لمزودي الخدمة");
    expect(html).toContain('<input type="hidden" name="next" value="/ar/business/units"/>');
  });

  it("phone step keeps the typed phone and says what is wrong", () => {
    action.state = { typed: "123", error: "phoneInvalid", seq: 2 };
    const html = render(<BusinessAuthForm locale="ar" />);
    expect(html).toMatch(/<input(?=[^>]*name="phone")[^>]*value="123"/);
    expect(html).toContain('data-auth-error="phoneInvalid"');
    expect(html).toContain('aria-invalid="true"');
  });

  it("code step: where it went (SMS or WhatsApp), «تعديل», 4 boxes, the countdown", () => {
    action.state = codeStep;
    const html = render(<BusinessAuthForm locale="ar" />);
    expect(html).toContain('data-step="code"');
    expect(html).toContain('data-sent-channel="sms"');
    expect(html).toContain(">SMS</strong>");
    expect(html).toContain("+966 550610408");
    expect(html).toMatch(/<button(?=[^>]*name="intent")[^>]*value="edit"/);
    expect(countOf(html, 'name="code_')).toBe(4);
    expect(html).toContain("ينتهي خلال 03:00");
    expect(html).toContain("يرجى منك عدم مشاركة رمز التحقق مع أي شخص.");
    // Enter verifies: the verify button is the form's first submit button.
    expect(html.indexOf('value="verify"')).toBeLessThan(html.indexOf('value="edit"'));

    action.state = { ...codeStep, channel: "whatsapp", error: "codeWrong" };
    const wrong = render(<BusinessAuthForm locale="ar" />);
    expect(wrong).toContain(">واتساب</strong>");
    expect(wrong).toContain('data-auth-error="codeWrong"');
    expect(wrong).toContain("رمز التحقق غير صحيح أو انتهت صلاحيته.");
  });

  it("English", () => {
    action.state = {};
    const html = render(<BusinessAuthForm locale="en" />, "en");
    expect(html).toContain("Send the code by WhatsApp");
    expect(html).toContain("Mobile number");
  });
});
