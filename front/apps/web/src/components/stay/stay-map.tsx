"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import maplibregl, { type Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { MinusIcon, PlusIcon } from "@/components/site/icons";
import { type MapColors, mapColorTokens, mapStyle } from "@/lib/map/style";

type Props = {
  latitude: number;
  longitude: number;
  labels: { label: string; zoomIn: string; zoomOut: string };
};

function readColors(): MapColors {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    Object.entries(mapColorTokens).map(([key, token]) => [key, css.getPropertyValue(token).trim()]),
  ) as MapColors;
}

const SVG = "http://www.w3.org/2000/svg";

/** The map pin icon (stay-icons.tsx PinIcon) as a DOM node for the MapLibre marker. */
function pinSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  const attrs: Record<string, string> = {
    viewBox: "0 0 24 24",
    width: "22",
    height: "22",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.75",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  };
  for (const [name, value] of Object.entries(attrs)) svg.setAttribute(name, value);
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", "M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z");
  const circle = document.createElementNS(SVG, "circle");
  circle.setAttribute("cx", "12");
  circle.setAttribute("cy", "9.5");
  circle.setAttribute("r", "2.5");
  svg.append(path, circle);
  return svg;
}

/**
 * The stay's place on a MapLibre map with one round pin (design "الموقع الذي ستقيم فيه"). Client
 * only and loaded lazily; tiles come from the same-origin /map/tiles proxy.
 */
export default function StayMap({ latitude, longitude, labels }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const map = new maplibregl.Map({
      container: box.current,
      style: mapStyle(window.location.origin, readColors()),
      center: [longitude, latitude],
      zoom: 14,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      cooperativeGestures: true,
    });
    map.touchZoomRotate.disableRotation();
    const rtl = document.documentElement.dir === "rtl";
    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      rtl ? "top-left" : "top-right",
    );
    // The pin: a purple disc with a map pin inside two soft rings.
    const holder = document.createElement("div");
    holder.dataset.stayPin = "true";
    holder.className =
      "flex size-28 items-center justify-center rounded-full bg-primary/10 ring-[1.25rem] ring-primary/5";
    const inner = document.createElement("span");
    inner.className =
      "flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-8 ring-card/70";
    inner.append(pinSvg());
    holder.append(inner);
    new maplibregl.Marker({ element: holder, anchor: "center" })
      .setLngLat([longitude, latitude])
      .addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [latitude, longitude]);

  const control =
    "flex size-10 items-center justify-center text-foreground transition-colors hover:bg-accent hover:text-primary";

  return (
    <div className="relative size-full">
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
      </div>
    </div>
  );
}
