"use client";

import { useLocale } from "next-intl";

/**
 * A chat timestamp, formatted on the client in app time (Asia/Riyadh). `clock` shows the time of
 * day (the message bubbles); `list` shows the time today, "أمس" yesterday, else the date (the
 * conversations list). Hydration-safe: the server render may differ by the day boundary.
 */

const TZ = "Asia/Riyadh";

function dayKey(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function ChatTime({ value, mode }: { value: string | null; mode: "clock" | "list" }) {
  const locale = useLocale();
  if (!value) return null;
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) return null;
  const date = new Date(ms);
  const clock = new Intl.DateTimeFormat(locale, {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);

  let label = clock;
  if (mode === "list") {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    if (dayKey(date, locale) === dayKey(now, locale)) {
      label = clock;
    } else if (dayKey(date, locale) === dayKey(yesterday, locale)) {
      label = locale === "ar" ? "أمس" : "Yesterday";
    } else {
      label = new Intl.DateTimeFormat(locale, {
        timeZone: TZ,
        day: "numeric",
        month: "long",
      }).format(date);
    }
  }

  return (
    <time dateTime={value} suppressHydrationWarning className="whitespace-nowrap">
      {label}
    </time>
  );
}
