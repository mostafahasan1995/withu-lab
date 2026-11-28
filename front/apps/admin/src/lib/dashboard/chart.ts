import type { SeriesPoint } from "./types";

/**
 * Geometry of the dashboard line chart, kept pure so it can be tested. The chart itself is a
 * plain SVG (components/dashboard/performance-chart.tsx): no chart library, no inline styles
 * (the production CSP blocks style=""), colours from theme classes.
 */

export type ChartBox = {
  width: number;
  height: number;
  /** Room for the y labels (left) and the x labels (bottom). */
  padStart: number;
  padTop: number;
  padEnd: number;
  padBottom: number;
  /** Gap between the y labels and the first point. */
  insetX: number;
};

export const chartBox: ChartBox = {
  width: 640,
  height: 260,
  padStart: 44,
  padTop: 12,
  padEnd: 12,
  padBottom: 32,
  insetX: 14,
};

/** Smallest axis top (1, 2, 4, 6, 8 × 10^n) at or above `value`; a quarter of it is a round step. */
export function niceMax(value: number): number {
  // At least 4, so the ticks of small counts stay whole numbers.
  if (!(value > 4)) return 4;
  const pow = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 4, 6, 8]) {
    const top = step * pow;
    if (top >= value) return top;
  }
  return 10 * pow;
}

/** Five y ticks from 0 to the nice top. */
export function yTicks(max: number): number[] {
  const top = niceMax(max);
  return [0, 1, 2, 3, 4].map((i) => (top / 4) * i);
}

/** Short axis label: 45000 -> "45k", 1500000 -> "1.5m". */
export function shortNumber(value: number): string {
  const trim = (n: number) => String(Math.round(n * 10) / 10);
  if (Math.abs(value) >= 1_000_000) return `${trim(value / 1_000_000)}m`;
  if (Math.abs(value) >= 1000) return `${trim(value / 1000)}k`;
  return trim(value);
}

export type Plotted = {
  ticks: { value: number; y: number; label: string }[];
  xs: { label: string; x: number }[];
  current: { x: number; y: number }[];
  previous: { x: number; y: number }[];
  /** `d` of the current-period line, the previous-period line and the area under the current one. */
  currentPath: string;
  previousPath: string;
  areaPath: string;
};

const round = (n: number) => Math.round(n * 10) / 10;

function linePath(points: { x: number; y: number }[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
}

/** Places the series in the chart box. Time runs left to right in both languages. */
export function plot(points: SeriesPoint[], box: ChartBox = chartBox): Plotted {
  const ticks = yTicks(Math.max(0, ...points.flatMap((p) => [p.current, p.previous])));
  const top = ticks[ticks.length - 1] ?? 1;
  const innerW = box.width - box.padStart - box.padEnd - 2 * box.insetX;
  const innerH = box.height - box.padTop - box.padBottom;
  const bottom = box.padTop + innerH;
  const xAt = (i: number) =>
    round(
      box.padStart +
        box.insetX +
        (points.length > 1 ? (innerW * i) / (points.length - 1) : innerW / 2),
    );
  const yAt = (v: number) => round(bottom - (innerH * Math.max(0, v)) / top);

  const current = points.map((p, i) => ({ x: xAt(i), y: yAt(p.current) }));
  const previous = points.map((p, i) => ({ x: xAt(i), y: yAt(p.previous) }));
  const first = current[0];
  const last = current[current.length - 1];

  return {
    ticks: ticks.map((value) => ({ value, y: yAt(value), label: shortNumber(value) })),
    xs: points.map((p, i) => ({ label: p.label, x: xAt(i) })),
    current,
    previous,
    currentPath: linePath(current),
    previousPath: linePath(previous),
    areaPath:
      first && last ? `${linePath(current)} L${last.x} ${bottom} L${first.x} ${bottom} Z` : "",
  };
}

/** Stroke dash of a progress ring: the filled length and the rest, for a circle of radius `r`. */
export function ringDash(percent: number, r: number): string {
  const circumference = 2 * Math.PI * r;
  const filled = (Math.min(100, Math.max(0, percent)) / 100) * circumference;
  return `${round(filled)} ${round(circumference)}`;
}
