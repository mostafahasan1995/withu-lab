import { useTranslations } from "next-intl";
import { UNPAID_HOURS, type ResultBooking } from "@/lib/stays/checkout";
import { formatAmount } from "@/lib/stays/format";
import { PayNowButton } from "./pay-now";

/**
 * The guest's payment strip above a booking's page: "ادفع الآن" while it waits for its payment;
 * once confirmed, what was paid and what is left (paid to the host on arrival).
 */
export function MyBookingPayment({ booking: b }: { booking: ResultBooking }) {
  const t = useTranslations("web.userDashboard.bookings");
  if (b.status === "payment_pending" && b.pay) {
    return (
      <section
        data-booking-payment="due"
        className="flex flex-col gap-3 rounded-2xl border border-highlight/30 bg-highlight/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between print:hidden"
      >
        <div className="text-sm">
          <p className="font-bold text-foreground">{t("money.waiting")}</p>
          <p className="mt-1 text-warning">{t("pay.deadline", { hours: UNPAID_HOURS })}</p>
        </div>
        <PayNowButton
          id={b.id}
          code={b.code}
          options={b.pay}
          unit={b.unitCard}
          className="h-11 px-6"
        />
      </section>
    );
  }
  if (b.status !== "accept") return null;
  const remaining = b.price.remaining ?? 0;
  return (
    <section
      data-booking-payment="paid"
      className="flex flex-col gap-3 rounded-2xl border border-border bg-card px-5 py-4"
    >
      <h2 className="text-sm font-bold text-foreground">{t("money.title")}</h2>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div
          className="rounded-xl bg-muted/60 px-4 py-3"
          data-money-of="paid"
          data-amount={b.price.received ?? 0}
        >
          <dt className="text-xs text-muted-foreground">{t("money.paid")}</dt>
          <dd dir="ltr" className="text-lg font-bold text-success">
            {formatAmount(b.price.received ?? 0)} <span className="text-xs">SAR</span>
          </dd>
        </div>
        <div
          className="rounded-xl bg-muted/60 px-4 py-3"
          data-money-of="remaining"
          data-amount={remaining}
        >
          <dt className="text-xs text-muted-foreground">{t("money.remaining")}</dt>
          <dd dir="ltr" className="text-lg font-bold text-primary">
            {formatAmount(remaining)} <span className="text-xs">SAR</span>
          </dd>
        </div>
      </dl>
      {remaining > 0 ? (
        <p className="text-xs text-muted-foreground" data-remaining-note>
          {t("money.remainingNote")}
        </p>
      ) : null}
    </section>
  );
}
