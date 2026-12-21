"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { chartBox, plot } from "@/lib/dashboard/chart";
import { formatNumber } from "@/lib/dashboard/format";
import type { Metric, Performance } from "@/lib/dashboard/types";
import { Panel, PanelHeader } from "./panel";

const METRICS: Metric[] = ["revenue", "bookings"];

/**
 * "Business performance": current vs previous period as two lines, with revenue / bookings tabs.
 * Hand-drawn SVG (see lib/dashboard/chart.ts): no chart library, no inline styles, and the colours
 * are theme classes, so the production CSP and the theme tokens both hold.
 */
export function PerformanceCard({ performance }: { performance: Performance }) {
  const t = useTranslations("admin.dashboard");
  const [metric, setMetric] = useState<Metric>("revenue");
  const id = useId();
  const gradient = `${id}-area`;
  const series = performance[metric];
  const chart = plot(series.points);
  const bottom = chartBox.height - chartBox.padBottom;

  return (
    <Panel aria-labelledby={`${id}-title`} className="flex flex-col gap-5 pb-0 lg:pb-0">
      <PanelHeader
        id={`${id}-title`}
        title={t("performance.title")}
        subtitle={t("performance.subtitle")}
        action={
          <div
            role="tablist"
            aria-label={t("performance.tabs")}
            className="tab-bar tab-bar-segment flex shrink-0 rounded-lg border border-border bg-muted p-1"
          >
            {METRICS.map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={metric === m}
                onClick={() => setMetric(m)}
                className={cn(
                  "h-8 rounded-md px-3 text-xs font-bold",
                  // The raised card behind the selected tab comes from .tab-bar-segment.
                  metric === m ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(`performance.${m}`)}
              </button>
            ))}
          </div>
        }
      />

      <ul className="flex flex-wrap items-center gap-5 text-xs text-muted-foreground">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
          {t(`performance.current.${metric}`)}
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2 rounded-full bg-highlight" />
          {t("performance.previous")}
        </li>
      </ul>

      {/* Re-mounted per tab (key), so the new chart fades in. */}
      <svg
        key={metric}
        viewBox={`0 0 ${chartBox.width} ${chartBox.height}`}
        role="img"
        aria-label={t("performance.chartLabel", { metric: t(`performance.${metric}`) })}
        className="tab-panel h-auto w-full overflow-visible"
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopOpacity={0.18} className="[stop-color:var(--primary)]" />
            <stop offset="100%" stopOpacity={0} className="[stop-color:var(--primary)]" />
          </linearGradient>
        </defs>
        {chart.ticks.map((tick) => (
          <g key={tick.value}>
            <line
              x1={chartBox.padStart}
              x2={chartBox.width - chartBox.padEnd}
              y1={tick.y}
              y2={tick.y}
              className="stroke-border"
              strokeDasharray={tick.value === 0 ? undefined : "3 4"}
            />
            <text
              x={chartBox.padStart - 10}
              y={tick.y}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-muted-foreground text-[11px]"
            >
              {tick.label}
            </text>
          </g>
        ))}
        {chart.xs.map((x) => (
          <text
            key={x.label}
            x={x.x}
            y={bottom + 20}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            {x.label}
          </text>
        ))}
        <path d={chart.areaPath} fill={`url(#${gradient})`} />
        <path
          d={chart.previousPath}
          fill="none"
          strokeWidth={2}
          strokeDasharray="6 5"
          strokeLinecap="round"
          className="stroke-highlight"
          data-series="previous"
        />
        <path
          d={chart.currentPath}
          fill="none"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="stroke-primary"
          data-series="current"
        />
        {chart.current.map((p) => (
          <circle
            key={p.x}
            cx={p.x}
            cy={p.y}
            r={3.5}
            strokeWidth={2}
            className="fill-card stroke-primary"
          />
        ))}
      </svg>

      <p className="-mx-5 border-t border-border px-5 py-4 text-end text-sm font-bold text-foreground lg:-mx-6 lg:px-6">
        {formatNumber(series.total)}
        {metric === "revenue" ? ` ${t("currency")}` : ""}
      </p>
    </Panel>
  );
}
