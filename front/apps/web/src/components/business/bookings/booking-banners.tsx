import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { ClockIcon } from "@/components/business/icons";
import { UNPAID_HOURS } from "@/lib/stays/checkout";
import { Countdown } from "./countdown";

/**
 * The state notes of a booking card (design A-12 02 / 03, "حجوزاتي" 00): the amber "waiting for
 * the payment" note with its countdown, and the red note of a request the owner refused.
 */

/** A booking waiting for its payment: what happens, and the time left (`HH : MM : SS`). */
export function PaymentDueBanner({
  seconds,
  title,
  body,
  className,
}: {
  seconds: number;
  title: string;
  body: string;
  className?: string;
}) {
  return (
    <section
      data-banner="payment_due"
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-highlight/30 bg-highlight/10 px-4 py-3",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-bold text-warning">{title}</p>
        <p className="text-xs text-warning">{body}</p>
      </div>
      <p className="flex items-center gap-2 text-sm text-warning">
        <ClockIcon className="size-5 shrink-0" />
        <Countdown seconds={seconds} />
      </p>
    </section>
  );
}

/** A request the owner refused: "ملغي، تم رفض الطلب من المؤجر", with the reason when given. */
export function RefusedBanner({
  reason,
  className,
}: {
  reason: string | null;
  className?: string;
}) {
  const t = useTranslations("web.business.bookings.banner.refused");
  return (
    <section
      data-banner="refused"
      className={cn(
        "flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3",
        className,
      )}
    >
      <p className="text-sm font-bold text-destructive">{t("title")}</p>
      <p className="text-xs text-destructive">{t("body")}</p>
      {reason ? (
        <p className="text-xs text-destructive" data-refusal-reason>
          {t("reason", { reason })}
        </p>
      ) : null}
    </section>
  );
}

/** The owner's notes of a booking: refused, or waiting for its payment (business side). */
export function OwnerBookingBanner({
  booking: b,
}: {
  booking: {
    status: string;
    refused?: boolean;
    refusalReason?: string | null;
    paymentDueIn?: number | null;
  };
}) {
  const t = useTranslations("web.business.bookings.banner.paymentDue");
  if (b.status === "cancel" && b.refused) return <RefusedBanner reason={b.refusalReason ?? null} />;
  if (b.status === "payment_pending" && typeof b.paymentDueIn === "number") {
    return (
      <PaymentDueBanner
        seconds={b.paymentDueIn}
        title={t("title")}
        body={t("body", { hours: UNPAID_HOURS })}
      />
    );
  }
  return null;
}
