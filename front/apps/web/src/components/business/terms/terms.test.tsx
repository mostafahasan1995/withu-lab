import { describe, expect, it, vi } from "vitest";
import { currentPage } from "@/components/business/shell/nav";
import { emptyTerms, type Terms } from "@/lib/business/terms";
import { countOf, render } from "@/test/render";
import { TermsForm } from "./terms-form";
import { TermsError, TermsSaved } from "./terms-notices";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The form posts to a server action; markup tests only need a function.
vi.mock("@/lib/business/terms-actions", () => ({ saveTermsAction: async () => ({}) }));

const terms: Terms = {
  insurance: true,
  insuranceValue: 120,
  conditions: "<p>No smoking</p>",
  cancellationPolicy: "Free until\n3 days before",
  cancellationDays: true,
  cancellationDaysValue: 3,
};

describe("terms page", () => {
  it("is its own sidebar entry", () => {
    expect(currentPage("/business/terms")?.key).toBe("terms");
  });

  it("shows both switches on with their values, SAR for the amount and days for the days", () => {
    const html = render(<TermsForm initial={terms} />);
    expect(html).toContain("هل يوجد تأمين مسترد؟");
    expect(html).toContain("هل تريد تقييد إلغاء الحجز بالأيام السابقة لبدء الحجز؟");
    expect(countOf(html, 'role="switch" aria-checked="true"')).toBe(2);
    expect(html).toContain('name="insurance" value="1"');
    expect(html).toContain('name="insuranceValue" value="120"');
    expect(html).toContain('name="cancellationDaysValue" value="3"');
    expect(html).toContain(">SAR<");
    expect(html).toContain(">يوم<");
    expect(html).toContain("يمكن للمستأجر إلغاء الحجز حتى 3 أيام قبل بدء الحجز.");
    expect(html).toContain(">حفظ");
    expect(html).not.toContain("style=");
  });

  it("disables the value of a switched-off question and still posts it", () => {
    const html = render(<TermsForm initial={emptyTerms} />);
    expect(countOf(html, 'aria-checked="false"')).toBe(2);
    expect(countOf(html, "disabled")).toBeGreaterThanOrEqual(2);
    expect(html).toContain('name="insuranceValue" value="0"');
  });

  it("posts both texts as HTML (plain text of an older client as paragraphs)", () => {
    const html = render(<TermsForm initial={terms} />);
    expect(html).toContain('name="conditions" value="&lt;p&gt;No smoking&lt;/p&gt;"');
    expect(html).toContain(
      'name="cancellationPolicy" value="&lt;p&gt;Free until&lt;/p&gt;&lt;p&gt;3 days before&lt;/p&gt;"',
    );
    expect(html).toContain("الشروط");
    expect(html).toContain("سياسة الإلغاء");
    expect(countOf(html, 'role="toolbar"')).toBe(2);
    expect(countOf(html, "/2500")).toBe(2);
  });

  it("speaks English with a plural for the days", () => {
    const html = render(<TermsForm initial={{ ...terms, cancellationDaysValue: 1 }} />, "en");
    expect(html).toContain("Is there a refundable deposit?");
    expect(html).toContain("The tenant can cancel up to 1 day before the booking starts.");
  });

  it("has a saved notice and an error state with a retry link", () => {
    expect(render(<TermsSaved />)).toContain("تم حفظ الشروط.");
    const error = render(<TermsError />);
    expect(error).toContain('role="alert"');
    expect(error).toContain('href="/business/terms"');
  });
});
