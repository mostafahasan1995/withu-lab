"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { PayChoiceList } from "@/components/checkout/pay-choice";
import { CloseIcon } from "@/components/site/icons";
import type { PayOptions } from "@/lib/account/bookings";
import { payBookingAction, type PayResult } from "@/lib/stays/checkout-actions";
import { UNPAID_HOURS, type PayChoice } from "@/lib/stays/checkout";

/**
 * "ادفع الآن" of a booking that waits for its payment (an accepted request, or an instant booking
 * not paid yet), on its card in My Bookings and on its page: the checkout's payment choice in a
 * dialog (the deposit only when the unit has one), then the provider's page; it comes back to the
 * payment result page.
 */
export function PayNowButton({
  id,
  code,
  options,
  className,
}: {
  id: string;
  code: string;
  options: PayOptions;
  className?: string;
}) {
  const t = useTranslations("web.userDashboard.bookings");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-pay-now={id}
        aria-label={t("pay.label", { code })}
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-bold whitespace-nowrap text-primary-foreground hover:bg-primary/90",
          className,
        )}
      >
        {t("payNow")}
      </button>
      {open ? <PayDialog id={id} options={options} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PayDialog({
  id,
  options,
  onClose,
}: {
  id: string;
  options: PayOptions;
  onClose: () => void;
}) {
  const t = useTranslations("web.userDashboard.bookings.pay");
  const te = useTranslations("web.checkout.errors");
  const locale = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [pay, setPay] = useState<PayChoice>(options.deposit !== null ? "deposit" : "full");
  const [result, setResult] = useState<PayResult | null>(null);
  const [pending, start] = useTransition();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  const failure = result && !result.ok ? result : null;
  const busy = pending || leaving;
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-dialog="pay-now"
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-start text-card-foreground shadow-xl backdrop:bg-scrim/40"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label={t("close")}
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
        >
          <CloseIcon className="size-4" />
        </button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{t("body")}</p>
      <div className="mt-5">
        <PayChoiceList
          value={pay}
          onChange={setPay}
          deposit={options.deposit}
          total={options.total}
          balance={options.balance}
          disabled={busy}
        />
      </div>
      <p className="mt-4 text-xs text-warning">{t("deadline", { hours: UNPAID_HOURS })}</p>
      {failure ? (
        <p
          role="alert"
          data-pay-problem={failure.problem}
          className="mt-3 text-sm text-destructive"
        >
          {failure.problem === "backend" && failure.message ? failure.message : te(failure.problem)}
        </p>
      ) : null}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button
          type="button"
          data-pay-submit
          disabled={busy}
          aria-busy={busy}
          onClick={() =>
            start(async () => {
              const sent = await payBookingAction({ locale, reservationId: id, pay });
              setResult(sent);
              if (sent.ok) {
                setLeaving(true);
                window.location.assign(sent.checkoutUrl);
              }
            })
          }
          className="h-11 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          {busy ? t("working") : t("submit")}
        </button>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="h-11 rounded-lg border border-border px-5 text-sm font-bold text-foreground hover:bg-accent"
        >
          {t("cancel")}
        </button>
      </div>
    </dialog>
  );
}
