import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import type { StayFilterOptions } from "@/lib/catalog/types";
import { defaultFilters } from "@/lib/stays/filters";
import { CategoriesRow } from "./categories-row";

const nav = vi.hoisted(() => ({ query: "" }));
vi.mock("@/i18n/navigation", async () => {
  const mock = await import("@/test/navigation-mock");
  return { ...mock, usePathname: () => "/stays" };
});
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(nav.query) }));

const categories = [
  { id: "t1", label: "شاليه", icon: "/media/images/PropertySection/UnitCategory/a.png" },
  { id: "t2", label: "شقة", icon: null },
];
const options: StayFilterOptions = {
  types: categories,
  amenities: [],
  features: [],
  safety: [],
  mainInfo: {},
};
/** href of the chip of `type`. */
const hrefOf = (html: string, type: string) =>
  new RegExp(`href="([^"]*)"[^>]*data-category="${type}"`).exec(html)?.[1]?.replace(/&amp;/g, "&");

describe("categories row (B01)", () => {
  it("home: «الكل» (selected) and every type; a chip opens the stays list of that type", () => {
    nav.query = "";
    const html = render(<CategoriesRow categories={categories} options={options} />);
    expect(html).toContain("الكل");
    expect(html).toContain("شاليه");
    expect(html).toContain("شقة");
    expect(hrefOf(html, "all")).toBe("/stays");
    expect(hrefOf(html, "t1")).toBe("/stays?type=t1");
    expect(html).toMatch(/aria-current="true"[^>]*data-category="all"/);
    // The type's own icon, else the neutral one.
    expect(html).toContain("UnitCategory%2Fa.png");
    expect(html).toContain("عوامل التصفية");
    expect(html).toContain('data-categories-scroll="next"');
  });

  it("stays list: a chip changes only the type (page back to 1); «الكل» clears it", () => {
    nav.query = "type=t1&page=3&city=Riyadh&minPrice=100";
    const filters = { ...defaultFilters, type: "t1", page: 3, minPrice: 100 };
    const html = render(
      <CategoriesRow categories={categories} options={options} filters={filters} />,
    );
    expect(hrefOf(html, "t2")).toBe("/stays?city=Riyadh&type=t2&minPrice=100");
    expect(hrefOf(html, "all")).toBe("/stays?city=Riyadh&minPrice=100");
    expect(html).toMatch(/aria-current="true"[^>]*data-category="t1"/);
    expect(html).not.toMatch(/aria-current="true"[^>]*data-category="all"/);
  });

  it("English", () => {
    nav.query = "";
    const html = render(<CategoriesRow categories={categories} options={options} />, "en");
    expect(html).toContain("All");
    expect(html).toContain("Filters");
  });
});
