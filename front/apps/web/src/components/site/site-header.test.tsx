import { describe, expect, it, vi } from "vitest";
import { countOf, render } from "@/test/render";
import { headerSearchHref } from "./header-search";
import { routes } from "./nav";
import { SiteHeader } from "./site-header";
import { signInChoices } from "./sign-in-menu";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const cities = [{ id: "c1", name: "الرياض", image: null }];

describe("site header (B01)", () => {
  it("logo, the search pill, the provider button, the sign-in menu (closed), language", () => {
    const html = render(<SiteHeader signedIn={false} cities={cities} />);
    expect(html).toContain("data-header-logo");
    expect(html).toContain("أي مكان");
    expect(html).toContain("أي اسبوع");
    expect(html).toContain("الضيوف");
    // Desktop pill and the phone row.
    expect(countOf(html, 'role="search"')).toBe(2);
    expect(html).toMatch(/<button[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"/);
    expect(html).toContain("تسجيل الدخول");
    expect(html).not.toContain('role="menu"');
    expect(html).toContain(`href="${routes.becomeProvider}"`);
    expect(html).toContain("اشترك كمزود خدمة");
    expect(html).toContain('hrefLang="en"');
  });

  it("signed in: My account instead of the menu", () => {
    const html = render(<SiteHeader signedIn cities={cities} />);
    expect(html).toContain('href="/account"');
    expect(html).toContain("حسابي");
    expect(html).not.toContain('aria-haspopup="menu"');
  });

  it("the menu offers أفراد and مزود خدمة; «اشترك كمزود خدمة» opens the business flow", () => {
    expect(signInChoices.map((c) => [c.kind, c.href])).toEqual([
      ["user", "/login/user"],
      ["business", "/login/business"],
    ]);
    expect(routes.becomeProvider).toBe("/login/business");
    expect(routes.providerSignup).toBe("/register/provider");
  });

  it("a header search opens the stays page; on the stays page it keeps the filters", () => {
    const state = {
      city: "الرياض",
      dates: { start: "2027-01-10", end: "2027-01-12" },
      guests: { adults: 2, children: 0, infants: 0, pets: 0 },
    } as const;
    expect(headerSearchHref(state, null)).toBe(
      "/stays?city=%D8%A7%D9%84%D8%B1%D9%8A%D8%A7%D8%B6&startDate=2027-01-10&endDate=2027-01-12&adults=2",
    );
    const current = new URLSearchParams("type=t1&page=3&city=Jeddah&adults=4&minPrice=100");
    expect(headerSearchHref({ ...state, city: "" }, current)).toBe(
      "/stays?type=t1&minPrice=100&startDate=2027-01-10&endDate=2027-01-12&adults=2",
    );
  });

  it("English labels", () => {
    const html = render(<SiteHeader signedIn={false} cities={cities} />, "en");
    expect(html).toContain("Sign in");
    expect(html).toContain("Anywhere");
    expect(html).toContain("Join as a service provider");
  });
});
