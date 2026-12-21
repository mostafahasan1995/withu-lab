import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

/** Colours of the map, read from the theme tokens (--map-*) at runtime. */
export type MapColors = {
  land: string;
  road: string;
  area: string;
  water: string;
  building: string;
  label: string;
  labelHalo: string;
};

/** Token names in packages/theme/tokens.css. */
export const mapColorTokens: Record<keyof MapColors, string> = {
  land: "--map-land",
  road: "--map-road",
  area: "--map-area",
  water: "--map-water",
  building: "--map-building",
  label: "--map-label",
  labelHalo: "--map-label-halo",
};

/** The glyph font of the labels (OpenFreeMap fonts, served through /map/fonts). */
export const LABEL_FONT = "Noto Sans Regular";
export const LABEL_FONTS = [LABEL_FONT, "Noto Sans Bold"] as const;

/** Same-origin copy of the RTL text plugin (Arabic letter shaping) the labels need. */
export const RTL_TEXT_PLUGIN = "/map/mapbox-gl-rtl-text.js";

/** A name in the page language, else the local name (OpenMapTiles `name:<lang>` fields). */
function nameExpression(locale: "ar" | "en") {
  return (locale === "ar"
    ? ["coalesce", ["get", "name:ar"], ["get", "name"]]
    : [
        "coalesce",
        ["get", "name:en"],
        ["get", "name:latin"],
        ["get", "name"],
      ]) as unknown as string;
}

/** Street and area (district, town, city) names, for the maps where a place is picked. */
function labelLayers(colors: MapColors, locale: "ar" | "en"): LayerSpecification[] {
  const text = nameExpression(locale);
  const paint = {
    "text-color": colors.label,
    "text-halo-color": colors.labelHalo,
    "text-halo-width": 1.4,
  };
  return [
    {
      id: "road-label",
      type: "symbol",
      source: "osm",
      "source-layer": "transportation_name",
      minzoom: 12,
      filter: [
        "in",
        ["get", "class"],
        ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary", "minor"]],
      ],
      layout: {
        "symbol-placement": "line",
        "text-field": text,
        "text-font": [LABEL_FONT],
        "text-size": ["interpolate", ["linear"], ["zoom"], 12, 10, 16, 13] as unknown as number,
        "text-max-angle": 30,
      },
      paint,
    },
    {
      id: "place-label",
      type: "symbol",
      source: "osm",
      "source-layer": "place",
      filter: [
        "in",
        ["get", "class"],
        ["literal", ["city", "town", "village", "suburb", "quarter", "neighbourhood"]],
      ],
      layout: {
        "text-field": text,
        "text-font": [LABEL_FONT],
        "text-size": ["match", ["get", "class"], "city", 15, "town", 14, 12] as unknown as number,
        "text-max-width": 8,
      },
      paint,
    },
  ];
}

/**
 * Flat map in the With U look (grey land, white streets, purple green-spaces, pale water), no
 * labels, as in the stays map design. OpenMapTiles schema layers from OpenFreeMap, served through
 * the same-origin route /map/tiles (CSP `connect-src 'self'`). `labels` adds street and area
 * names in that language (the location pickers, QA B2/B15), with glyphs from /map/fonts.
 */
export function mapStyle(
  origin: string,
  colors: MapColors,
  { labels }: { labels?: "ar" | "en" } = {},
): StyleSpecification {
  const roadWidth = (base: number) =>
    [
      "interpolate",
      ["exponential", 1.6],
      ["zoom"],
      10,
      base * 0.4,
      14,
      base * 2,
      18,
      base * 9,
    ] as unknown as number;

  return {
    version: 8,
    ...(labels ? { glyphs: `${origin}/map/fonts/{fontstack}/{range}.pbf` } : {}),
    sources: {
      osm: {
        type: "vector",
        tiles: [`${origin}/map/tiles/{z}/{x}/{y}.pbf`],
        minzoom: 0,
        maxzoom: 14,
        attribution:
          '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      },
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": colors.land } },
      {
        id: "green",
        type: "fill",
        source: "osm",
        "source-layer": "park",
        paint: { "fill-color": colors.area, "fill-opacity": 0.85 },
      },
      {
        id: "landcover",
        type: "fill",
        source: "osm",
        "source-layer": "landcover",
        filter: ["in", ["get", "class"], ["literal", ["grass", "wood"]]],
        paint: { "fill-color": colors.area, "fill-opacity": 0.45 },
      },
      {
        id: "landuse",
        type: "fill",
        source: "osm",
        "source-layer": "landuse",
        filter: [
          "in",
          ["get", "class"],
          ["literal", ["stadium", "pitch", "cemetery", "playground", "garden"]],
        ],
        paint: { "fill-color": colors.area, "fill-opacity": 0.7 },
      },
      {
        id: "water",
        type: "fill",
        source: "osm",
        "source-layer": "water",
        paint: { "fill-color": colors.water },
      },
      {
        id: "waterway",
        type: "line",
        source: "osm",
        "source-layer": "waterway",
        paint: { "line-color": colors.water, "line-width": 1.5 },
      },
      {
        id: "building",
        type: "fill",
        source: "osm",
        "source-layer": "building",
        minzoom: 15,
        paint: { "fill-color": colors.building, "fill-opacity": 0.6 },
      },
      {
        id: "rail",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        filter: ["==", ["get", "class"], "rail"],
        paint: { "line-color": colors.water, "line-width": roadWidth(0.6) },
      },
      {
        id: "road-minor",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        filter: [
          "in",
          ["get", "class"],
          ["literal", ["minor", "service", "track", "path", "pedestrian"]],
        ],
        minzoom: 12,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": colors.road, "line-width": roadWidth(0.5) },
      },
      {
        id: "road-major",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        filter: [
          "in",
          ["get", "class"],
          ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary"]],
        ],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": colors.road, "line-width": roadWidth(1) },
      },
      ...(labels ? labelLayers(colors, labels) : []),
    ],
  };
}
