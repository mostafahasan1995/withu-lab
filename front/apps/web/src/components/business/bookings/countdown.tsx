"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { countdownParts } from "@/lib/business/format";

/**
 * Time left to pay a booking that waits for its payment, `HH : MM : SS` (designs A-12 03 and
 * "حجوزاتي" 00). It counts down from the seconds the server gave (`payment_due_in`), so it follows
 * the server's clock, not the device's. When it reaches zero the page is read again once (the
 * backend cancels unpaid bookings every 15 minutes).
 */
export function Countdown({ seconds, className }: { seconds: number; className?: string }) {
  const t = useTranslations("web.business.bookings.countdown");
  const router = useRouter();
  const [left, setLeft] = useState(Math.max(0, seconds));

  useEffect(() => {
    const deadline = Date.now() + Math.max(0, seconds) * 1000;
    let ended = seconds <= 0;
    // A new reading of the server (the page was read again) takes over at the next tick.
    const timer = window.setInterval(() => {
      const now = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setLeft(now);
      if (now === 0 && !ended) {
        ended = true;
        router.refresh();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [seconds, router]);

  const { hours, minutes, secs } = countdownParts(left);
  return (
    <span
      role="timer"
      aria-label={t("label", { hours, minutes, seconds: secs })}
      data-countdown={left}
      dir="ltr"
      className={cn("font-bold tabular-nums", className)}
    >
      {`${hours} : ${minutes} : ${secs}`}
    </span>
  );
}
