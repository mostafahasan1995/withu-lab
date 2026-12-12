"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";

/** MapLibre is big and needs the browser: its own chunk. */
const StayMap = dynamic(() => import("./stay-map"), {
  ssr: false,
  loading: () => <MapLoading />,
});

function MapLoading() {
  const t = useTranslations("web.stay.map");
  return (
    <div className="flex size-full items-center justify-center bg-muted text-sm text-muted-foreground">
      {t("loading")}
    </div>
  );
}

/** The map of the stay with its "city - district" label. */
export function StayLocation({
  latitude,
  longitude,
  place,
}: {
  latitude: number;
  longitude: number;
  place: string;
}) {
  const t = useTranslations("web.stay.map");
  return (
    <div className="relative mt-6 h-[18rem] overflow-hidden rounded-3xl border border-border bg-muted sm:h-[29rem]">
      <StayMap
        latitude={latitude}
        longitude={longitude}
        labels={{ label: t("label"), zoomIn: t("zoomIn"), zoomOut: t("zoomOut") }}
      />
      {place ? (
        <p
          data-map-place
          className="absolute start-4 top-4 z-10 rounded-xl bg-card px-4 py-2 text-xs font-bold text-foreground shadow-sm sm:start-6 sm:top-6"
        >
          {place}
        </p>
      ) : null}
    </div>
  );
}
