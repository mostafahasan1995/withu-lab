import { beforeEach, describe, expect, it, vi } from "vitest";
import { FavouritesProvider } from "@/components/cards/favourites";
import { ListingCard } from "@/components/cards/listing-card";
import type { FavoriteList, FavoriteUnit } from "@/lib/account/favorites";
import type { StaySummary } from "@/lib/catalog/types";
import { navigationState } from "@/test/navigation-mock";
import { countOf, render } from "@/test/render";
import ar from "../../../../messages/ar.json";
import en from "../../../../messages/en.json";
import { UserShell } from "../user-shell";
import { FavoritesTitle } from "./favorites-parts";
import { FavoritesView } from "./favorites-view";
import { ListUnitsView } from "./list-view";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <span data-image={src} title={alt} />,
}));
vi.mock("@/lib/auth-actions", () => ({ logoutAction: async () => {} }));
// Markup tests only need functions for the server actions.
vi.mock("@/lib/account/favorites-actions", () => ({
  savedUnitIdsAction: async () => ({ ok: true, ids: [] }),
  listsForUnitAction: async () => ({ ok: true, lists: [] }),
  createListAction: async () => ({ ok: false, error: "unavailable" }),
  renameListAction: async () => ({ ok: false, error: "unavailable" }),
  deleteListAction: async () => ({ ok: true }),
  addToListAction: async () => ({ ok: false, error: "unavailable" }),
  removeFromListAction: async () => ({ ok: true, list: null }),
  saveNoteAction: async () => ({ ok: true, note: null }),
}));

function keys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

const list = (name: string, unitsCount: number, n: number): FavoriteList => ({
  id: `a8c1d7f0-0000-4000-8000-00000000000${n}`,
  name,
  unitsCount,
  cover: unitsCount ? `/media/images/PropertySection/Unit/${n}.jpg` : null,
});

const stay: StaySummary = {
  id: "5b0c0000-0000-4000-8000-0000000000aa",
  title: "شقة سكنية مفروشة",
  location: "الرياض، العليا",
  image: "/media/images/PropertySection/Unit/s.jpg",
  rating: 3.8,
  reviewCount: 4,
  currency: "SAR",
  pricePerNight: 150,
  totalPrice: 150,
  furnishing: "furnished",
};

beforeEach(() => {
  navigationState.pathname = "/account/favorites";
});

describe("favourites messages", () => {
  it("has the same keys in Arabic and English", () => {
    expect(keys(en.web.favorites).sort()).toEqual(keys(ar.web.favorites).sort());
  });
});

describe("«المفضلة» page", () => {
  const lists = [
    list("رحلة الصيف", 2, 1),
    list("عطلة نهاية الأسبوع", 1, 2),
    list("إقامات العائلة", 0, 3),
  ];

  it("shows the saved lists with their counts (Arabic plurals), menus and links, then the recent row", () => {
    const html = render(<FavoritesView lists={lists} recent={{ count: 3, cover: stay.image }} />);
    expect(html).toContain("القوائم المحفوظة");
    expect(html).toContain("3 قوائم");
    expect(html).toContain("اضف قائمة");
    expect(countOf(html, "data-favorite-list=")).toBe(3);
    expect(html).toContain("وحدتان");
    expect(html).toContain("وحدة واحدة");
    expect(html).toContain("لا توجد وحدات");
    expect(html).toContain('href="/account/favorites/a8c1d7f0-0000-4000-8000-000000000001"');
    expect(html).toContain('aria-label="خيارات القائمة رحلة الصيف"');
    expect(html).toContain('data-image="/media/images/PropertySection/Unit/1.jpg"');
    // «شوهدت مؤخراً»: the newest photo, the count and «عرض القائمة».
    expect(html).toMatch(/data-recent-count="true"[^>]*>3 وحدات</);
    expect(html).toContain('href="/account/favorites/recent"');
    expect(html).toContain("عرض القائمة");
  });

  it("offers «اضف قائمة» when there is no list yet, and counts one list in English", () => {
    const empty = render(<FavoritesView lists={[]} recent={{ count: 0, cover: null }} />);
    expect(empty).toContain('data-state="no-lists"');
    expect(empty).toContain("لا توجد قوائم بعد");
    expect(countOf(empty, 'data-action="add-list"')).toBe(2);
    expect(empty).toContain('href="/stays"');
    const one = render(
      <FavoritesView lists={[lists[0] as FavoriteList]} recent={{ count: 1, cover: null }} />,
      "en",
    );
    expect(one).toContain("1 list");
    expect(one).toContain("2 units");
    expect(one).toContain("Recently viewed");
  });

  it("marks «المفضلة» in the sidebar (not «تقييماتي»)", () => {
    navigationState.pathname = "/account/favorites/recent";
    const html = render(<UserShell signedInAs="x">x</UserShell>);
    expect(html).toMatch(/<a[^>]*href="\/account\/favorites"[^>]*aria-current="page"/);
    expect(html).not.toMatch(/<a[^>]*href="\/account\/reviews"[^>]*aria-current="page"/);
  });
});

describe("a list page", () => {
  const units: FavoriteUnit[] = [
    { ...stay, note: "قريب من البحر" },
    { ...stay, id: "5b0c0000-0000-4000-8000-0000000000bb", note: null },
  ];

  it("shows each unit with the red heart and its note line", () => {
    const html = render(
      <ListUnitsView listId="a8c1d7f0-0000-4000-8000-000000000001" units={units} />,
    );
    expect(countOf(html, "data-remove-unit=")).toBe(2);
    expect(html).toContain('aria-label="إزالة شقة سكنية مفروشة من القائمة"');
    expect(html).toContain("قريب من البحر");
    expect(html).toContain(">تعديل<");
    expect(html).toContain("لا توجد ملاحظة");
    expect(html).toContain("اضافة ملاحظة");
    expect(html).toContain("إقامة متاحة عبر WithU");
    expect(html).toContain("الرياض، العليا");
    // The list's own heart replaces the «إضافة الى» heart.
    expect(html).not.toContain("data-favourite-heart");
  });

  it("says when the list is empty", () => {
    const html = render(<ListUnitsView listId="a8c1d7f0-0000-4000-8000-000000000001" units={[]} />);
    expect(html).toContain('data-state="empty-list"');
    expect(html).toContain("لا توجد وحدات في هذه القائمة");
  });

  it("titles the page with the back box and the count", () => {
    const html = render(
      <FavoritesTitle
        title="رحلة الصيف"
        subtitle="وحدتان"
        backHref="/account/favorites"
        backLabel="رجوع"
      />,
    );
    expect(html).toContain("رحلة الصيف");
    expect(html).toContain('href="/account/favorites"');
    expect(html).toContain("وحدتان");
  });
});

describe("the heart of a stay card", () => {
  it("is empty and named for the stay; a guest's heart is the same button", () => {
    const html = render(
      <FavouritesProvider signedIn>
        <ListingCard stay={stay} />
      </FavouritesProvider>,
    );
    expect(html).toContain(`data-favourite-heart="${stay.id}"`);
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-label="أضف إلى المفضلة: شقة سكنية مفروشة"');
    const guest = render(<ListingCard stay={stay} />, "en");
    expect(guest).toContain('data-favourite="not-saved"');
    expect(guest).not.toContain("aria-expanded");
  });
});
