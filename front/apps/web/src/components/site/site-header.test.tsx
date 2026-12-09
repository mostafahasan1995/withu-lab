import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import { routes } from "./nav";
import { SiteHeader } from "./site-header";
import { signInChoices } from "./sign-in-menu";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));

describe("site header sign-in", () => {
  it("signed out: a sign-in menu button (closed), no direct link to the old login form", () => {
    const html = render(<SiteHeader signedIn={false} />);
    expect(html).toMatch(/<button[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"/);
    expect(html).toContain("تسجيل الدخول");
    expect(html).not.toContain('href="/login"');
    expect(html).not.toContain('role="menu"');
    expect(html).toContain(`href="${routes.becomeProvider}"`);
  });

  it("signed in: My account instead of the menu", () => {
    const html = render(<SiteHeader signedIn />);
    expect(html).toContain('href="/account"');
    expect(html).toContain("حسابي");
    expect(html).not.toContain('aria-haspopup="menu"');
  });

  it("the menu offers the user and the business forms, in that order", () => {
    expect(signInChoices.map((c) => [c.kind, c.href])).toEqual([
      ["user", "/login/user"],
      ["business", "/login/business"],
    ]);
    expect(routes.becomeProvider).toBe("/register/provider");
  });

  it("English labels", () => {
    expect(render(<SiteHeader signedIn={false} />, "en")).toContain("Sign in");
  });
});
