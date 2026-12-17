import { describe, expect, it } from "vitest";
import {
  bannersHref,
  bannersOf,
  bannerValues,
  checkBanner,
  emptyBannerValues,
  imageError,
  MAX_IMAGE_BYTES,
  moveId,
  oneLineBreak,
  orderLabel,
  parseBannersQuery,
  plainTitle,
  safeBack,
  sameOrder,
  toBanner,
} from "./banners";
import { checkSocial, footerHref, footerOf, hostOf, parseFooterQuery, toSocial } from "./footer";

const ID = "6f1c1a52-0d7e-4d0b-9d8f-2b7f0f0c1a11";
const ID2 = "8a2b3c4d-1e2f-4a5b-8c6d-7e8f9a0b1c2d";
const row = {
  id: ID,
  unique_id: "1",
  title: "لحظات تستحق أن تعيشها",
  description: "استكشف تجارب السفر",
  name_button: "عرض الاقامات",
  link: "https://withu.test/stays",
  image: "images/Banner/hero_20261206120000_a1b2c3.jpg",
  status: "active",
  num_slider: 2,
  sort: 1,
};

describe("banner rows", () => {
  it("maps a backend row, the image through /media", () => {
    expect(toBanner(row)).toEqual({
      id: ID,
      title: "لحظات تستحق أن تعيشها",
      description: "استكشف تجارب السفر",
      buttonText: "عرض الاقامات",
      link: "https://withu.test/stays",
      image: "/media/images/Banner/hero_20261206120000_a1b2c3.jpg",
      slider: 2,
    });
    expect(toBanner({ ...row, image: "https://evil.test/x.jpg" })?.image).toBeNull();
    expect(toBanner({ ...row, id: "" })).toBeNull();
    expect(toBanner(null)).toBeNull();
  });

  it("reads a Laravel page or a plain list", () => {
    expect(bannersOf({ data: [row, { nope: 1 }], total: 7 })).toMatchObject({ total: 7 });
    expect(bannersOf({ data: [row], total: 7 }).rows).toHaveLength(1);
    expect(bannersOf([row, row]).total).toBe(2);
    expect(bannersOf(null)).toEqual({ rows: [], total: 0 });
  });

  it("numbers rows 01, 02 … and moves an id inside the order", () => {
    expect(orderLabel(0)).toBe("01");
    expect(orderLabel(11)).toBe("12");
    const order = ["a", "b", "c", "d"];
    expect(moveId(order, "d", 0)).toEqual(["d", "a", "b", "c"]);
    expect(moveId(order, "a", 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveId(order, "b", 9)).toEqual(["a", "c", "d", "b"]);
    expect(moveId(order, "b", 1)).toBe(order);
    expect(moveId(order, "x", 0)).toBe(order);
    expect(sameOrder(order, ["a", "b", "c", "d"])).toBe(true);
    expect(sameOrder(order, ["b", "a", "c", "d"])).toBe(false);
  });
});

describe("banner title (the site's orange words and line break)", () => {
  it("shows a title as one plain line: no stars, the line break a space", () => {
    expect(plainTitle("مكانك المفضل\nقد يكون *أقرب مما تتخيل.*")).toBe(
      "مكانك المفضل قد يكون أقرب مما تتخيل.",
    );
    expect(plainTitle("لحظات تستحق أن تعيشها")).toBe("لحظات تستحق أن تعيشها");
  });

  it("keeps one line break at most in the field", () => {
    expect(oneLineBreak("مكانك المفضل\nقد يكون")).toBe("مكانك المفضل\nقد يكون");
    expect(oneLineBreak("a\r\nb\nc\n")).toBe("a\nb c ");
    expect(oneLineBreak("بدون سطر")).toBe("بدون سطر");
  });
});

describe("banners URL state", () => {
  it("reads the search, one dialog and a known notice", () => {
    expect(parseBannersQuery({ q: " بحر ", add: "1", notice: "added" })).toEqual({
      q: "بحر",
      dialog: { kind: "add" },
      notice: "added",
    });
    expect(parseBannersQuery({ edit: ID }).dialog).toEqual({ kind: "edit", id: ID });
    expect(parseBannersQuery({ delete: ID }).dialog).toEqual({ kind: "delete", id: ID });
    expect(parseBannersQuery({ edit: "../x", notice: "hacked" })).toEqual({
      q: "",
      dialog: null,
      notice: null,
    });
  });

  it("builds hrefs that keep the search", () => {
    expect(bannersHref("")).toBe("/settings/banners");
    expect(bannersHref("بحر", { edit: ID })).toBe(
      `/settings/banners?q=%D8%A8%D8%AD%D8%B1&edit=${ID}`,
    );
    expect(bannersHref("", { add: true })).toBe("/settings/banners?add=1");
    expect(bannersHref("x", { notice: "deleted" })).toBe("/settings/banners?q=x&notice=deleted");
  });

  it("only comes back to the banners page after a save", () => {
    expect(safeBack("/settings/banners?q=x")).toBe("/settings/banners?q=x");
    expect(safeBack("https://evil.test")).toBe("/settings/banners");
    expect(safeBack("/settings/bannersx")).toBe("/settings/banners");
    expect(safeBack(null)).toBe("/settings/banners");
  });
});

describe("banner form rules (the backend's)", () => {
  const filled = { ...bannerValues(toBanner(row)!), slider: "1" };
  const jpg = { type: "image/jpeg", size: 1024 };

  it("needs every field and an image to add", () => {
    expect(checkBanner(emptyBannerValues(), { file: null, hasCurrent: false })).toEqual({
      title: "required",
      description: "required",
      buttonText: "required",
      link: "required",
      image: "imageRequired",
    });
    expect(checkBanner(filled, { file: jpg, hasCurrent: false })).toEqual({});
  });

  it("keeps the current image on edit unless it was removed", () => {
    expect(checkBanner(filled, { file: null, hasCurrent: true })).toEqual({});
    expect(checkBanner(filled, { file: null, hasCurrent: false })).toEqual({
      image: "imageRequired",
    });
  });

  it("checks the slider, lengths, the link and the image", () => {
    expect(
      checkBanner(
        {
          ...filled,
          slider: "3",
          title: "x".repeat(256),
          description: "x".repeat(1001),
          link: "withu.test",
        },
        { file: { type: "image/gif", size: 10 }, hasCurrent: false },
      ),
    ).toEqual({
      slider: "slider",
      title: "tooLong",
      description: "tooLong",
      link: "url",
      image: "imageType",
    });
    expect(
      checkBanner({ ...filled, link: "javascript:alert(1)" }, { file: jpg, hasCurrent: false }),
    ).toEqual({ link: "url" });
    expect(imageError({ type: "image/png", size: MAX_IMAGE_BYTES })).toBeNull();
    expect(imageError({ type: "image/png", size: MAX_IMAGE_BYTES + 1 })).toBe("imageSize");
    expect(imageError({ type: "image/webp", size: 1 })).toBeNull();
  });
});

describe("footer", () => {
  const footerRow = {
    id: ID,
    introduction: "اكتشف المكان الذي يشبهك.",
    logo: "images/SettingsSection/Footer/logo_20261206120000_a1b2c3.svg",
    social_medias: [
      {
        id: ID2,
        name: "Facebook",
        url: "https://facebook.com/withu",
        icon: "images/SettingsSection/Footer/f_1.png",
      },
      { id: "s2", name: null, url: "https://www.instagram.com/withu", icon: "x.png" },
    ],
  };

  it("takes the newest footer (first of the list), an SVG logo included", () => {
    expect(footerOf([footerRow, { id: "older" }])).toEqual({
      id: ID,
      description: "اكتشف المكان الذي يشبهك.",
      logo: "/media/images/SettingsSection/Footer/logo_20261206120000_a1b2c3.svg",
      socials: [
        {
          id: ID2,
          name: "Facebook",
          url: "https://facebook.com/withu",
          icon: "/media/images/SettingsSection/Footer/f_1.png",
        },
        { id: "s2", name: "instagram.com", url: "https://www.instagram.com/withu", icon: null },
      ],
    });
  });

  it("is empty while the site has no footer", () => {
    expect(footerOf([])).toEqual({ id: null, description: "", logo: null, socials: [] });
    expect(footerOf(null)).toEqual({ id: null, description: "", logo: null, socials: [] });
  });

  it("names an unnamed link by its host", () => {
    expect(hostOf("https://www.x.com/withu")).toBe("x.com");
    expect(hostOf("nope")).toBe("nope");
    expect(toSocial({ id: "a", url: "https://t.me/withu" })?.name).toBe("t.me");
    expect(toSocial({ url: "https://t.me/withu" })).toBeNull();
  });

  it("reads one dialog and a known notice from the URL", () => {
    expect(parseFooterQuery({ social: "new" }).dialog).toEqual({ kind: "addSocial" });
    expect(parseFooterQuery({ social: ID }).dialog).toEqual({ kind: "editSocial", id: ID });
    expect(parseFooterQuery({ deleteSocial: ID }).dialog).toEqual({ kind: "deleteSocial", id: ID });
    expect(parseFooterQuery({ deleteLogo: "1", notice: "logo" })).toEqual({
      dialog: { kind: "deleteLogo" },
      notice: "logo",
    });
    expect(parseFooterQuery({ social: "x", notice: "nope" })).toEqual({
      dialog: null,
      notice: null,
    });
    expect(footerHref()).toBe("/settings/footer");
    expect(footerHref({ social: "new" })).toBe("/settings/footer?social=new");
    expect(footerHref({ notice: "socialDeleted" })).toBe("/settings/footer?notice=socialDeleted");
  });

  it("needs a name, a link and, for a new link, an icon", () => {
    expect(checkSocial({ name: " ", url: "" }, { file: null, hasCurrent: false })).toEqual({
      name: "required",
      url: "required",
      icon: "imageRequired",
    });
    expect(
      checkSocial(
        { name: "Facebook", url: "facebook.com" },
        { file: { type: "text/html", size: 1 }, hasCurrent: false },
      ),
    ).toEqual({ url: "url", icon: "imageType" });
    expect(
      checkSocial(
        { name: "X", url: "https://x.com/withu" },
        { file: { type: "image/svg+xml", size: 1 }, hasCurrent: false },
      ),
    ).toEqual({});
    expect(
      checkSocial({ name: "X", url: "https://x.com/withu" }, { file: null, hasCurrent: true }),
    ).toEqual({});
  });
});
