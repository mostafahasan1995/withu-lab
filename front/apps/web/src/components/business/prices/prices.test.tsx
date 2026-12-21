import { describe, expect, it, vi } from "vitest";
import { noPriceFilters, toUnitPrices, type PriceProperty } from "@/lib/business/prices";
import { countOf, linkTag, render } from "@/test/render";
import { PriceEditForm } from "./price-edit-form";
import { PricesEmpty, PricesError, PricesResults, PricesToolbar } from "./prices-list";
import { DisplayBadge, PropertyPriceCard } from "./property-price-card";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
// The form calls a server action; markup tests only need a function.
vi.mock("@/lib/business/prices-actions", () => ({ savePricesAction: async () => ({ ok: true }) }));

const UNIT = "1b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a01";
const PROPERTY = "2b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a02";
const WEEK = "3b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a03";
const NEW_HOME = "4b4f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a04";

const property: PriceProperty = {
  id: PROPERTY,
  name: "شقق مميزة",
  displayed: false,
  units: [
    {
      id: UNIT,
      title: "شقة سكنية كسوة ديلوكس",
      displayed: false,
      dayPrice: 300,
      hourPrice: null,
      weekPercent: null,
      deposit: 10,
    },
  ],
};

describe("price list", () => {
  it("searches by property name and orders newest or oldest first", () => {
    const html = render(<PricesToolbar filters={{ ...noPriceFilters, search: "شقق" }} />);
    expect(html).toContain('action="/ar/business/pricing/prices"');
    expect(html).toContain('placeholder="البحث باسم العقار"');
    expect(html).toContain('value="شقق"');
    expect(html).toContain("الأحدث أولاً");
    expect(html).toContain("الأقدم أولاً");
  });

  it("names the 7-day line a stay discount, with its percent, when the unit has one", () => {
    const withWeek = {
      ...property,
      units: property.units.map((unit) => ({ ...unit, weekPercent: 15 })),
    };
    const html = render(<PropertyPriceCard property={withWeek} />);
    expect(html).toContain("خصم الإقامة 7 أيام :");
    expect(html).toContain("15%");
    expect(render(<PropertyPriceCard property={withWeek} />, "en")).toContain(
      "7-day stay discount:",
    );
  });

  it("shows a property card closed: name, units count, not displayed, menu, expand", () => {
    const html = render(<PropertyPriceCard property={property} />);
    expect(html).toContain("شقق مميزة");
    expect(html).toContain("عدد الوحدات: 1");
    expect(html).toContain("غير معروض");
    expect(html).toContain('aria-label="خيارات شقق مميزة"');
    expect(html).toContain('aria-expanded="false"');
    // The units are in the page but hidden until the card expands.
    expect(html).toMatch(/<div id="[^"]+" hidden=""/);
    expect(html).toContain("باليوم :");
    expect(html).toContain("300 SAR");
    // No 7-day promotion: no 7-day line (QA B10).
    expect(html).not.toContain("7 أيام");
    expect(html).not.toContain('data-price-line="week"');
    expect(html).toContain("نسبة العربون :");
    expect(html).toContain("10%");
    expect(linkTag(html, `/business/pricing/prices/${UNIT}/edit`)).toContain(
      'aria-label="تعديل أسعار شقة سكنية كسوة ديلوكس"',
    );
  });

  it("says displayed when a unit is shown to guests", () => {
    expect(render(<DisplayBadge displayed />)).toContain(">معروض<");
  });

  it("lists the cards and pages", () => {
    const html = render(
      <PricesResults
        list={{
          state: "ok",
          rows: [property, { ...property, id: "p2" }],
          total: 12,
          page: 1,
          lastPage: 2,
          perPage: 10,
        }}
        filters={noPriceFilters}
      />,
    );
    expect(countOf(html, "data-price-property=")).toBe(2);
    expect(html).toContain('href="/business/pricing/prices?page=2"');
  });

  it("has empty, no-results and error states", () => {
    expect(render(<PricesEmpty filters={noPriceFilters} />)).toContain("لا توجد عقارات مكتملة بعد");
    const searched = render(<PricesEmpty filters={{ ...noPriceFilters, search: "x" }} />);
    expect(searched).toContain("لا توجد نتائج");
    expect(searched).toContain('href="/business/pricing/prices"');
    expect(render(<PricesError filters={noPriceFilters} />)).toContain("تعذر تحميل الأسعار");
  });
});

describe("edit prices", () => {
  const prices = toUnitPrices(
    UNIT,
    {
      title: "شقة سكنية",
      type: "day",
      unit_price: "120",
      hour_price: null,
      deposit: "0",
      long_time_prices: [{ id: WEEK, name: "Weekly", num_day: 7, price: 15 }],
      last_week_price: [
        { day: "thursday", price: "10" },
        { day: "friday", price: "10" },
      ],
      less_time_reservation: 0,
      more_time_reservation: 0,
    },
    [
      { id: NEW_HOME, name: "العرض الترويجي للمسكن الجديد" },
      { id: WEEK, name: "سعر لكل 7أيام" },
    ],
  );
  if (!prices) throw new Error("no prices");

  it("draws the three sections with the saved values", () => {
    const html = render(<PriceEditForm prices={prices} saved={false} />);
    expect(html).toContain("الأسعار الرئيسية");
    expect(html).toContain("السعر باليوم");
    expect(html).toContain('value="120"');
    // The hour price is off.
    expect(html).toContain("السعر بالساعة");
    expect(html).toContain("غير مفعل");
    expect(html).toContain("العرض الترويجي");
    expect(html).toContain("العرض الترويجي للمسكن الجديد");
    expect(html).toContain('value="15"');
    expect(html).toContain("إعدادات التسعير والحجز");
    expect(html).toContain("سعر عطلة نهاية الأسبوع");
    // Thursday and Friday have their own price; Saturday uses the base price.
    expect(html).toContain('data-weekend="perDay"');
    expect(countOf(html, "سعر مخصص<")).toBe(2);
    expect(html).toContain("يُستخدم السعر الأساسي");
    expect(html).toContain("العربون");
    expect(html).toContain("هل تريد تقييد الحجز؟");
    expect(html).toContain("حفظ");
    expect(html).toContain("الغاء التعديلات");
    expect(html).not.toContain('data-saved="prices"');
  });

  it("says the prices were saved after a save", () => {
    expect(render(<PriceEditForm prices={prices} saved />)).toContain("تم حفظ الأسعار.");
  });

  it("is in English too", () => {
    const html = render(<PriceEditForm prices={prices} saved={false} />, "en");
    expect(html).toContain("Main prices");
    expect(html).toContain("Undo changes");
  });
});
