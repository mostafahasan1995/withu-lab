import { cn } from "@withu/ui";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CheckIcon, CloseIcon } from "@/components/site/icons";
import { ContactHost } from "@/components/stay/stay-dialogs";
import { ClockIcon } from "@/components/stay/stay-icons";
import { Link } from "@/i18n/navigation";
import { accountRoutes, myBookingHref } from "@/lib/account/routes";
import {
  UNPAID_HOURS,
  type FailureReason,
  type PayChoice,
  type PayReturn,
  type ResultBooking,
  type ResultState,
} from "@/lib/stays/checkout";
import { formatAmount, formatHour } from "@/lib/stays/format";
import { PendingRefresh, RetryPayment } from "./result-actions";

/** What the page says: the request was sent, or where the payment stands. */
export type ResultView = "requested" | ResultState;

const tone: Record<ResultView, { tile: string; badge: string; dot: string }> = {
  requested: { tile: "bg-accent text-primary", badge: "bg-accent text-primary", dot: "bg-primary" },
  pending: {
    tile: "bg-highlight/15 text-warning",
    badge: "bg-highlight/15 text-warning",
    dot: "bg-warning",
  },
  success: {
    tile: "bg-success/10 text-success",
    badge: "bg-success/10 text-success",
    dot: "bg-success",
  },
  failed: {
    tile: "bg-destructive/10 text-destructive",
    badge: "bg-destructive/10 text-destructive",
    dot: "bg-destructive",
  },
  cancelled: {
    tile: "bg-destructive/10 text-destructive",
    badge: "bg-destructive/10 text-destructive",
    dot: "bg-destructive",
  },
};

const secondary =
  "inline-flex h-12 items-center justify-center rounded-xl border-0 bg-accent px-6 text-sm font-bold text-primary hover:bg-accent-strong/40";
const primary =
  "inline-flex h-12 items-center justify-center rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90";

/** `2026-12-12 15:00:00` -> `12 ديسمبر 2026` / `December 12, 2026`. */
function longDay(value: string | null, locale: string): string {
  if (!value) return "-";
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : "en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** `12 - 15 ديسمبر 2026`. */
function rangeOf(from: string | null, to: string | null, locale: string): string {
  if (!from || !to) return "-";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : "en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).formatRange(
    new Date(`${from.slice(0, 10)}T00:00:00Z`),
    new Date(`${to.slice(0, 10)}T00:00:00Z`),
  );
}

const hourOf = (value: string | null) => (value ? Number(value.slice(11, 13)) : 0);

/**
 * The "request sent" page and the payment result pages (designs "booking request" 2 and
 * "payment" pending / success / failed): booking number and a link to its details, the state with
 * its icon, text and badge, the unit and its dates, the amounts paid and left (success), a notice,
 * and the way on (My Bookings, message the host, try the payment again).
 */
export function BookingResult({
  view,
  booking: b,
  retry,
  reason,
  back = "result",
  headingId,
}: {
  view: ResultView;
  booking: ResultBooking;
  /** The choice "إعادة المحاولة" pays again with (failed payments). */
  retry: PayChoice;
  reason: FailureReason | null;
  /** Where a retry comes back: this page, or the My Bookings window. */
  back?: PayReturn;
  /** Id of the title (the window is labelled by it). */
  headingId?: string;
}) {
  const t = useTranslations("web.bookingResult");
  const locale = useLocale();
  const hourly = b.rentType === "hour";
  const colors = tone[view];
  const icon: Record<ResultView, ReactNode> = {
    requested: <ClockIcon className="size-7" />,
    pending: (
      <span
        aria-hidden="true"
        className="size-7 animate-spin rounded-full border-[3px] border-current border-t-transparent"
      />
    ),
    success: <CheckIcon className="size-7" />,
    failed: <CloseIcon className="size-7" />,
    cancelled: <CloseIcon className="size-7" />,
  };
  const days = b.stay?.count ?? b.duration?.count ?? 0;

  return (
    <article
      data-result={view}
      data-booking={b.id}
      className="mx-auto w-full max-w-[51.5rem] overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-5 sm:px-7">
        <p className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("number")}</span>
          <span className="font-bold text-foreground" dir="ltr" data-booking-code>
            {b.code}
          </span>
        </p>
        <Link
          href={myBookingHref(b.id)}
          className="rounded-full bg-accent px-3 py-1.5 text-xs font-bold text-primary hover:bg-accent-strong/40"
          data-booking-details
        >
          {t("details")}
        </Link>
      </header>

      <div className="flex flex-col gap-6 px-5 py-8 sm:px-7">
        <div className="flex flex-col items-center gap-4 text-center">
          <span
            className={cn("flex size-16 items-center justify-center rounded-full", colors.tile)}
            data-result-icon={view}
          >
            {icon[view]}
          </span>
          <h1 id={headingId} className="text-2xl font-bold text-foreground sm:text-3xl">
            {t(`${view}.title`)}
          </h1>
          <p className="max-w-[26rem] text-sm leading-7 text-muted-foreground">
            {t(`${view}.body`)}
          </p>
          {view === "failed" && reason ? (
            <p className="text-sm text-destructive" data-failure-reason={reason}>
              {t("failed.reason", { reason: t(`failed.reasons.${reason}`) })}
            </p>
          ) : null}
          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold",
              colors.badge,
            )}
            data-result-badge
          >
            <span aria-hidden="true" className={cn("size-1.5 rounded-full", colors.dot)} />
            {t(`${view}.badge`)}
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <section className="flex items-center gap-4 rounded-2xl border border-border p-4">
            {b.photo ? (
              <span className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                <Image
                  src={b.photo}
                  alt=""
                  fill
                  sizes="5rem"
                  className="absolute inset-0 size-full object-cover"
                />
              </span>
            ) : null}
            <div className="min-w-0">
              <p className="font-bold text-foreground" data-result-unit>
                {b.unit}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {hourly ? longDay(b.checkIn, locale) : rangeOf(b.checkIn, b.checkOut, locale)}
              </p>
            </div>
          </section>
          <dl className="flex flex-col gap-2 rounded-2xl border border-border p-4 text-sm">
            {hourly ? (
              <>
                <Line label={t("day")}>{longDay(b.checkIn, locale)}</Line>
                <Line label={t("from")}>{formatHour(hourOf(b.checkIn), locale)}</Line>
                <Line label={t("to")}>
                  {formatHour(b.checkOut ? hourOf(b.checkOut) || 24 : 0, locale)}
                </Line>
                <Line label={t("hoursCount")}>{t("hoursValue", { count: days })}</Line>
              </>
            ) : (
              <>
                <Line label={t("arrival")}>{longDay(b.checkIn, locale)}</Line>
                <Line label={t("departure")}>{longDay(b.checkOut, locale)}</Line>
                <Line label={t("nights")}>{t("nightsValue", { count: days })}</Line>
              </>
            )}
          </dl>
        </div>

        {view === "success" ? (
          <section className="rounded-2xl border border-border p-4" data-result-amounts>
            <h2 className="text-sm font-bold text-foreground">{t("success.amounts")}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Amount
                label={t("success.paid")}
                value={b.price.received}
                name="paid"
                tone="text-success"
              />
              <Amount
                label={t("success.remaining")}
                value={b.price.remaining}
                name="remaining"
                tone="text-primary"
              />
            </div>
            {(b.price.remaining ?? 0) > 0 ? (
              <p className="mt-3 text-xs text-muted-foreground" data-remaining-note>
                {t("success.remainingNote")}
              </p>
            ) : null}
          </section>
        ) : null}

        {view !== "cancelled" ? (
          <p
            className="flex items-start gap-3 rounded-2xl border border-highlight/30 bg-highlight/10 px-4 py-4 text-sm leading-6 text-warning"
            data-result-notice
          >
            <span
              aria-hidden="true"
              className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-current text-xs font-bold"
            >
              !
            </span>
            <span>
              {view === "failed"
                ? t.rich("failed.notice", {
                    hours: UNPAID_HOURS,
                    b: (chunks) => <strong className="font-bold">{chunks}</strong>,
                  })
                : t(`${view}.notice`)}
            </span>
          </p>
        ) : null}

        {view === "pending" ? <PendingRefresh /> : null}

        <div className="flex flex-wrap items-center gap-3">
          {view === "failed" ? (
            <RetryPayment reservationId={b.id} pay={retry} label={t("failed.retry")} back={back} />
          ) : (
            <Link href={accountRoutes.bookings} className={primary} data-my-bookings>
              {view === "requested" ? t("requested.follow") : t("myBookings")}
            </Link>
          )}
          {view !== "pending" && b.unitId ? (
            <ContactHost
              unitId={b.unitId}
              hostName={b.hostName}
              loginHref={null}
              mode={hourly ? "hour" : "day"}
              label={t("contact")}
              className={secondary}
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-bold text-foreground">{children}</dd>
    </div>
  );
}

function Amount({
  label,
  value,
  name,
  tone: color,
}: {
  label: string;
  value: number | null;
  name: string;
  tone: string;
}) {
  return (
    <div
      className="flex flex-col gap-1 rounded-xl bg-muted/60 px-4 py-3"
      data-amount-of={name}
      data-amount={value ?? 0}
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      <span dir="ltr" className={cn("text-xl font-bold", color)}>
        {formatAmount(value ?? 0)} <span className="text-sm">SAR</span>
      </span>
    </div>
  );
}
