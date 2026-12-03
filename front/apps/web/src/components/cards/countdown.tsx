"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");

/** Days, hours, minutes and seconds left until `target` (never negative). */
export function timeLeft(target: number, now: number) {
  let s = Math.max(0, Math.floor((target - now) / 1000));
  const days = Math.floor(s / 86_400);
  s -= days * 86_400;
  const hours = Math.floor(s / 3600);
  s -= hours * 3600;
  const minutes = Math.floor(s / 60);
  return { days, hours, minutes, seconds: s - minutes * 60 };
}

/**
 * Live countdown pill drawn over a photo. Days sit on the left in both languages, as in the
 * designs. Server and browser clocks differ by a moment, so the numbers skip hydration checks.
 */
export function Countdown({ startsAt }: { startsAt: string }) {
  const t = useTranslations("web.cards");
  const target = Date.parse(startsAt);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const left = timeLeft(target, now);
  const parts = [
    { value: left.days, label: t("days") },
    { value: left.hours, label: t("hoursUnit") },
    { value: left.minutes, label: t("minutes") },
    { value: left.seconds, label: t("seconds") },
  ];

  return (
    <div
      role="timer"
      aria-label={t("startsIn")}
      dir="ltr"
      className="flex items-center gap-2 rounded-full border border-overlay-foreground/30 bg-scrim/35 px-3.5 py-1 text-overlay-foreground backdrop-blur-sm"
    >
      {parts.map((part, i) => (
        <span key={part.label} className="flex items-center gap-2">
          {i > 0 ? (
            <span aria-hidden="true" className="pb-3 text-sm font-bold">
              :
            </span>
          ) : null}
          <span className="flex min-w-6 flex-col items-center leading-none">
            <span suppressHydrationWarning className="text-[0.9375rem] font-bold text-highlight">
              {pad(part.value)}
            </span>
            <span className="mt-1 text-[0.5rem]">{part.label}</span>
          </span>
        </span>
      ))}
    </div>
  );
}
