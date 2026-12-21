import { describe, expect, it } from "vitest";
import {
  checkItem,
  checkPage,
  isDirty,
  itemNumber,
  matchesItem,
  moveBy,
  moveTo,
  normalizeSearch,
  pageFromApi,
  pageFields,
  sameOrder,
  valuesOf,
} from "./form";
import { isSitePageKey, SITE_PAGE_PATHS, type PageValues, type SiteItem } from "./types";

const FROM = "#281D3C"; // style-lint-ignore (data: the design's gradient)
const TO = "#644896"; // style-lint-ignore

const apiPage = {
  id: "8c1f2c4e-6a1b-4f43-9a1e-1d2c3b4a5f60",
  key: "terms",
  hero_title: "تجربة واضحة.. وشروط شفافة",
  hero_description: null,
  hero_badge: "معك في كل خطوة · WithU",
  hero_color_from: FROM,
  hero_color_to: TO,
  email: null,
  phone: null,
  working_hours: null,
  items: [
    { id: "b", title: "ثانيًا", description: null, position: 2 },
    { id: "a", title: "استخدام المعلومات", description: "نص", position: 1 },
    { title: "no id" },
  ],
};

const values = (over: Partial<PageValues> = {}): PageValues => ({
  heroTitle: "",
  heroDescription: "",
  heroBadge: "",
  colorFrom: FROM,
  colorTo: TO,
  email: "",
  phone: "",
  workingHours: "",
  ...over,
});

const item = (id: string, title = id): SiteItem => ({ id, title, description: "", position: 0 });

describe("site page keys and routes", () => {
  it("knows the three pages and their admin routes", () => {
    expect(["terms", "privacy", "contact"].every(isSitePageKey)).toBe(true);
    expect(isSitePageKey("about")).toBe(false);
    expect(SITE_PAGE_PATHS).toEqual({
      terms: "/settings/terms",
      privacy: "/settings/privacy",
      contact: "/settings/contact-us",
    });
  });
});

describe("pageFromApi", () => {
  it("maps the backend row, nulls to empty text, items by position", () => {
    const page = pageFromApi(apiPage, "terms");
    expect(page).toMatchObject({
      key: "terms",
      heroTitle: "تجربة واضحة.. وشروط شفافة",
      heroDescription: "",
      colorFrom: FROM,
      email: "",
    });
    expect(page?.items.map((i) => [i.id, i.position, i.description])).toEqual([
      ["a", 1, "نص"],
      ["b", 2, ""],
    ]);
  });

  it("refuses another page's row or a non-row", () => {
    expect(pageFromApi(apiPage, "privacy")).toBeNull();
    expect(pageFromApi(null, "terms")).toBeNull();
    expect(pageFromApi([], "terms")).toBeNull();
  });
});

describe("the hero form", () => {
  it("shows the contact details on the contact page only", () => {
    expect(pageFields("terms")).not.toContain("email");
    expect(pageFields("contact")).toEqual(
      expect.arrayContaining(["email", "phone", "workingHours"]),
    );
  });

  it("is dirty when a shown field changes (end spaces do not count)", () => {
    const saved = valuesOf({ ...values({ heroTitle: "A" }), key: "terms", items: [] });
    expect(isDirty(saved, values({ heroTitle: "A " }), "terms")).toBe(false);
    expect(isDirty(saved, values({ heroTitle: "B" }), "terms")).toBe(true);
    expect(isDirty(saved, values({ heroTitle: "A", colorTo: "#000000" }), "terms")).toBe(true); // style-lint-ignore
    // The contact fields do not count on the terms page.
    expect(isDirty(saved, values({ heroTitle: "A", email: "x@y.z" }), "terms")).toBe(false);
    expect(isDirty(saved, values({ heroTitle: "A", email: "x@y.z" }), "contact")).toBe(true);
  });

  it("builds the backend body: trimmed, empty -> null, colours upper case", () => {
    const checked = checkPage(
      values({ heroTitle: "  عنوان ", colorFrom: "#aabbcc", email: "ignored@x.sa" }), // style-lint-ignore
      "terms",
    );
    expect(checked).toEqual({
      ok: true,
      body: {
        hero_title: "عنوان",
        hero_description: null,
        hero_badge: null,
        hero_color_from: "#AABBCC", // style-lint-ignore
        hero_color_to: TO,
      },
    });
    const contact = checkPage(
      values({ email: "Withu@info.sa", phone: "+966 5523598444", workingHours: "10 - 6" }),
      "contact",
    );
    expect(contact.ok && contact.body).toMatchObject({
      email: "Withu@info.sa",
      phone: "+966 5523598444",
      working_hours: "10 - 6",
    });
  });

  it("reports the backend's rules next to the fields", () => {
    const checked = checkPage(
      values({
        heroTitle: "x".repeat(256),
        colorFrom: "purple",
        email: "nope",
        phone: "call me",
        workingHours: "y".repeat(256),
      }),
      "contact",
    );
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.fieldErrors).toEqual({
      heroTitle: { key: "tooLong", max: 255 },
      colorFrom: { key: "color" },
      email: { key: "email" },
      phone: { key: "phone" },
      workingHours: { key: "tooLong", max: 255 },
    });
  });
});

describe("the item form", () => {
  it("needs a title; an empty description is null", () => {
    expect(checkItem({ title: "  ", description: "x" })).toEqual({
      ok: false,
      fieldErrors: { title: { key: "required" } },
    });
    expect(checkItem({ title: " عنوان ", description: " " })).toEqual({
      ok: true,
      body: { title: "عنوان", description: null },
    });
    const long = checkItem({ title: "t", description: "d".repeat(5001) });
    expect(long.ok ? null : long.fieldErrors.description).toEqual({ key: "tooLong", max: 5000 });
  });
});

describe("search by clause title", () => {
  it("ignores case, diacritics and alef / yeh / teh marbuta forms", () => {
    expect(normalizeSearch("  إستخدامُ  المعلومات ")).toBe("استخدام المعلومات");
    expect(matchesItem(item("1", "استخدام المعلومات"), "المعلومات")).toBe(true);
    expect(matchesItem(item("1", "استخدام المعلومات"), "أستخدام")).toBe(true);
    expect(matchesItem(item("1", "Cookies"), "cook")).toBe(true);
    expect(matchesItem(item("1", "استخدام المعلومات"), "الدفع")).toBe(false);
    expect(matchesItem(item("1", "x"), "   ")).toBe(true);
  });
});

describe("numbers and moves", () => {
  it("numbers clauses with two digits", () => {
    expect([0, 8, 9, 99].map(itemNumber)).toEqual(["01", "09", "10", "100"]);
  });

  it("drops a dragged clause at the target's place", () => {
    const list = ["a", "b", "c", "d"].map((id) => item(id));
    expect(moveTo(list, "a", "c").map((i) => i.id)).toEqual(["b", "c", "a", "d"]);
    expect(moveTo(list, "d", "a").map((i) => i.id)).toEqual(["d", "a", "b", "c"]);
    expect(moveTo(list, "a", "x").map((i) => i.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("moves with the arrow keys inside the list", () => {
    const list = ["a", "b", "c"].map((id) => item(id));
    expect(moveBy(list, "b", -1).map((i) => i.id)).toEqual(["b", "a", "c"]);
    expect(moveBy(list, "c", 1).map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(sameOrder(moveBy(list, "a", -1), list)).toBe(true);
    expect(sameOrder(moveBy(list, "a", 1), list)).toBe(false);
  });
});
