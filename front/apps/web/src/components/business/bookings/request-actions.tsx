"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import {
  acceptBookingAction,
  refuseBookingAction,
  type ActionResult,
} from "@/lib/business/bookings-actions";
import { money } from "@/lib/business/format";
import { REFUSAL_REASON_MAX, refuseProblemOf, type RequestSummary } from "@/lib/business/requests";
import { UNPAID_HOURS } from "@/lib/stays/checkout";
import { CheckIcon, XIcon } from "./booking-icons";

type Kind = "accept" | "refuse";

/** A day of the stay `YYYY-MM-DD` (the time too for hourly bookings). */
const stayTime = (value: string | null, hourly: boolean) =>
  !value ? "-" : hourly ? value.slice(0, 16) : value.slice(0, 10);

/**
 * "قبول" and "رفض" of a request that waits for the owner (design A-12 01). Each asks first: accept
 * in a confirmation, refuse in the designed dialog (04) with an optional reason; then the page is
 * read again (the card shows "بانتظار الدفع" with its countdown, or "ملغي").
 */
export function RequestActions({
  booking,
  className,
}: {
  booking: RequestSummary;
  className?: string;
}) {
  const t = useTranslations("web.business.bookings.request");
  const [open, setOpen] = useState<Kind | null>(null);
  return (
    <div className={cn("flex items-center gap-2", className)} data-request-actions={booking.id}>
      <button
        type="button"
        onClick={() => setOpen("accept")}
        data-request-action="accept"
        aria-label={t("acceptLabel", { code: booking.code })}
        className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("accept")}
        <CheckIcon className="size-4" />
      </button>
      <button
        type="button"
        onClick={() => setOpen("refuse")}
        data-request-action="refuse"
        aria-label={t("refuseLabel", { code: booking.code })}
        className="inline-flex h-9 items-center gap-2 rounded-lg bg-destructive/10 px-4 text-sm font-bold text-destructive hover:bg-destructive/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("refuse")}
        <XIcon className="size-4" />
      </button>
      {open ? <RequestDialog kind={open} booking={booking} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

/** The booking as the dialogs show it: guest, number and dates, and the amount. */
function RequestCard({ booking: b }: { booking: RequestSummary }) {
  const currency = useTranslations("web.business")("currencyShort");
  const hourly = b.hourly === true;
  const from = stayTime(b.checkIn, hourly);
  const to = b.checkOut ? stayTime(b.checkOut, hourly) : null;
  return (
    <div
      className="flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3"
      data-request-card={b.id}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <p className="truncate font-bold text-foreground">{b.guest}</p>
        <p className="text-xs text-muted-foreground" dir="ltr">
          #{b.code}
        </p>
        <p className="text-xs text-muted-foreground" dir="ltr">
          {to ? `${from} – ${to}` : from}
        </p>
      </div>
      <p className="shrink-0 text-sm font-bold text-foreground" dir="ltr">
        {money(b.amount, currency)}
      </p>
    </div>
  );
}

/**
 * The confirmation of an accept, or the refuse dialog ("إلغاء الحجز", design 04) with an optional
 * reason. Shows the backend's refusal (accept: in the page's language) and stays open on errors.
 */
export function RequestDialog({
  kind,
  booking,
  onClose,
}: {
  kind: Kind;
  booking: RequestSummary;
  onClose: () => void;
}) {
  const t = useTranslations("web.business.bookings.request");
  const errors = useTranslations("web.business.bookings.errors");
  const locale = useLocale();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const run = () =>
    start(async () => {
      const answer =
        kind === "accept"
          ? await acceptBookingAction(locale, booking.id)
          : await refuseBookingAction(locale, booking.id, reason);
      setResult(answer);
      if (answer.ok) {
        dialog.current?.close();
        router.refresh();
      }
    });

  const failure = result && !result.ok ? result : null;
  const problem = failure && kind === "refuse" ? refuseProblemOf(failure.message) : null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-request-dialog={kind}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-2xl border border-border bg-card p-0 text-start text-card-foreground shadow-xl backdrop:bg-scrim/40"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-6 py-4">
        <h2 id={titleId} className="text-lg font-bold text-foreground">
          {t(`${kind}Title`)}
        </h2>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label={t("close")}
          className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent"
        >
          <XIcon className="size-4" />
        </button>
      </div>
      <div className="flex flex-col gap-4 px-6 py-5">
        <p className="text-sm text-muted-foreground">{t(`${kind}Body`, { hours: UNPAID_HOURS })}</p>
        <RequestCard booking={booking} />
        {kind === "refuse" ? (
          <div className="flex flex-col gap-2">
            <label htmlFor={reasonId} className="text-sm font-medium text-foreground">
              {t("reason")}
            </label>
            <textarea
              id={reasonId}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={REFUSAL_REASON_MAX}
              rows={3}
              placeholder={t("reasonPlaceholder")}
              data-refusal-reason-input
              className="w-full resize-y rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        ) : null}
        {failure ? (
          <p
            role="alert"
            className="text-sm font-medium text-destructive"
            data-error={failure.error}
          >
            {problem ? t(`problems.${problem}`) : (failure.message ?? errors(failure.error))}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={run}
            disabled={pending}
            aria-busy={pending}
            data-request-confirm={kind}
            className={cn(
              "h-11 min-w-36 rounded-lg px-5 text-sm font-bold disabled:opacity-60",
              kind === "accept"
                ? "bg-primary text-primary-foreground hover:bg-primary/90"
                : "bg-destructive text-destructive-foreground hover:bg-destructive/90",
            )}
          >
            {pending ? t("working") : t(`${kind}Confirm`)}
          </button>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="h-11 min-w-36 rounded-lg border border-border px-5 text-sm font-bold text-muted-foreground hover:bg-accent"
          >
            {t("back")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
