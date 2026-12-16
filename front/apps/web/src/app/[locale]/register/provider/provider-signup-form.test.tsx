import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import { ProviderSignupForm } from "./provider-signup-form";

vi.mock("@/lib/provider-signup-actions", () => ({ providerSignupAction: vi.fn() }));

const RIYADH = { id: "7d1f3c2e-0000-4000-8000-000000000001", name: "الرياض" };
const cities = [RIYADH];
/** The opening tag of the field named `name`. */
const tagOf = (html: string, tag: string, name: string) =>
  new RegExp(`<${tag}[^>]*name="${name}"[^>]*>`).exec(html)?.[0] ?? "";

describe("provider sign-up form (B04)", () => {
  it("has the design's fields, no phone; all required except the registration number", () => {
    const html = render(<ProviderSignupForm locale="ar" next="/ar/business" cities={cities} />);
    for (const label of [
      "الاسم الكامل",
      "اسم المنشأة",
      "البريد الإلكتروني",
      "المدينة",
      "رقم السجل التجاري",
      "تسجيل",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("(اختياري)");
    expect(html).not.toContain('name="phone"');
    expect(html).not.toContain('name="code"');
    for (const name of ["fullName", "establishment", "email"]) {
      expect(tagOf(html, "input", name)).toContain('required=""');
    }
    expect(tagOf(html, "input", "email")).toContain('placeholder="name@example.com"');
    expect(tagOf(html, "select", "city")).toContain('required=""');
    expect(tagOf(html, "input", "cr")).not.toBe("");
    expect(tagOf(html, "input", "cr")).not.toContain("required");
    expect(html).toContain(`<option value="${RIYADH.id}" class="text-foreground">الرياض</option>`);
    expect(html).toContain('<input type="hidden" name="next" value="/ar/business"/>');
  });

  it("says so when there are no cities", () => {
    expect(render(<ProviderSignupForm locale="ar" cities={[]} />)).toContain(
      "لا توجد مدن متاحة الآن",
    );
  });

  it("English labels", () => {
    const html = render(<ProviderSignupForm locale="en" cities={cities} />, "en");
    expect(html).toContain("Establishment name");
    expect(html).toContain("(optional)");
    expect(html).toContain("Sign up");
  });
});
