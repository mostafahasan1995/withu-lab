import { describe, expect, it } from "vitest";
import { footerColumns, routes } from "@/components/site/nav";
import ar from "../../../messages/ar.json";
import en from "../../../messages/en.json";
import {
  apiErrorsOf,
  checkContact,
  contactBody,
  contactValuesOf,
  EMPTY_CONTACT,
  type ContactValues,
} from "./contact";
import {
  clauseAnchor,
  formatDay,
  generalPageFromApi,
  heroTitleParts,
  isSitePageKey,
  sitePageFromApi,
  telHref,
  textBlocks,
} from "./site-content";

const ID = "9d2e313c-0000-4000-8000-000000000001";
const FROM = "#281D3C"; // style-lint-ignore (data: the design's gradient)

describe("sitePageFromApi", () => {
  const data = {
    id: "p",
    key: "terms",
    hero_title: " تجربة واضحة.. وشروط شفافة ",
    hero_description: null,
    hero_badge: "",
    hero_color_from: FROM,
    hero_color_to: "purple",
    email: "Withu@info.sa",
    phone: "+966 5523598444",
    working_hours: null,
    updated_at: "2026-12-01T10:00:00.000000Z",
    last_updated_at: "2026-12-10T08:30:00.000000Z",
    items: [
      { id: "b", title: "إنشاء الحساب", description: "نص", position: 2 },
      { id: "a", title: "التعريف بالمنصة", description: null, position: 1 },
      { id: "x", title: "  ", description: "no title", position: 3 },
      "junk",
    ],
  };

  it("maps the page, numbers the clauses in position order and checks the colours", () => {
    const page = sitePageFromApi(data, "terms");
    expect(page).toMatchObject({
      key: "terms",
      heroTitle: "تجربة واضحة.. وشروط شفافة",
      heroDescription: "",
      heroBadge: "",
      colorFrom: FROM,
      colorTo: null,
      email: "Withu@info.sa",
      workingHours: "",
      updatedAt: "2026-12-10T08:30:00.000000Z",
    });
    expect(page?.clauses).toEqual([
      { id: "a", number: 1, title: "التعريف بالمنصة", description: "" },
      { id: "b", number: 2, title: "إنشاء الحساب", description: "نص" },
    ]);
  });

  it("refuses another page or a non-row; never-saved pages have no date", () => {
    expect(sitePageFromApi(data, "privacy")).toBeNull();
    expect(sitePageFromApi(null, "terms")).toBeNull();
    expect(
      sitePageFromApi({ key: "contact", last_updated_at: null, items: [] }, "contact")?.updatedAt,
    ).toBeNull();
    expect(isSitePageKey("contact")).toBe(true);
    expect(isSitePageKey("about")).toBe(false);
  });
});

describe("generalPageFromApi", () => {
  it("maps a general page; only status active is active", () => {
    const row = {
      id: ID,
      name: "About",
      title: "من نحن",
      sub_title: "قصتنا",
      status: "active",
      body: "<p>Hi</p>",
      meta_keywords: "withu, stays",
      meta_description: "About WithU",
      updated_at: "2026-12-01T10:00:00.000000Z",
    };
    expect(generalPageFromApi(row)).toEqual({
      id: ID,
      name: "About",
      title: "من نحن",
      subTitle: "قصتنا",
      active: true,
      body: "<p>Hi</p>",
      metaKeywords: "withu, stays",
      metaDescription: "About WithU",
      updatedAt: "2026-12-01T10:00:00.000000Z",
    });
    expect(generalPageFromApi({ ...row, status: "inactive" })?.active).toBe(false);
    expect(generalPageFromApi({ title: "x" })).toBeNull();
  });
});

describe("heroTitleParts", () => {
  it("highlights the part after «..»", () => {
    expect(heroTitleParts("تجربة واضحة.. وشروط شفافة")).toEqual({
      lead: "تجربة واضحة.. ",
      accent: "وشروط شفافة",
    });
    expect(heroTitleParts("A clear experience… and transparent terms")).toEqual({
      lead: "A clear experience… ",
      accent: "and transparent terms",
    });
  });

  it("else the last word; one word or dots at the end: no highlight", () => {
    expect(heroTitleParts("نحن هنا  لنسمعك")).toEqual({ lead: "نحن هنا ", accent: "لنسمعك" });
    expect(heroTitleParts("خصوصيتك")).toEqual({ lead: "خصوصيتك", accent: "" });
    expect(heroTitleParts("قريبًا..")).toEqual({ lead: "قريبًا..", accent: "" });
  });
});

describe("textBlocks", () => {
  it("keeps paragraphs and turns -, • and * lines into lists", () => {
    expect(
      textBlocks(
        "قد تتضمن المعلومات ما يلي:\r\n- معلومات الحساب\n• المراسلات\n* بيانات تقنية\n\nسطر أول\nسطر ثانٍ",
      ),
    ).toEqual([
      { type: "paragraph", text: "قد تتضمن المعلومات ما يلي:" },
      { type: "list", items: ["معلومات الحساب", "المراسلات", "بيانات تقنية"] },
      { type: "paragraph", text: "سطر أول\nسطر ثانٍ" },
    ]);
    expect(textBlocks("  \n ")).toEqual([]);
    // A dash inside a sentence is text, not a bullet.
    expect(textBlocks("10:00 - 18:00")).toEqual([{ type: "paragraph", text: "10:00 - 18:00" }]);
  });
});

describe("dates, anchors and links", () => {
  it("shows the day as dd/mm/yyyy in app time", () => {
    expect(formatDay("2026-10-10T08:00:00.000000Z")).toBe("10/10/2026");
    // 22:30 UTC is already the next day in Riyadh.
    expect(formatDay("2026-10-09T22:30:00.000000Z")).toBe("10/10/2026");
    expect(formatDay(null)).toBeNull();
    expect(formatDay("not a date")).toBeNull();
  });

  it("anchors and tel links", () => {
    expect(clauseAnchor(3)).toBe("clause-3");
    expect(telHref("+966 55 123 4567")).toBe("tel:+966551234567");
    expect(telHref("call us")).toBeNull();
  });
});

describe("contact form checks", () => {
  const valid: ContactValues = { name: "سارة", email: "", phone: "", message: "مرحبا" };

  it("needs a name and a message; checks the e-mail and phone when given", () => {
    expect(checkContact(valid)).toEqual({});
    expect(checkContact(EMPTY_CONTACT)).toEqual({ name: "required", message: "required" });
    expect(checkContact({ ...valid, email: "bad", phone: "12345" })).toEqual({
      email: "invalid",
      phone: "invalid",
    });
    for (const phone of ["0551234567", "+966 55 123 4567", "551234567", "055-123-4567"]) {
      expect(checkContact({ ...valid, phone, email: "a@b.co" })).toEqual({});
    }
    expect(checkContact({ ...valid, name: "n".repeat(256), message: "m".repeat(5001) })).toEqual({
      name: "tooLong",
      message: "tooLong",
    });
  });

  it("reads the form, builds the body without empty fields", () => {
    const form = new FormData();
    form.set("name", " Sara ");
    form.set("message", " Hi ");
    form.set("email", "  ");
    const values = contactValuesOf(form);
    expect(values).toEqual({ name: " Sara ", email: "  ", phone: "", message: " Hi " });
    expect(contactBody(values)).toEqual({ name: "Sara", message: "Hi" });
    expect(contactBody({ ...values, message: "سطر\r\nسطر ثانٍ\r\n" }).message).toBe("سطر\nسطر ثانٍ");
    expect(contactBody({ ...values, phone: " 0551234567 " })).toEqual({
      name: "Sara",
      message: "Hi",
      phone: "0551234567",
    });
  });

  it("reads the backend's 422 errors", () => {
    expect(
      apiErrorsOf({
        success: false,
        message: "x",
        errors: { email: ["البريد غير صحيح"], other: ["x"], message: [] },
      }),
    ).toEqual({ email: "البريد غير صحيح" });
    expect(apiErrorsOf(null)).toEqual({});
  });
});

describe("site links", () => {
  it("the footer's terms, privacy and help links open the content pages", () => {
    const links: { key: string; href: string }[] = footerColumns.flatMap((column) => [
      ...column.links,
    ]);
    const href = (key: string) => links.find((link) => link.key === key)?.href;
    expect(href("terms")).toBe("/terms");
    expect(href("privacy")).toBe("/privacy");
    expect(href("helpCenter")).toBe("/contact");
    expect(routes.contact).toBe("/contact");
  });

  it("Arabic and English have the same content messages", () => {
    const keys = (value: unknown, prefix = ""): string[] =>
      typeof value === "object" && value !== null
        ? Object.entries(value).flatMap(([k, v]) => keys(v, `${prefix}${k}.`))
        : [prefix];
    expect(keys(en.web.content)).toEqual(keys(ar.web.content));
  });
});
