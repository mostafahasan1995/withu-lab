import { useTranslations } from "next-intl";
import { MoreIcon } from "@/components/icons";
import { ringDash } from "@/lib/dashboard/chart";
import type { Occupancy } from "@/lib/dashboard/types";
import { Panel, PanelHeader } from "./panel";

const RING_R = 42;

const bars = [
  { key: "confirmed", fill: "fill-primary" },
  { key: "awaiting", fill: "fill-highlight" },
  { key: "cancelled", fill: "fill-muted-foreground" },
] as const;

/**
 * Progress bar as SVG: its width is an SVG attribute, not style="" (blocked by the CSP).
 * Flipped in RTL so it fills from the start side.
 */
function Bar({ percent, fill }: { percent: number; fill: string }) {
  const width = `${Math.min(100, Math.max(0, percent))}%`;
  return (
    <svg aria-hidden="true" className="h-1.5 w-full rtl:-scale-x-100" preserveAspectRatio="none">
      <rect width="100%" height="100%" rx="3" className="fill-muted" />
      <rect width={width} height="100%" rx="3" className={fill} />
    </svg>
  );
}

/** "Occupancy summary": occupancy ring and the share of bookings per status. */
export function OccupancyCard({ occupancy }: { occupancy: Occupancy }) {
  const t = useTranslations("admin.dashboard.occupancy");
  return (
    <Panel aria-labelledby="occupancy-title" className="flex flex-col gap-6">
      <PanelHeader
        id="occupancy-title"
        title={t("title")}
        subtitle={t("subtitle")}
        action={
          <button
            type="button"
            aria-label={t("more")}
            className="flex size-8 items-center justify-center rounded-md text-foreground hover:bg-accent"
          >
            <MoreIcon className="size-5" />
          </button>
        }
      />

      <div className="flex items-center gap-5">
        <div className="relative size-28 shrink-0">
          <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r={RING_R}
              strokeWidth={9}
              fill="none"
              className="stroke-muted"
            />
            <circle
              cx="50"
              cy="50"
              r={RING_R}
              strokeWidth={9}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={ringDash(occupancy.rate, RING_R)}
              className="stroke-primary"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-extrabold text-foreground" dir="ltr">
              {occupancy.rate}
              <span className="text-sm">%</span>
            </span>
            <span className="text-[0.625rem] text-muted-foreground">{t("rate")}</span>
          </div>
        </div>
        <div className="min-w-0">
          <p className="font-bold text-foreground">{t("headline")}</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("body")}</p>
        </div>
      </div>

      <ul className="flex flex-col gap-5 border-t border-border pt-5">
        {bars.map(({ key, fill }) => (
          <li key={key} className="flex flex-col gap-2" data-bar={key}>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t(key)}</span>
              <span className="font-bold text-foreground" dir="ltr">
                {occupancy[key]}%
              </span>
            </div>
            <Bar percent={occupancy[key]} fill={fill} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
