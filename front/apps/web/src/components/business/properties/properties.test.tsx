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
    expect(html).toContain(`href="/business/properties/${PROPERTY_ID}/units/new"`);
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
    expect(empty).toContain('href="/business/properties/new"');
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
      "200 ر.س",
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
