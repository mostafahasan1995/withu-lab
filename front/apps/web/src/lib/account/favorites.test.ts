import { describe, expect, it } from "vitest";
import {
  checkListName,
  checkNote,
  favoriteListHref,
  favoriteListsOf,
  LIST_NAME_MAX,
  NOTE_MAX,
  noteOf,
  recentViewsHref,
  savedIdsOf,
  toFavoriteList,
  unitRowsOf,
} from "./favorites";

const LIST = "a8c1d7f0-0000-4000-8000-000000000001";

describe("favourite list name and note", () => {
  it("trims the name and needs 1 to 50 characters (owner decision 7)", () => {
    expect(checkListName("  رحلة الصيف ")).toEqual({ ok: true, name: "رحلة الصيف" });
    expect(checkListName("   ")).toEqual({ ok: false, error: "required" });
    expect(checkListName("ق".repeat(LIST_NAME_MAX))).toMatchObject({ ok: true });
    expect(checkListName("ق".repeat(LIST_NAME_MAX + 1))).toEqual({ ok: false, error: "tooLong" });
    expect(LIST_NAME_MAX).toBe(50);
  });

  it("allows an empty note (it clears it) and caps it at 200 characters (owner decision 4)", () => {
    expect(checkNote("  قريب من البحر ")).toBe("قريب من البحر");
    expect(checkNote("  ")).toBe("");
    expect(checkNote("ن".repeat(NOTE_MAX))).toHaveLength(200);
    expect(checkNote("ن".repeat(NOTE_MAX + 1))).toBeNull();
  });
});

describe("favourite lists of the backend", () => {
  const row = {
    id: LIST,
    name: "رحلة الصيف",
    units_count: 2,
    cover_image: "images/PropertySection/Unit/a.jpg",
    created_at: "2026-12-17T09:00:00.000000Z",
  };

  it("maps a list with its count and its cover through the media proxy", () => {
    expect(toFavoriteList(row)).toEqual({
      id: LIST,
      name: "رحلة الصيف",
      unitsCount: 2,
      cover: "/media/images/PropertySection/Unit/a.jpg",
    });
    expect(toFavoriteList({ ...row, cover_image: null, has_unit: true })).toMatchObject({
      cover: null,
      hasUnit: true,
    });
    // A path outside the photo folders is never shown.
    expect(toFavoriteList({ ...row, cover_image: "https://evil.example/x.jpg" })?.cover).toBeNull();
  });

  it("drops rows that are not lists", () => {
    expect(favoriteListsOf([row, { id: LIST }, null, "x", { ...row, units_count: -1 }])).toEqual([
      expect.objectContaining({ name: "رحلة الصيف", unitsCount: 2 }),
      expect.objectContaining({ unitsCount: 0 }),
    ]);
    expect(favoriteListsOf(null)).toEqual([]);
  });

  it("reads the units of a list, their notes and the saved ids", () => {
    const units = [{ id: "u1", note: " قريب من البحر " }, { id: "u2", note: null }, 5];
    expect(unitRowsOf({ ...row, units })).toHaveLength(2);
    expect(unitRowsOf(units)).toHaveLength(2);
    expect(unitRowsOf(null)).toEqual([]);
    expect(noteOf({ note: " قريب من البحر " })).toBe("قريب من البحر");
    expect(noteOf({ note: "  " })).toBeNull();
    expect(noteOf({})).toBeNull();
    expect(savedIdsOf({ unit_ids: ["u1", 2, "u2"] })).toEqual(["u1", "u2"]);
    expect(savedIdsOf(null)).toEqual([]);
  });

  it("links the list and the recent views pages", () => {
    expect(favoriteListHref(LIST)).toBe(`/account/favorites/${LIST}`);
    expect(recentViewsHref).toBe("/account/favorites/recent");
  });
});
