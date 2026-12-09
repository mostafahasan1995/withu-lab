import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import { ProviderSignupForm } from "./provider-signup-form";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("@/lib/provider-signup-actions", () => ({ providerSignupAction: vi.fn() }));

const RIYADH = { id: "7d1f3c2e-0000-4000-8000-000000000001", name: "الرياض" };
const cities = [RIYADH];
/** The opening tag of the field named `name`. */
const tagOf = (html: string, tag: string, name: string) =>
  new RegExp(`<${tag}[^>]*name="${name}"[^>]*>`).exec(html)?.[0] ?? "";

describe("provider sign-up form", () => {
  it("has every field; all required except the commercial registration number", () => {
    const html = render(<ProviderSignupForm locale="ar" next="/ar/business" cities={cities} />);
    for (const label of [
      "الاسم الكامل",
      "اسم المنشأة",
      "رقم الجوال",
      "البريد الإلكتروني",
      "المدينة",
      "رقم السجل التجاري",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("(اختياري)");
    for (const name of ["fullName", "establishment", "phone", "email"]) {
      expect(tagOf(html, "input", name)).toContain('required=""');
    }
    expect(tagOf(html, "select", "city")).toContain('required=""');
    expect(tagOf(html, "input", "cr")).not.toBe("");
    expect(tagOf(html, "input", "cr")).not.toContain("required");
    expect(html).toContain(`<option value="${RIYADH.id}">الرياض</option>`);
    expect(html).toContain('<input type="hidden" name="next" value="/ar/business"/>');
    expect(html).toContain("أرسل رمز التحقق");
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
  });
});
