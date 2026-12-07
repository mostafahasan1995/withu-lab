"use client";

import { useEffect, useState } from "react";
import { appTimeMs, countdown } from "@/lib/business/promo-rows";

/**
 * Time left of a running deal (`HH:MM:SS`), counting down each second; `00:00:00` without a
 * deal or once it is over. The server draws the first value (`now`), the browser ticks it on.
 */
export function DealTimer({ expireAt, now }: { expireAt: string | null; now: number }) {
  const end = appTimeMs(expireAt);
  const [current, setCurrent] = useState(now);
  useEffect(() => {
    if (end === null) return;
    const timer = window.setInterval(() => setCurrent(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [end]);
  const left = countdown(end, current);
  return (
    <span
      dir="ltr"
      className="font-medium tabular-nums text-foreground"
      data-deal-timer={left === "00:00:00" ? "over" : "running"}
    >
      <time dateTime={expireAt ?? undefined}>{left}</time>
    </span>
  );
}
