"use client";

import dynamic from "next/dynamic";

const LocationMap = dynamic(() => import("./location-map"), {
  ssr: false,
  loading: () => <div className="h-40 w-full animate-pulse rounded-lg bg-muted" />,
});

/** The lazily loaded map of the property (MapLibre is big: only loaded when a card opens). */
export function LocationBlock(props: { lat: number; lng: number; label: string; enlarge: string }) {
  return (
    <div className="h-40 w-full" data-map="true">
      <LocationMap {...props} />
    </div>
  );
}
