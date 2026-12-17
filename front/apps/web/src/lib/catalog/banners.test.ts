import { describe, expect, it } from "vitest";
import { buttonHref, plainTitleOf, slidersOf, titleLines, toHomeBanner } from "./banners";

const SITE = "https://withu.sa";
const row = (over: Record<string, unknown> = {}) => ({
  id: "b1",
  title: "مكانك المفضل\nقد يكون *أقرب مما تتخيل.*",
  description: "اكتشف إقامات استثنائية",
  name_button: "عرض الاقامات",
  link: "https://withu.sa/ar/stays",
  image: "images/Banner/forest_20261217120000_ab12cd.jpg",
  num_slider: 1,
  status: "active",
  translated_data: null,
  ...over,
});

describe("banner title (orange words between stars, one line break)", () => {
  it("makes the starred words orange and hides the stars", () => {
    expect(titleLines("قد يكون *أقرب مما تتخيل.*")).toEqual([
      [
        { text: "قد يكون ", highlight: false },
        { text: "أقرب مما تتخيل.", highlight: true },
      ],
    ]);
  });

  it("breaks at the first line break only; later breaks are spaces", () => {
    expect(titleLines("مكانك المفضل\r\nقد يكون\nهنا")).toEqual([
      [{ text: "مكانك المفضل", highlight: false }],
      [{ text: "قد يكون هنا", highlight: false }],
    ]);
  });

  it("keeps an orange part going over the line break", () => {
    expect(titleLines("عندك *عقار؟\nاجعل* الفرص تصلك.")).toEqual([
      [
        { text: "عندك ", highlight: false },
        { text: "عقار؟", highlight: true },
      ],
      [
        { text: "اجعل", highlight: true },
        { text: " الفرص تصلك.", highlight: false },
      ],
    ]);
  });

  it("drops a star without its pair and empty stars", () => {
    expect(titleLines("عرض *خاص")).toEqual([[{ text: "عرض خاص", highlight: false }]]);
    expect(titleLines("**عرض** *جديد*")).toEqual([
      [
        { text: "عرض ", highlight: false },
        { text: "جديد", highlight: true },
      ],
    ]);
  });

  it("has no lines for an empty or blank title", () => {
    expect(titleLines(" \n ")).toEqual([]);
    expect(titleLines("")).toEqual([]);
  });

  it("gives one plain line for labels", () => {
    expect(plainTitleOf("مكانك المفضل\nقد يكون *أقرب*")).toBe("مكانك المفضل قد يكون أقرب");
  });
});

describe("banner button link", () => {
  it("opens this site's links in the same tab and others in a new one", () => {
    expect(buttonHref("https://withu.sa/ar/stays", SITE)).toEqual({
      href: "https://withu.sa/ar/stays",
      external: false,
    });
    expect(buttonHref("/ar/stays?type=1", SITE)).toEqual({
      href: "/ar/stays?type=1",
      external: false,
    });
    expect(buttonHref("https://example.com/x", SITE)).toEqual({
      href: "https://example.com/x",
      external: true,
    });
    expect(buttonHref("http://withu.sa:8080/", SITE)?.external).toBe(true);
  });

  it("refuses links that are not http(s) or a path of this site", () => {
    for (const bad of [
      "javascript:alert(1)",
      "ftp://x.test/a",
      "//evil.test/x",
      "/\\evil",
      "nope",
    ]) {
      expect(buttonHref(bad, SITE)).toBeNull();
    }
  });
});

describe("home sliders from Banner/active", () => {
  it("maps a row: title lines, description, button, image through /media", () => {
    expect(toHomeBanner(row(), "ar", SITE)).toEqual({
      id: "b1",
      title: [
        [{ text: "مكانك المفضل", highlight: false }],
        [
          { text: "قد يكون ", highlight: false },
          { text: "أقرب مما تتخيل.", highlight: true },
        ],
      ],
      plainTitle: "مكانك المفضل قد يكون أقرب مما تتخيل.",
      description: "اكتشف إقامات استثنائية",
      button: { text: "عرض الاقامات", href: "https://withu.sa/ar/stays", external: false },
      image: "/media/images/Banner/forest_20261217120000_ab12cd.jpg",
    });
  });

  it("uses the machine translation outside Arabic, when there is one", () => {
    const translated = row({
      translated_data: { title: "Your place\nmay be *closer*", description: "Discover stays" },
    });
    expect(toHomeBanner(translated, "en", SITE)?.plainTitle).toBe("Your place may be closer");
    expect(toHomeBanner(translated, "en", SITE)?.description).toBe("Discover stays");
    expect(toHomeBanner(translated, "ar", SITE)?.description).toBe("اكتشف إقامات استثنائية");
    expect(toHomeBanner(row(), "en", SITE)?.description).toBe("اكتشف إقامات استثنائية");
  });

  it("leaves out the button without a text or a safe link, and a row without id or title", () => {
    expect(toHomeBanner(row({ name_button: "" }), "ar", SITE)?.button).toBeNull();
    expect(toHomeBanner(row({ link: "javascript:alert(1)" }), "ar", SITE)?.button).toBeNull();
    expect(toHomeBanner(row({ image: "../etc/passwd.png" }), "ar", SITE)?.image).toBeNull();
    expect(toHomeBanner(row({ id: "" }), "ar", SITE)).toBeNull();
    expect(toHomeBanner(row({ title: " * * " }), "ar", SITE)).toBeNull();
    expect(toHomeBanner("x", "ar", SITE)).toBeNull();
  });

  it("splits the rows by slider and keeps their order", () => {
    const sliders = slidersOf(
      [
        row({ id: "a", num_slider: 1 }),
        row({ id: "b", num_slider: 2 }),
        row({ id: "c", num_slider: "1" }),
        row({ id: "d", num_slider: 0 }),
        null,
      ],
      "ar",
      SITE,
    );
    expect(sliders.big.map((b) => b.id)).toEqual(["a", "c"]);
    expect(sliders.small.map((b) => b.id)).toEqual(["b"]);
    expect(slidersOf([], "ar", SITE)).toEqual({ big: [], small: [] });
  });
});
