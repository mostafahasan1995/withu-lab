"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { payBookingAction, type PayResult } from "@/lib/stays/checkout-actions";
import { POLL_MAX, POLL_MS, type PayChoice, type PayReturn } from "@/lib/stays/checkout";

/**
 * While the provider has not confirmed the payment, the page renders again every few seconds
 * (the server reads the payment and the booking); after a while it says the result will show in
 * My Bookings.
 */
export function PendingRefresh() {
  const t = useTranslations("web.bookingResult.pending");
  const router = useRouter();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (tries >= POLL_MAX) return;
    const timer = window.setTimeout(() => {
      router.refresh();
      setTries((n) => n + 1);
    }, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [router, tries]);
  return tries >= POLL_MAX ? (
    <p role="status" data-pending-slow className="text-center text-sm text-muted-foreground">
      {t("slow")}
    </p>
  ) : (
    <span className="sr-only" role="status" data-polling={tries} />
  );
}

/** "إعادة المحاولة" / "دفع": a new online payment of the booking (same choice), then its page. */
export function RetryPayment({
  reservationId,
  pay,
  label,
  className,
  back = "result",
}: {
  reservationId: string;
  pay: PayChoice;
  label: string;
  className?: string;
  /** Where the provider sends the guest back: the result page, or the My Bookings window. */
  back?: PayReturn;
}) {
  const t = useTranslations("web.bookingResult.failed");
  const te = useTranslations("web.checkout.errors");
  const locale = useLocale();
  const [result, setResult] = useState<PayResult | null>(null);
  const [pending, start] = useTransition();
  const [leaving, setLeaving] = useState(false);
  const failure = result && !result.ok ? result : null;
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        data-retry={pay}
        disabled={pending || leaving}
        aria-busy={pending || leaving}
        onClick={() =>
          start(async () => {
            const sent = await payBookingAction({ locale, reservationId, pay, back });
            setResult(sent);
            if (sent.ok) {
              setLeaving(true);
              window.location.assign(sent.checkoutUrl);
            }
          })
        }
        className={cn(
          "inline-flex h-12 items-center justify-center rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60",
          className,
        )}
      >
        {pending || leaving ? t("working") : label}
      </button>
      {failure ? (
        <p role="alert" data-pay-problem={failure.problem} className="text-sm text-destructive">
          {failure.problem === "backend" && failure.message ? failure.message : te(failure.problem)}
        </p>
      ) : null}
    </div>
  );
}
