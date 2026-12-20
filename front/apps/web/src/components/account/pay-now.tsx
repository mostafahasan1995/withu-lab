"use client";

import { cn } from "@withu/ui";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { CardIcon } from "@/components/business/bookings/booking-icons";
import { MapPinIcon, PencilIcon } from "@/components/business/icons";
import { PayChoiceList } from "@/components/checkout/pay-choice";
import { CloseIcon, StarIcon } from "@/components/site/icons";
import type { PayOptions, PayUnit } from "@/lib/account/bookings";
import { payBookingAction, type PayResult } from "@/lib/stays/checkout-actions";
import type { PayChoice } from "@/lib/stays/checkout";
import { formatRating } from "@/lib/stays/format";

/**
 * "ادفع الآن" of a booking that waits for its payment (an accepted request, or an instant booking
 * not paid yet), on its card in My Bookings and on its page: the window "اتمام الدفع" (design
 * "حجوزاتي" 02) with the unit's summary and the checkout's payment choice (the deposit only when
 * the unit has one, and what is left for later), then the provider's page. The provider sends the
 * guest back to My Bookings, which shows the result in a window.
 */
export function PayNowButton({
  id,
  code,
  options,
  unit = null,
  className,
}: {
  id: string;
  code: string;
  options: PayOptions;
  unit?: PayUnit | null;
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
          "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold whitespace-nowrap text-primary-foreground hover:bg-primary/90",
          className,
        )}
      >
        {t("payNow")}
        <CardIcon className="size-4" />
      </button>
      {open ? (
        <PayWindow id={id} options={options} unit={unit} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function UnitSummary({ unit }: { unit: PayUnit }) {
  const t = useTranslations("web.userDashboard.bookings.pay");
  return (
    <section
      className="flex flex-col gap-4 rounded-2xl border border-border p-5"
      data-pay-unit
      aria-label={t("unit")}
    >
      <h3 className="text-base font-bold text-foreground">{t("unit")}</h3>
      <div className="flex items-center gap-4">
        {unit.photo ? (
          <span className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
            <Image
              src={unit.photo}
              alt=""
              fill
              sizes="5rem"
              className="absolute inset-0 size-full object-cover"
            />
          </span>
        ) : null}
        <div className="flex min-w-0 flex-col gap-1">
          <p className="truncate text-base font-bold text-foreground" data-pay-unit-title>
            {unit.title}
          </p>
          {unit.place ? (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <MapPinIcon className="size-4 shrink-0" />
              {unit.place}
            </p>
          ) : null}
          {unit.rating !== null ? (
            <p className="flex items-center gap-1 text-sm font-bold text-primary">
              <StarIcon className="size-4 text-highlight" />
              <span dir="ltr">{formatRating(unit.rating)}</span>
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function PayWindow({
  id,
  options,
  unit,
  onClose,
}: {
  id: string;
  options: PayOptions;
  unit: PayUnit | null;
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
      className="m-auto w-[calc(100%-2rem)] max-w-[43rem] rounded-2xl border border-border bg-card p-0 text-start text-card-foreground shadow-xl backdrop:bg-scrim/40"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-accent text-primary">
            <PencilIcon className="size-5" />
          </span>
          <div className="flex flex-col gap-0.5">
            <h2 id={titleId} className="text-lg font-bold text-foreground">
              {t("title")}
            </h2>
            <p className="text-xs text-muted-foreground">{t("body")}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label={t("close")}
          className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
        >
          <CloseIcon className="size-4" />
        </button>
      </div>
      <div className="flex flex-col gap-5 px-5 py-5 sm:px-6">
        {unit ? <UnitSummary unit={unit} /> : null}
        <PayChoiceList
          value={pay}
          onChange={setPay}
          deposit={options.deposit}
          total={options.total}
          balance={options.balance}
          disabled={busy}
        />
        {failure ? (
          <p role="alert" data-pay-problem={failure.problem} className="text-sm text-destructive">
            {failure.problem === "backend" && failure.message
              ? failure.message
              : te(failure.problem)}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="button"
          data-pay-submit
          disabled={busy}
          aria-busy={busy}
          onClick={() =>
            start(async () => {
              const sent = await payBookingAction({
                locale,
                reservationId: id,
                pay,
                back: "bookings",
              });
              setResult(sent);
              if (sent.ok) {
                setLeaving(true);
                window.location.assign(sent.checkoutUrl);
              }
            })
          }
          className="h-11 min-w-40 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          {busy ? t("working") : t("submit")}
        </button>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="h-11 rounded-lg border border-border bg-muted/60 px-5 text-sm font-bold text-foreground hover:bg-accent"
        >
          {t("cancel")}
        </button>
      </div>
    </dialog>
  );
}
