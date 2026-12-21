import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import { LoginForm } from "./login-form";

const action = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));

vi.mock("@/lib/auth-actions", () => ({ loginAction: vi.fn() }));
// The form's state as the server action answered it.
vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>();
  return {
    ...react,
    useActionState: () => [action.state, vi.fn(), false],
  };
});

describe("sign-in forms", () => {
  it("business: phone code only, the actor is fixed (no account type radio)", () => {
    action.state = {};
    const html = render(<LoginForm locale="ar" actor="business" method="phone" />);
    expect(html).toContain('<input type="hidden" name="actor" value="business"/>');
    expect(html).not.toMatch(/type="radio"[^>]*name="actor"/);
    expect(html).not.toContain("نوع الحساب");
    expect(html).toContain('name="phone"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('name="channel"');
    expect(html).toContain("أرسل الرمز");
  });

  it("business never shows the email + password form", () => {
    action.state = {};
    const html = render(<LoginForm locale="ar" actor="business" method="email" />);
    expect(html).not.toContain('name="password"');
    expect(html).toContain('value="business"');
  });

  it("user: phone code, or email + password; next goes along", () => {
    action.state = {};
    const phone = render(
      <LoginForm locale="ar" actor="ordinary" method="phone" next="/ar/account" />,
    );
    expect(phone).toContain('<input type="hidden" name="actor" value="ordinary"/>');
    expect(phone).toContain('<input type="hidden" name="next" value="/ar/account"/>');
    const email = render(<LoginForm locale="ar" actor="ordinary" method="email" />);
    expect(email).toContain('name="email"');
    expect(email).toContain('name="password"');
  });

  it("shows one message per field and case, next to its field", () => {
    action.state = { fields: { phone: "invalid" } };
    const phone = render(<LoginForm locale="ar" actor="ordinary" method="phone" />);
    expect(phone).toContain("اكتب رقم جوال سعودي صحيح يبدأ بـ 05 (10 أرقام).");
    expect(phone).toContain('aria-describedby="phone-error"');
    expect(phone).not.toContain("تحقق من البيانات المدخلة");

    action.state = { fields: { email: "invalid", password: "required" }, email: "a@" };
    const email = render(<LoginForm locale="ar" actor="ordinary" method="email" />, "en");
    expect(email).toContain("This email address is not valid.");
    expect(email).toContain("Enter your password.");

    action.state = { error: "invalid_credentials" };
    expect(render(<LoginForm locale="ar" actor="ordinary" method="email" />)).toContain(
      "بيانات الدخول غير صحيحة.",
    );
    action.state = { error: "rate_limited" };
    expect(render(<LoginForm locale="ar" actor="ordinary" method="phone" />)).toContain(
      "محاولات كثيرة",
    );
  });

  it("the code step: a wrong code has its own message, resend waits a minute", () => {
    action.state = {
      step: "code",
      actor: "ordinary",
      phone: "966551234599",
      sentTo: "966551234599",
      sentAt: 1,
      error: "invalid_credentials",
    };
    const html = render(<LoginForm locale="ar" actor="ordinary" method="phone" />);
    expect(html).toContain("رمز التحقق غير صحيح أو انتهت صلاحيته.");
    expect(html).toContain('<input type="hidden" name="phone" value="966551234599"/>');
    expect(html).toContain("إعادة الإرسال بعد 60 ث");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*data-resend-wait="60"/);
  });
});
