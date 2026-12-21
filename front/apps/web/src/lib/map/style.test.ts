import { describe, expect, it } from "vitest";
import { parseGlyphs } from "./fonts";
import { mapStyle, type MapColors } from "./style";

// The page reads these from the theme tokens (--map-*); any text stands in for them here.
const colors: MapColors = {
  land: "land-token",
  road: "road-token",
  area: "area-token",
  water: "water-token",
  building: "building-token",
  label: "label-token",
  labelHalo: "halo-token",
};

describe("map style", () => {
  it("has no labels by default (the stays map design)", () => {
    const style = mapStyle("https://withu.test", colors);
    expect(style.glyphs).toBeUndefined();
    expect(style.layers.some((layer) => layer.type === "symbol")).toBe(false);
  });

  it("adds street and area names in the page language for the pickers (QA B2, B15)", () => {
    const ar = mapStyle("https://withu.test", colors, { labels: "ar" });
    expect(ar.glyphs).toBe("https://withu.test/map/fonts/{fontstack}/{range}.pbf");
    const labels = ar.layers.filter((layer) => layer.type === "symbol");
    expect(labels.map((layer) => layer.id)).toEqual(["road-label", "place-label"]);
    expect(JSON.stringify(labels)).toContain('["get","name:ar"]');
    expect(JSON.stringify(labels)).toContain('"text-color":"label-token"');
    const en = mapStyle("https://withu.test", colors, { labels: "en" });
    expect(JSON.stringify(en.layers)).toContain('["get","name:en"]');
  });
});

describe("glyph requests (/map/fonts)", () => {
  it("takes the label fonts and 256-glyph ranges only", () => {
    expect(parseGlyphs("Noto%20Sans%20Regular", "1536-1791.pbf")).toEqual({
      font: "Noto Sans Regular",
      start: 1536,
      end: 1791,
    });
    expect(parseGlyphs("Noto Sans Bold", "0-255.pbf")).not.toBeNull();
    expect(parseGlyphs("Arial", "0-255.pbf")).toBeNull();
    expect(parseGlyphs("Noto Sans Regular", "1-256.pbf")).toBeNull();
    expect(parseGlyphs("Noto Sans Regular", "0-511.pbf")).toBeNull();
    expect(parseGlyphs("Noto Sans Regular", "65536-65791.pbf")).toBeNull();
    expect(parseGlyphs("%E0%A4%A", "0-255.pbf")).toBeNull();
  });
});
