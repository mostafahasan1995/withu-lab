import { describe, expect, it, vi } from "vitest";
import { noPropertyFilters, type PropertiesList } from "@/lib/business/properties";
import { propertyFormValues, unitFormValues } from "@/lib/business/properties-form";
import {
  propertyRowsOf,
  toPropertyDetails,
  toUnitDetails,
  toUnitLookups,
} from "@/lib/business/properties-map";
import {
  backendLookups,
  backendProperty,
  backendPropertiesPage,
  backendUnit,
  backendUnitDetails,
  BEDROOMS_ID,
  CATEGORY_ID,
  PROPERTY_ID,
  SMOKE_ID,
  TYPE_ID,
  UNIT_2_ID,
  UNIT_ID,
  WIFI_ID,
} from "@/test/business-properties";
import { countOf, render } from "@/test/render";
import { DrawerFrame } from "../bookings/booking-drawer";
import { FormFailure, TextField } from "./form-parts";
import {
  PropertiesEmpty,
  PropertiesError,
  PropertiesFilters,
  PropertiesResults,
  SavedNotice,
} from "./properties-list";
import { PropertyForm } from "./property-form";
import { PropertyProblem, PropertyView } from "./property-view";
import { UnitDrawerBody } from "./unit-details";
import { UnitForm } from "./unit-form";
import { UnitPhotosSection } from "./unit-photos-field";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The forms post to server actions; markup tests only need a function.
vi.mock("@/lib/business/properties-actions", () => ({
  savePropertyAction: async () => ({}),
  saveUnitAction: async () => ({}),
}));
// next/form needs the App Router; a plain form is enough for markup tests.
vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form {...props} />,
}));

const list = (over: Partial<PropertiesList> = {}): PropertiesList => ({
  rows: propertyRowsOf(backendPropertiesPage, "ar"),
  total: 1,
  page: 1,
  lastPage: 1,
  perPage: 10,
  ...over,
});
const unitHref = `/business/properties/${PROPERTY_ID}?unit=${UNIT_ID}`;

describe("properties list", () => {
  it("shows each property with its units, prices and approval status", () => {
    const html = render(<PropertiesResults list={list()} filters={noPropertyFilters} />);
    for (const text of ["منتجع أريج", "الرياض · الملقا", "وحدتان", "شاليه أريج ١", "Chalet"]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("1–1 من 1");
    expect(countOf(html, 'data-unit="')).toBe(4); // phone list + table, two units
    expect(html).toContain("650 ر.س");
    expect(html).toContain("/ ليلة");
    expect(html).toContain("/ ساعة");
    expect(html).toContain("6 ضيوف");
    expect(html).toMatch(/data-unit-state="active"[^>]*>نشطة/);
    expect(html).toMatch(/data-unit-state="wait"[^>]*>بانتظار الموافقة/);
    expect(html).toContain(`href="${unitHref}"`);
    expect(html).toContain(`href="/business/properties/add?property=${PROPERTY_ID}"`);
    expect(html).toContain(`href="/business/properties/${PROPERTY_ID}/edit"`);
    expect(html).not.toContain("صفحات العقارات"); // one page: no page links
    expect(html).not.toContain("style=");
  });

  it("pages with the filters kept", () => {
    const filters = { ...noPropertyFilters, status: "wait" as const };
    const html = render(
      <PropertiesResults list={list({ lastPage: 3, total: 21 })} filters={filters} />,
    );
    expect(html).toContain('aria-label="صفحات العقارات"');
    expect(html).toContain('href="/business/properties?status=wait&amp;page=2"');
  });

  it("has unit status tabs and a GET search form", () => {
    const html = render(
      <PropertiesFilters filters={{ search: "أريج", status: "wait", page: 1 }} />,
    );
    expect(countOf(html, "data-status-tab=")).toBe(5);
    expect(html).toMatch(/aria-current="page"[^>]*data-status-tab="wait"/);
    expect(html).toContain('action="/ar/business/properties"');
    expect(html).toContain('<input type="hidden" name="status" value="wait"/>');
    expect(html).toContain('value="أريج"');
    expect(html).toContain("مسح البحث");
    expect(render(<PropertiesFilters filters={noPropertyFilters} />)).not.toContain("مسح البحث");
  });

  it("has empty, error and saved states", () => {
    const empty = render(<PropertiesEmpty filters={noPropertyFilters} />);
    expect(empty).toContain("لا توجد عقارات بعد.");
    expect(empty).toContain('href="/business/properties/add"');
    const filtered = render(<PropertiesEmpty filters={{ ...noPropertyFilters, search: "x" }} />);
    expect(filtered).toContain("لا توجد عقارات مطابقة.");
    expect(filtered).toContain('href="/business/properties"');
    const error = render(<PropertiesError filters={{ ...noPropertyFilters, page: 2 }} />);
    expect(error).toContain('role="alert"');
    expect(error).toContain('href="/business/properties?page=2"');
    expect(render(<SavedNotice kind="unit_created" />)).toContain("بانتظار موافقة الإدارة");
    expect(render(<SavedNotice kind="property_updated" />, "en")).toContain(
      "Property changes saved.",
    );
  });
});

describe("property page", () => {
  const draft = { ...backendUnit, id: "0b6c1c9e-0000-4000-8000-000000000099", is_complete: 0 };
  const details = toPropertyDetails(
    { ...backendProperty, units: [...backendProperty.units, draft] },
    "ar",
  )!;

  it("shows the property, its location and its units", () => {
    const html = render(<PropertyView property={details} />);
    for (const text of ["منتجع أريج", "معلومات العقار", "الوحدات (3)", "طريق الملك فهد", "13521"]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("24.8, 46.6");
    expect(html).toContain("مرفقان");
    expect(html).toContain("بدون مرافق");
    expect(html).toContain(`href="${unitHref}"`);
    expect(html).toContain(`href="/business/properties/${PROPERTY_ID}/units/${UNIT_2_ID}/edit"`);
    // An unfinished unit has no details or edit link.
    expect(html).toMatch(/data-unit-state="draft"[^>]*>غير مكتملة/);
    expect(html).not.toContain(`?unit=${draft.id}`);
    expect(html).not.toContain("style=");
  });

  it("says when the property is not found or cannot be read", () => {
    const missing = render(<PropertyProblem state="not_found" retryHref="/x" />);
    expect(missing).toContain("لم يتم العثور على هذا العقار.");
    expect(missing).not.toContain('role="alert"');
    const error = render(<PropertyProblem state="error" retryHref="/x" />, "en");
    expect(error).toContain('role="alert"');
    expect(error).toContain("Could not load the property.");
    expect(render(<PropertyProblem kind="unit" state="not_found" retryHref="/x" />)).toContain(
      "لم يتم العثور على هذه الوحدة.",
    );
  });
});

describe("unit drawer", () => {
  const unit = toUnitDetails(backendUnitDetails, "ar")!;

  it("shows the unit's data, capacity, price, times and amenities", () => {
    const html = render(
      <DrawerFrame
        closeHref={`/business/properties/${PROPERTY_ID}`}
        kind="unit"
        title="تفاصيل الوحدة"
      >
        <UnitDrawerBody
          result={{ state: "ok", unit }}
          propertyId={PROPERTY_ID}
          entryMethod="Reception"
          retryHref="/x"
        />
      </DrawerFrame>,
    );
    expect(html).toContain('data-drawer="unit"');
    expect(html).toContain('role="dialog"');
    for (const text of [
      "تفاصيل الوحدة",
      "البيانات الأساسية",
      "السعة والغرف",
      "Reception",
      "Whole unit",
      "6 ضيوف",
      "Bedrooms",
      "650 ر.س",
      "20%",
      "حجز فوري",
      "يومي (لليلة)",
      "16:00",
      "Wi-Fi",
      "عناصر الأمان",
      "ممنوع التدخين.",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain(`href="/business/properties/${PROPERTY_ID}/units/${UNIT_ID}/edit"`);
    expect(html).not.toContain("بانتظار موافقة الإدارة");
    expect(html).not.toContain("style=");
  });

  it("says when a unit waits for approval or was refused with a note", () => {
    const pending = render(
      <UnitDrawerBody
        result={{ state: "ok", unit: { ...unit, state: "wait" } }}
        propertyId={PROPERTY_ID}
        entryMethod={null}
        retryHref="/x"
      />,
    );
    expect(pending).toContain("هذه الوحدة بانتظار موافقة الإدارة ولا تظهر للضيوف بعد.");
    const refused = render(
      <UnitDrawerBody
        result={{ state: "ok", unit: { ...unit, state: "refuse", adminMessage: "Add photos." } }}
        propertyId={PROPERTY_ID}
        entryMethod={null}
        retryHref="/x"
      />,
      "en",
    );
    expect(refused).toContain("An admin refused this unit.");
    expect(refused).toContain("Add photos.");
    expect(refused).toContain("Instant booking");
  });

  it("has not found and error states", () => {
    const props = { propertyId: PROPERTY_ID, entryMethod: null, retryHref: "/retry" };
    expect(render(<UnitDrawerBody result={{ state: "not_found" }} {...props} />)).toContain(
      "لم يتم العثور على هذه الوحدة.",
    );
    const error = render(<UnitDrawerBody result={{ state: "error" }} {...props} />);
    expect(error).toContain('role="alert"');
    expect(error).toContain('href="/retry"');
  });
});

describe("property and unit forms", () => {
  it("renders the property form with the saved values, without JavaScript", () => {
    const details = toPropertyDetails(backendProperty, "ar")!;
    const html = render(
      <PropertyForm
        propertyId={PROPERTY_ID}
        initial={propertyFormValues(details)}
        cities={["الرياض", "جدة"]}
        cancelHref={`/business/properties/${PROPERTY_ID}`}
      />,
    );
    expect(html).toContain("<form");
    expect(html).toContain('noValidate=""');
    expect(html).toContain('name="locale" value="ar"');
    expect(html).toContain(`name="propertyId" value="${PROPERTY_ID}"`);
    expect(html).toMatch(/name="name"[^>]*value="منتجع أريج"/);
    expect(html).toMatch(/list="property-cities"[^>]*name="city" value="الرياض"/);
    expect(html).toContain('<option value="جدة">');
    expect(html).toContain("منتجع عائلي بثلاث وحدات.</textarea>");
    expect(html).toContain("حفظ التعديلات");
    expect(html).toContain(`href="/business/properties/${PROPERTY_ID}"`);
    expect(html).not.toContain("style=");
    const fresh = render(
      <PropertyForm initial={propertyFormValues(null)} cities={[]} cancelHref="/x" />,
      "en",
    );
    expect(fresh).not.toContain('name="propertyId"');
    expect(fresh).not.toContain("<datalist");
    expect(fresh).toContain("Add property");
  });

  it("renders the unit form with lookups, checked amenities and room counts", () => {
    const html = render(
      <UnitForm
        propertyId={PROPERTY_ID}
        unitId={UNIT_ID}
        initial={unitFormValues(toUnitDetails(backendUnitDetails, "ar"))}
        lookups={toUnitLookups(backendLookups)}
        cancelHref="/x"
      />,
    );
    expect(html).toContain(`name="unitId" value="${UNIT_ID}"`);
    expect(html).toMatch(new RegExp(`<option value="${CATEGORY_ID}" selected="">Chalet</option>`));
    expect(countOf(html, 'type="checkbox"')).toBe(3);
    // React writes `checked` before `value`.
    expect(html).toContain(`checked="" value="${WIFI_ID}"`);
    expect(html).toContain(`checked="" value="${SMOKE_ID}"`);
    expect(html).toMatch(new RegExp(`name="room\\.${BEDROOMS_ID}"[^>]*value="2"`));
    expect(html).toContain('name="rent" checked="" value="day"');
    expect(html).toContain('name="reservationType" checked="" value="auto"');
    expect(html).toMatch(/name="price"[^>]*value="650"/);
    expect(html).toMatch(/name="checkIn"[^>]*value="16:00"/);
    for (const text of [
      "بيانات الوحدة",
      "السعة والغرف",
      "السعر والحجز",
      "المرافق",
      "عناصر الأمان",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain("style=");
  });

  it("asks the unit number, names the stay type like the wizard and hides the unit type (QA B9)", () => {
    const html = render(
      <UnitForm
        propertyId={PROPERTY_ID}
        unitId={UNIT_ID}
        initial={unitFormValues(toUnitDetails(backendUnitDetails, "ar"))}
        lookups={toUnitLookups(backendLookups)}
        cancelHref="/x"
      />,
    );
    expect(html).toMatch(/name="unitNumber"[^>]*value="101"/);
    expect(html).toContain(">نوع المسكن");
    expect(html).not.toContain("التصنيف");
    // The unit type is not asked (the wizard never sets it): it is kept as saved.
    expect(html).not.toContain("نوع الوحدة<");
    expect(html).toContain(`type="hidden" name="unitTypeId" value="${TYPE_ID}"`);
    expect(html).toContain(`type="hidden" name="roomsTypeId" value="${TYPE_ID}"`);
    // Check-in and check-out are required; numbers keep LTR digits at the start of the form.
    const tag = (name: string) => new RegExp(`<input[^>]*name="${name}"[^>]*>`).exec(html)?.[0];
    expect(tag("checkIn")).toContain('required=""');
    expect(tag("checkOut")).toContain('required=""');
    expect(tag("guests")).toContain("rtl:text-end");
    expect(tag("price")).toContain('dir="ltr"');
  });

  it("shows the unit number next to the system code in the lists (QA B8)", () => {
    const html = render(<PropertiesResults list={list()} filters={noPropertyFilters} />);
    expect(html).toContain("وحدة رقم 101");
    expect(html).toContain("وحدة رقم B-2");
    expect(html).toContain("#1");
    const view = render(<PropertyView property={toPropertyDetails(backendProperty, "ar")!} />);
    expect(view).toContain("وحدة رقم 101");
  });

  it("gives the coordinates example placeholders (QA B6)", () => {
    const html = render(
      <PropertyForm initial={propertyFormValues(null)} cities={[]} cancelHref="/x" />,
    );
    expect(html).toContain('placeholder="مثال: 24.7136"');
    expect(html).toContain('placeholder="مثال: 46.6753"');
    expect(html).not.toContain('placeholder="24.7136"');
  });

  it("shows field errors next to the field and the form error on top", () => {
    const field = render(
      <TextField
        name="price"
        label="السعر"
        values={{ price: "9.5" }}
        errors={{ price: { code: "integer" } }}
        required
      />,
    );
    expect(field).toContain('aria-invalid="true"');
    expect(field).toContain('aria-describedby="field-price-error"');
    expect(field).toContain('id="field-price-error"');
    expect(field).toContain("أدخل رقماً صحيحاً بدون كسور.");
    expect(field).toContain('value="9.5"');
    const backend = render(
      <TextField
        name="title"
        label="Unit name"
        values={{}}
        errors={{ title: { text: "The title is taken." } }}
      />,
      "en",
    );
    expect(backend).toContain("The title is taken.");
    expect(backend).toContain("(Optional)");
    const failure = render(
      <FormFailure state={{ error: "backend", message: "The price must be an integer." }} />,
    );
    expect(failure).toContain('role="alert"');
    expect(failure).toContain("لم يقبل الخادم البيانات.");
    expect(failure).toContain("The price must be an integer.");
    expect(render(<FormFailure state={{}} />)).toBe("");
  });
});

describe("unit photos", () => {
  const COVER = "images/PropertySection/Unit/cover_20261128120000_a1b2c3.jpg";
  const POOL = "images/PropertySection/Unit/pool_20261128120001_d4e5f6.webp";
  const IMAGE_ID = "7d2b5c1e-0000-4000-8000-000000000031";
  /** `src` of the Next.js image route for a stored path. */
  const optimized = (path: string) => `/_next/image?url=${encodeURIComponent(`/media/${path}`)}`;

  it("shows unit and property photos in the list, a placeholder without one", () => {
    const [first, second] = backendProperty.units;
    const page = {
      ...backendPropertiesPage,
      data: [{ ...backendProperty, units: [{ ...first, "main-image": COVER }, second] }],
    };
    const html = render(
      <PropertiesResults
        list={list({ rows: propertyRowsOf(page, "ar") })}
        filters={noPropertyFilters}
      />,
    );
    // Property cover + the unit in the phone list and the table.
    expect(countOf(html, `src="${optimized(COVER)}`)).toBe(3);
    expect(countOf(html, 'data-photo="unit"')).toBe(3);
    expect(countOf(html, 'data-photo="none"')).toBe(2); // the second unit, twice
    expect(html).not.toContain("style=");
    expect(html).not.toContain("/mock/");
  });

  it("shows the photos in the unit drawer, or says there are none", () => {
    const unit = toUnitDetails(
      { ...backendUnitDetails, "main-image": COVER, images: [{ id: IMAGE_ID, url: POOL }] },
      "ar",
    )!;
    const props = { propertyId: PROPERTY_ID, entryMethod: null, retryHref: "/x" };
    const html = render(<UnitDrawerBody result={{ state: "ok", unit }} {...props} />);
    expect(html).toContain('data-photos="2"');
    expect(html).toContain(`src="${optimized(COVER)}`);
    expect(html).toContain(`src="${optimized(POOL)}`);
    expect(html).toContain('alt="شاليه أريج ١"');
    expect(html).not.toContain("style=");
    const none = render(
      <UnitDrawerBody
        result={{ state: "ok", unit: { ...unit, cover: null, photos: [] } }}
        {...props}
      />,
    );
    expect(none).toContain("لا توجد صور لهذه الوحدة بعد.");
  });

  it("has cover and gallery inputs, the saved photos to remove and their errors", () => {
    const html = render(
      <UnitForm
        propertyId={PROPERTY_ID}
        unitId={UNIT_ID}
        initial={{ ...unitFormValues(null), removeImages: [IMAGE_ID] }}
        lookups={toUnitLookups(backendLookups)}
        cancelHref="/x"
        cover={`/media/${COVER}`}
        photos={[
          { id: IMAGE_ID, src: `/media/${POOL}` },
          { id: null, src: `/media/${COVER}` },
        ]}
      />,
    );
    expect(html).toContain("الصور");
    expect(html).toMatch(
      // React writes `name` last.
      /type="file" accept="image\/jpeg,image\/png,image\/webp" [^>]*name="coverImage"/,
    );
    expect(html).toMatch(
      /type="file" accept="image\/jpeg,image\/png,image\/webp" multiple="" [^>]*name="images"/,
    );
    expect(html).toContain('name="hasCover" value="1"');
    expect(html).toContain('data-saved-photos="2"');
    // Only photos with an id can be removed; a ticked one stays ticked after an error.
    expect(countOf(html, 'name="removeImages"')).toBe(1);
    expect(html).toContain(`checked="" value="${IMAGE_ID}"`);
    expect(html).toContain("اختر صورة لتحل محل الغلاف الحالي.");
    expect(html).not.toContain("style=");

    const fresh = render(
      <UnitForm
        propertyId={PROPERTY_ID}
        initial={unitFormValues(null)}
        lookups={toUnitLookups(backendLookups)}
        cancelHref="/x"
        photosFailed
      />,
      "en",
    );
    expect(fresh).toContain('name="hasCover" value="0"');
    expect(fresh).not.toContain("data-saved-photos");
    expect(fresh).toContain("Without a cover, the first of the other photos becomes the cover.");
    expect(fresh).toContain('data-photos-failed="true"');
  });

  it("shows photo errors next to the photo inputs", () => {
    const html = render(
      <UnitPhotosSection
        cover={null}
        photos={[]}
        values={{}}
        errors={{
          coverImage: { code: "photo_type" },
          images: { text: "The new images.0 may not be greater than 5120 kilobytes." },
        }}
      />,
    );
    expect(html).toContain('id="field-coverImage-error"');
    expect(html).toContain("اختر صوراً بصيغة JPG أو PNG أو WebP.");
    expect(html).toContain("The new images.0 may not be greater than 5120 kilobytes.");
    expect(countOf(html, 'aria-invalid="true"')).toBe(2);
  });
});
