"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import maplibregl, { type Map as MapLibreMap, type Marker } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { formatNumber } from "@/components/cards/price";
import { MapIcon, MinusIcon, PlusIcon } from "@/components/site/icons";
import { type MapColors, mapColorTokens, mapStyle } from "@/lib/map/style";

/** Riyadh, shown when nothing has coordinates. */
const FALLBACK_CENTER: [number, number] = [46.6753, 24.7136];

/** One price pin: a stay (price per night) or an experience (price per person). */
export type MapPin = {
  id: string;
  title: string;
  currency: string;
  price: number;
  latitude: number | null;
  longitude: number | null;
};

type Props = {
  pins: MapPin[];
  /** Price unit after the amount ("night", "person"). */
  unit: string;
  /** Accessible names of the map and its buttons. */
  labels: { label: string; zoomIn: string; zoomOut: string; fit: string };
  selectedId: string | null;
  onSelect: (id: string | null) => void;
};

const pinBase =
  "relative flex h-11 items-center gap-1.5 rounded-xl px-4 text-xs font-bold whitespace-nowrap shadow-md transition-colors after:absolute after:start-1/2 after:top-full after:-ms-1.5 after:border-x-[0.4375rem] after:border-t-[0.4375rem] after:border-x-transparent";
const pinIdle = "bg-card text-primary after:border-t-card hover:bg-accent";
const pinActive = "z-10 bg-primary text-primary-foreground after:border-t-primary";

function paintPin(el: HTMLButtonElement, active: boolean) {
  el.className = `${pinBase} ${active ? pinActive : pinIdle}`;
  el.setAttribute("aria-pressed", String(active));
}

/**
 * Design pixels to CSS pixels: the pins are sized in rem, so pixel options given to MapLibre
 * follow the root font-size (16px unless the reader changed the browser's text size).
 */
function scaled(px: number): number {
  return (px * parseFloat(getComputedStyle(document.documentElement).fontSize)) / 16;
}

/** Frames every located pin, leaving room above for the pins. */
function fitAll(
  map: MapLibreMap,
  points: Array<{ latitude: number; longitude: number }>,
  animate: boolean,
) {
  if (!points.length) return;
  const bounds = new maplibregl.LngLatBounds();
  for (const s of points) bounds.extend([s.longitude, s.latitude]);
  map.fitBounds(bounds, {
    padding: { top: scaled(110), bottom: scaled(80), left: scaled(80), right: scaled(80) },
    maxZoom: 14,
    ...(animate ? {} : { duration: 0 }),
  });
}

function readColors(): MapColors {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    Object.entries(mapColorTokens).map(([key, token]) => [key, css.getPropertyValue(token).trim()]),
  ) as MapColors;
}

const located = (p: MapPin): p is MapPin & { latitude: number; longitude: number } =>
  p.latitude !== null && p.longitude !== null;

/**
 * MapLibre map with a price pin per stay or experience. Client only and loaded lazily (see
 * StaysMapView and ExperiencesMapView). Tiles come from the same-origin /map/tiles proxy.
 */
export default function PriceMap({ pins, unit, labels, selectedId, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markers = useRef(new Map<string, { marker: Marker; el: HTMLButtonElement }>());
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Create the map once.
  useEffect(() => {
    if (!box.current) return;
    const map = new maplibregl.Map({
      container: box.current,
      style: mapStyle(window.location.origin, readColors()),
      center: FALLBACK_CENTER,
      zoom: 11,
      // Credits in the top inline-end corner, away from the selected card and the zoom buttons.
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      cooperativeGestures: false,
    });
    map.touchZoomRotate.disableRotation();
    const rtl = document.documentElement.dir === "rtl";
    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      rtl ? "top-left" : "top-right",
    );
    map.on("click", (e) => {
      if (!(e.originalEvent.target as HTMLElement).closest("[data-pin]")) onSelectRef.current(null);
    });
    mapRef.current = map;
    const current = markers.current;
    return () => {
      current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // One pin per item with coordinates; frame them all.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const { marker } of markers.current.values()) marker.remove();
    markers.current.clear();
    const points = pins.filter(located);
    for (const pin of points) {
      const el = document.createElement("button");
      el.type = "button";
      el.dataset.pin = pin.id;
      el.setAttribute("aria-label", pin.title);
      // Currency, amount and unit as separate runs, so they keep the design's order in RTL.
      const part = (text: string, className: string) => {
        const span = document.createElement("span");
        span.className = className;
        span.textContent = text;
        return span;
      };
      el.append(
        part(pin.currency, "text-xs"),
        part(formatNumber(pin.price), "text-lg leading-none"),
        part(`/ ${unit}`, "text-[0.6875rem] font-medium opacity-80"),
      );
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectRef.current(pin.id);
      });
      // MapLibre puts its own classes on the marker element, so the pin button sits inside one.
      const holder = document.createElement("div");
      holder.append(el);
      const marker = new maplibregl.Marker({
        element: holder,
        anchor: "bottom",
        offset: [0, -scaled(6)],
      })
        .setLngLat([pin.longitude, pin.latitude])
        .addTo(map);
      markers.current.set(pin.id, { marker, el });
    }
    fitAll(map, points, false);
  }, [pins, unit]);

  // Highlight the selected pin and bring it into view.
  useEffect(() => {
    for (const [id, { el }] of markers.current) paintPin(el, id === selectedId);
    const map = mapRef.current;
    const pin = pins.find((p) => p.id === selectedId);
    // Pan only when the pin is out of view, so the first selection keeps every pin framed.
    if (map && pin && located(pin) && !map.getBounds().contains([pin.longitude, pin.latitude])) {
      map.easeTo({ center: [pin.longitude, pin.latitude], duration: 400 });
    }
  }, [selectedId, pins]);

  const control =
    "flex size-10 items-center justify-center text-foreground transition-colors hover:bg-accent hover:text-primary";

  return (
    <div className="relative size-full">
      {/* MapLibre makes its container position: relative, so it gets a sized wrapper. */}
      <div className="absolute inset-0">
        <div ref={box} className="size-full" role="region" aria-label={labels.label} />
      </div>
      <div className="absolute end-4 bottom-4 z-10 flex flex-col divide-y divide-border overflow-hidden rounded-full border border-border bg-card shadow-md">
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
        <button
          type="button"
          className={control}
          aria-label={labels.fit}
          title={labels.fit}
          onClick={() => {
            if (mapRef.current) fitAll(mapRef.current, pins.filter(located), true);
          }}
        >
          <MapIcon className="size-[1.125rem]" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
