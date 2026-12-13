"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import maplibregl, { type Map as MapLibreMap, type Marker } from "maplibre-gl";
import { useLocale } from "next-intl";
import { useEffect, useRef } from "react";
import { MinusIcon, PlusIcon } from "@/components/site/icons";
import { type MapColors, mapColorTokens, mapStyle, RTL_TEXT_PLUGIN } from "@/lib/map/style";

/** Riyadh, when the place has no pin yet. */
const FALLBACK_CENTER: [number, number] = [46.6753, 24.7136];

export type LatLng = { lat: number; lng: number };

type Props = {
  /** The pin, or null. */
  value: LatLng | null;
  /** Where to fly (a search result); changes of it move the map. */
  focus: LatLng | null;
  onPick: (point: LatLng) => void;
  labels: { label: string; pin: string; zoomIn: string; zoomOut: string };
};

function readColors(): MapColors {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    Object.entries(mapColorTokens).map(([key, token]) => [key, css.getPropertyValue(token).trim()]),
  ) as MapColors;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** Arabic street names need the RTL text plugin (letter shaping); loaded once, when needed. */
function loadRtlText() {
  if (maplibregl.getRTLTextPluginStatus() === "unavailable") {
    void maplibregl.setRTLTextPlugin(RTL_TEXT_PLUGIN, true).catch(() => undefined);
  }
}

/**
 * Map of the location step (and of the attendance form): a click (or a drag of the pin) sets
 * the place. Same flat style and same-origin tiles (/map/tiles) as the stays map, plus street and
 * area names in the page language (QA B2/B15). Client only, loaded lazily.
 */
export default function LocationPicker({ value, focus, onPick, labels }: Props) {
  const locale = useLocale() === "en" ? "en" : "ar";
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);
  const startRef = useRef(value);

  useEffect(() => {
    if (!box.current) return;
    loadRtlText();
    const start = startRef.current;
    const map = new maplibregl.Map({
      container: box.current,
      style: mapStyle(window.location.origin, readColors(), { labels: locale }),
      center: start ? [start.lng, start.lat] : FALLBACK_CENTER,
      zoom: start ? 14 : 10,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    map.touchZoomRotate.disableRotation();
    const rtl = document.documentElement.dir === "rtl";
    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      rtl ? "top-left" : "top-right",
    );
    map.on("click", (e) =>
      onPickRef.current({ lat: round(e.lngLat.lat), lng: round(e.lngLat.lng) }),
    );
    mapRef.current = map;
    return () => {
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [locale]);

  // The pin follows the value.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const el = document.createElement("div");
      el.className = "cursor-grab text-primary drop-shadow-md";
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", labels.pin);
      // A static drawing (no data in it), coloured by the theme through currentColor.
      el.innerHTML =
        '<svg viewBox="0 0 24 32" class="h-12 w-9" aria-hidden="true"><path fill="currentColor" d="M12 0C5.4 0 0 5.2 0 11.7 0 20.5 12 32 12 32s12-11.5 12-20.3C24 5.2 18.6 0 12 0Z"/><circle cx="12" cy="11.5" r="4.5" class="fill-primary-foreground"/></svg>';
      const marker = new maplibregl.Marker({ element: el, anchor: "bottom", draggable: true });
      marker.on("dragend", () => {
        const p = marker.getLngLat();
        onPickRef.current({ lat: round(p.lat), lng: round(p.lng) });
      });
      markerRef.current = marker.setLngLat([value.lng, value.lat]).addTo(map);
    } else {
      markerRef.current.setLngLat([value.lng, value.lat]);
    }
  }, [value, labels.pin]);

  useEffect(() => {
    if (focus) mapRef.current?.flyTo({ center: [focus.lng, focus.lat], zoom: 13, duration: 600 });
  }, [focus]);

  const control =
    "flex size-9 items-center justify-center text-foreground transition-colors hover:bg-accent hover:text-primary";

  return (
    <div className="relative size-full">
      <div className="absolute inset-0">
        <div ref={box} className="size-full" role="region" aria-label={labels.label} />
      </div>
      <div className="absolute end-4 bottom-4 z-10 flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <button
          type="button"
          className={control}
          aria-label={labels.zoomIn}
          title={labels.zoomIn}
          onClick={() => mapRef.current?.zoomIn()}
        >
          <PlusIcon className="size-4" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          className={control}
          aria-label={labels.zoomOut}
          title={labels.zoomOut}
          onClick={() => mapRef.current?.zoomOut()}
        >
          <MinusIcon className="size-4" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
