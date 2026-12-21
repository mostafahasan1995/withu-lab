"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";
import { type MapColors, mapColorTokens, mapStyle } from "@/lib/map/style";
import { ExpandIcon } from "./booking-icons";

function readColors(): MapColors {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    Object.entries(mapColorTokens).map(([key, token]) => [key, css.getPropertyValue(token).trim()]),
  ) as MapColors;
}

/**
 * The property on a small map (design): a pin in a soft circle, zoom buttons, and "enlarge map"
 * (full screen). Client only, loaded lazily by ./location-block.tsx; tiles come from the
 * same-origin /map/tiles proxy (CSP `connect-src 'self'`).
 */
export default function LocationMap({
  lat,
  lng,
  label,
  enlarge,
}: {
  lat: number;
  lng: number;
  label: string;
  enlarge: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!box.current) return;
    const map = new maplibregl.Map({
      container: box.current,
      style: mapStyle(window.location.origin, readColors()),
      center: [lng, lat],
      zoom: 14,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      cooperativeGestures: true,
    });
    map.addControl(new maplibregl.AttributionControl({ compact: true }));
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    const pin = document.createElement("span");
    pin.className =
      "flex size-28 items-center justify-center rounded-full bg-primary/20 ring-1 ring-primary/30";
    const dot = document.createElement("span");
    dot.className =
      "flex size-8 items-center justify-center rounded-full bg-primary text-xs font-extrabold text-primary-foreground shadow-md";
    dot.textContent = "U";
    pin.append(dot);
    new maplibregl.Marker({ element: pin }).setLngLat([lng, lat]).addTo(map);
    return () => map.remove();
  }, [lat, lng]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frame.current?.requestFullscreen?.();
  };

  return (
    <div ref={frame} className="relative h-full w-full overflow-hidden rounded-lg bg-muted">
      <div ref={box} role="img" aria-label={label} className="h-full min-h-40 w-full" />
      <button
        type="button"
        onClick={toggleFullscreen}
        data-enlarge-map="true"
        className="absolute bottom-2 end-2 z-10 inline-flex items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground shadow-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ExpandIcon className="size-3.5" />
        {enlarge}
      </button>
    </div>
  );
}
