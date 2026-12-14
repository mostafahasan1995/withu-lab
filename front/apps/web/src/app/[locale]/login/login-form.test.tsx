import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import { LoginForm } from "./login-form";

vi.mock("@/lib/auth-actions", () => ({ loginAction: vi.fn() }));

describe("sign-in forms", () => {
  it("business: phone code only, the actor is fixed (no account type radio)", () => {
    const html = render(<LoginForm locale="ar" actor="business" method="phone" />);
    expect(html).toContain('<input type="hidden" name="actor" value="business"/>');
    expect(html).not.toMatch(/type="radio"[^>]*name="actor"/);
    expect(html).not.toContain("نوع الحساب");
    expect(html).toContain('name="phone"');
    expect(html).toContain('name="channel"');
    expect(html).toContain("أرسل الرمز");
  });

  it("business never shows the email + password form", () => {
    const html = render(<LoginForm locale="ar" actor="business" method="email" />);
    expect(html).not.toContain('name="password"');
    expect(html).toContain('value="business"');
  });

  it("user: phone code, or email + password; next goes along", () => {
    const phone = render(
      <LoginForm locale="ar" actor="ordinary" method="phone" next="/ar/account" />,
    );
    expect(phone).toContain('<input type="hidden" name="actor" value="ordinary"/>');
    expect(phone).toContain('<input type="hidden" name="next" value="/ar/account"/>');
    const email = render(<LoginForm locale="ar" actor="ordinary" method="email" />);
    expect(email).toContain('name="email"');
    expect(email).toContain('name="password"');
  });
});
