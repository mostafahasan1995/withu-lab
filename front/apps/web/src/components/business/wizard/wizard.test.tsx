import { describe, expect, it, vi } from "vitest";
import { BusinessShell } from "@/components/business/shell/business-shell";
import { emptyDraft, type WizardDraft, type WizardLookups } from "@/lib/business/wizard";
import { toWizardLookups } from "@/lib/business/wizard-lookups";
import { CATEGORY_ID, PROPERTY_ID, WIFI_ID } from "@/test/business-properties";
import { navigationState } from "@/test/navigation-mock";
import { countOf, render } from "@/test/render";
import { PropertyWizard } from "./property-wizard";
import { ClassificationStep, PhotosStep, StartStep, StayTypeStep } from "./steps-basics";
import { HostStep, PreviewStep, PricesStep } from "./steps-details";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The server actions need a Next.js request; the components only pass them on.
vi.mock("@/lib/business/wizard-actions", () => ({
  submitWizardAction: vi.fn(),
  uploadWizardVideoAction: vi.fn(),
}));

const lookups: WizardLookups = toWizardLookups({
  property: [{ id: PROPERTY_ID, name: "منتجع أريج" }],
  category: [
    { id: CATEGORY_ID, name: "شقة", description: "وحدة سكنية مستقلة داخل مبنى سكني." },
    { id: "9a1041e4-ffef-42a8-8abf-a400e486d4ae", name: "فيلا" },
  ],
  features: [{ id: WIFI_ID, name: "واي فاي" }],
});

const props = (patch: Partial<WizardDraft> = {}) => ({
  draft: { ...emptyDraft(), ...patch },
  set: () => {},
  errors: {},
  lookups,
});

describe("add wizard", () => {
  it("opens on the intro with its own top bar", () => {
    const html = render(
      <PropertyWizard lookups={lookups} cities={[]} accountId="1" propertyId={null} />,
    );
    expect(html).toContain("حفظ وخروج");
    expect(html).toContain("استضف مع WithU");
    expect(html).toContain("ابدأ الآن");
    expect(html).not.toContain("التالي"); // no bottom bar on the intro
  });

  it("step 1 offers a new property or a unit of an owner's property", () => {
    const html = render(<StartStep {...props({ mode: "unit", propertyId: PROPERTY_ID })} />);
    expect(html).toContain("إضافة عقار جديد");
    expect(html).toContain("إضافة وحدة تابعة لعقار");
    expect(html).toContain(`<option value="${PROPERTY_ID}" selected="">منتجع أريج</option>`);
    const none = render(
      <StartStep {...props({ mode: "unit" })} lookups={{ ...lookups, properties: [] }} />,
    );
    expect(none).toContain("لا توجد لديك عقارات مكتملة بعد");
  });

  it("lists the stay types of the backend", () => {
    const html = render(<StayTypeStep {...props({ categoryId: CATEGORY_ID })} />);
    expect(countOf(html, 'name="category"')).toBe(2);
    expect(html).toContain("وحدة سكنية مستقلة داخل مبنى سكني.");
    const empty = render(<StayTypeStep {...props()} lookups={{ ...lookups, categories: [] }} />);
    expect(empty).toContain("لا توجد أنواع مساكن معرّفة بعد.");
  });

  it("asks a main photo, at least five photos and an optional video", () => {
    const html = render(
      <PhotosStep
        files={{ cover: null, gallery: [], video: null }}
        onCover={() => {}}
        onGallery={() => {}}
        onRemoveGallery={() => {}}
        onVideo={() => {}}
        problem="photo_size"
        errors={{ cover: "required", gallery: "photos_min" }}
      />,
    );
    expect(html).toContain("أضف صورة رئيسية");
    expect(html).toContain("أضف صور مسكنك");
    expect(html).toContain("أضف فيديو لمسكنك");
    expect(html).toContain("0 / 5 صور");
    expect(html).toContain("حجم إحدى الصور أكبر من 5 ميجابايت.");
    expect(html).toContain('accept="image/jpeg,image/png,image/webp"');
  });

  it("shows the price cards with the commission and the booking limits", () => {
    const html = render(
      <PricesStep {...props({ dailyPrice: "150", limitBooking: true, minBooking: "1" })} />,
    );
    expect(html).toContain("السعر اليومي");
    expect(html).toContain("السعر الساعي");
    expect(html).toContain("عمولة WithU: 1%");
    expect(html).toContain("أقل مدة للحجز");
    expect(html).toContain('role="switch"');
    expect(html).toContain('value="150"');
    expect(html).not.toContain("style="); // the CSP blocks inline styles
  });

  it("shows the commission under each price that is on: daily, hourly or both (QA B3)", () => {
    const both = render(<PricesStep {...props({ dailyOn: true, hourlyOn: true })} />);
    expect(countOf(both, "عمولة WithU: 1%")).toBe(2);
    const hourly = render(<PricesStep {...props({ dailyOn: false, hourlyOn: true })} />);
    expect(countOf(hourly, "عمولة WithU: 1%")).toBe(1);
    // Inside the hourly card, after its price input.
    expect(hourly).toMatch(/id="wizard-hourly"[\s\S]*عمولة WithU: 1%/);
  });

  it("marks the unit number and check-in/out as required (QA B1, B4)", () => {
    const step2 = render(<ClassificationStep {...props()} />);
    expect(step2).toMatch(/رقم الوحدة<span[^>]*><span aria-hidden="true">\*<\/span>/);
    expect(step2).toContain('id="wizard-unit-number"');
    const step17 = render(<HostStep {...props()} />);
    expect(countOf(step17, '<span aria-hidden="true">*</span>')).toBe(2);
    expect(step17).toContain('id="wizard-checkIn"');
    // "required" itself is not printed: "Next" stays off until they are filled.
    const errors = render(
      <HostStep {...props()} errors={{ checkIn: "required", checkOut: "required" }} />,
    );
    expect(errors).not.toContain("هذا الحقل مطلوب");
  });

  it("names a taken unit number on step 2", () => {
    const html = render(
      <ClassificationStep {...props({ unitNumber: "101" })} errors={{ unitNumber: "taken" }} />,
    );
    expect(html).toContain("رقم الوحدة مستخدم لوحدة أخرى في نفس العقار. اختر رقمًا آخر.");
    expect(html).toContain('aria-invalid="true"');
  });

  it("previews the stay card as guests will see it", () => {
    const html = render(
      <PreviewStep
        draft={{
          ...emptyDraft(),
          title: "شقة سكنية مفروشة",
          city: "الرياض",
          neighborhood: "العليا",
          dailyPrice: "150",
        }}
        cover={null}
        categoryName={null}
      />,
    );
    expect(html).toContain("شقة سكنية مفروشة");
    expect(html).toContain("الرياض، العليا");
    expect(html).toContain("150");
    expect(html).toContain("ما هي الخطوة التالية؟");
    expect(html).toContain("inert");
  });

  it("is shown without the business sidebar", () => {
    navigationState.pathname = "/business/properties/add";
    const html = render(
      <BusinessShell
        workspace={{ title: "مساحة المالك", subtitle: "", initial: "م" }}
        signedInAs="x"
      >
        <p>wizard</p>
      </BusinessShell>,
    );
    expect(html).toBe("<p>wizard</p>");
    navigationState.pathname = "/business";
  });
});
