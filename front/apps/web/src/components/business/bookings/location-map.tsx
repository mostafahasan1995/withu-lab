"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";
import { type MapColors, mapColorTokens, mapStyle } from "@/lib/map/style";

function readColors(): MapColors {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    Object.entries(mapColorTokens).map(([key, token]) => [key, css.getPropertyValue(token).trim()]),
  ) as MapColors;
}

/**
 * The property on a small map (design 01): a pin in a soft circle. Client only, loaded lazily
 * by ./location-block.tsx; tiles come from the same-origin /map/tiles proxy.
 */
export default function LocationMap({
  lat,
  lng,
  label,
}: {
  lat: number;
  lng: number;
  label: string;
}) {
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

  return (
    <div
      ref={box}
      role="img"
      aria-label={label}
      className="h-full min-h-40 w-full overflow-hidden rounded-lg bg-muted"
    />
  );
}
