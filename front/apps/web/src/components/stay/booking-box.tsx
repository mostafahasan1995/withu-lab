"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { RangeCalendar } from "@/components/search/range-calendar";
import {
  ArrowForwardIcon,
  CloseIcon,
  MinusIcon,
  PlusIcon,
  StarIcon,
} from "@/components/site/icons";
import { loginHref } from "@/lib/login-routes";
import { formatAmount, formatDate, formatHour, formatRating } from "@/lib/stays/format";
import { quoteStayAction, type QuoteResult } from "@/lib/stays/stay-actions";
import {
  checkoutHref,
  dayDisabled,
  endHours,
  HOURS,
  modesOf,
  nightsOf,
  periodOf,
  takenHours,
  type BookingChoice,
  type RentMode,
  type StayCalendar,
  type StayDetails,
  type StayQuote,
} from "@/lib/stays/stay-details";

const QUOTE_DELAY_MS = 350;

type Props = {
  stay: Pick<
    StayDetails,
    | "id"
    | "nightPrice"
    | "hourPrice"
    | "instant"
    | "capacity"
    | "minStay"
    | "maxStay"
    | "services"
    | "rating"
  >;
  calendar: StayCalendar;
  /** An ordinary user is signed in ("حجز" opens the checkout; else the user sign-in first). */
  signedIn: boolean;
  /** Today in app time (Asia/Riyadh), `YYYY-MM-DD`, and its current hour. */
  today: string;
  hourNow: number;
  className?: string;
};

const stepButton =
  "flex size-[1.875rem] items-center justify-center rounded-lg border border-input bg-card text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40";

/**
 * The booking box (sticky beside the details on wide screens, in the page flow on phones): price,
 * rating, day / hour toggle (only when the unit has both prices), dates or a day with its start and
 * end hours (booked and blocked days or hours cannot be picked), adults and children (at most the
 * unit's guests), optional services, then the live quote of the backend (asked again on every
 * change) and "حجز" ("طلب حجز" for a unit that accepts requests) to the checkout page.
 */
export function BookingBox({ stay, calendar, signedIn, today, hourNow, className }: Props) {
  const t = useTranslations("web.stay.box");
  const locale = useLocale();
  const id = useId();
  const modes = modesOf(stay);
  const [mode, setMode] = useState<RentMode>(modes[0] ?? "day");
  const [range, setRange] = useState<{ start: string | null; end: string | null }>({
    start: null,
    end: null,
  });
  const [startHour, setStartHour] = useState<number | null>(null);
  const [endHour, setEndHour] = useState<number | null>(null);
  const [adults, setAdults] = useState(0);
  const [children, setChildren] = useState(0);
  const [services, setServices] = useState<string[]>([]);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  /** The last quote answer and the choice it is for (`quoteKey`). */
  const [answer, setAnswer] = useState<{ key: string; result: QuoteResult } | null>(null);
  const [quoting, startQuote] = useTransition();
  const asked = useRef(0);
  const datesRef = useRef<HTMLDivElement>(null);

  const optional = stay.services.filter((s) => !s.required);
  const price = mode === "day" ? stay.nightPrice : stay.hourPrice;
  const choice: BookingChoice = {
    mode,
    from: range.start,
    to: mode === "day" ? range.end : null,
    startHour: mode === "hour" ? startHour : null,
    endHour: mode === "hour" ? endHour : null,
    adults,
    children,
    services,
  };
  const period = periodOf(choice);
  const nights = mode === "day" && range.start && range.end ? nightsOf(range.start, range.end) : 0;
  const stayProblem =
    nights && stay.minStay > 0 && nights < stay.minStay
      ? t("minStay", { count: stay.minStay })
      : nights && stay.maxStay > 0 && nights > stay.maxStay
        ? t("maxStay", { count: stay.maxStay })
        : null;
  const quoteKey =
    period && !stayProblem
      ? JSON.stringify([mode, period.from, period.to, adults, children, [...services].sort()])
      : null;

  // The quote of the backend for the current choice, asked again on every change.
  useEffect(() => {
    if (!quoteKey || !period) return;
    const ask = ++asked.current;
    const timer = window.setTimeout(() => {
      startQuote(async () => {
        const result = await quoteStayAction({
          locale,
          unitId: stay.id,
          mode,
          from: period.from,
          to: period.to,
          adults,
          children,
          services,
        });
        if (ask === asked.current) setAnswer({ key: quoteKey, result });
      });
    }, QUOTE_DELAY_MS);
    return () => window.clearTimeout(timer);
    // `quoteKey` stands for the whole choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteKey]);

  // Close the calendar on a click outside it or on Escape.
  useEffect(() => {
    if (!calendarOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (!datesRef.current?.contains(e.target as Node)) setCalendarOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCalendarOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [calendarOpen]);

  const isDisabled = (day: string) =>
    mode === "day" ? dayDisabled(calendar, day, range) : calendar.closed.includes(day);

  const taken = useMemo(
    () => (mode === "hour" && range.start ? takenHours(calendar, range.start) : new Set<string>()),
    [calendar, mode, range.start],
  );
  /** Hours already gone today (the current hour included). */
  const pastHour = (h: number) => range.start === today && h <= hourNow;
  const ends = startHour === null ? [] : endHours(taken, startHour);

  function switchMode(next: RentMode) {
    if (next === mode) return;
    setMode(next);
    setRange({ start: null, end: null });
    setStartHour(null);
    setEndHour(null);
    setHint(null);
  }

  function pickRange(next: { start: string | null; end: string | null }) {
    setHint(null);
    if (mode === "hour") {
      setRange({ start: next.start, end: null });
      setStartHour(null);
      setEndHour(null);
      setCalendarOpen(false);
      return;
    }
    // A check-in on a taken night cannot happen (the day is disabled); keep the range as picked.
    setRange(next);
    if (next.start && next.end) setCalendarOpen(false);
  }

  function book() {
    if (!period) {
      setHint(mode === "day" ? t("pickDates") : t("pickHours"));
      if (mode === "day" || !range.start) setCalendarOpen(true);
      return;
    }
    if (stayProblem) {
      setHint(stayProblem);
      return;
    }
    if (adults < 1) {
      setHint(t("pickAdult"));
      return;
    }
    const href = checkoutHref(locale, stay.id, choice);
    if (!href) return;
    window.location.assign(signedIn ? href : loginHref(locale, "user", href));
  }

  const totalGuests = adults + children;
  const full = stay.capacity > 0 && totalGuests >= stay.capacity;
  // Only the answer for the current choice counts (none while it is incomplete).
  const result = answer && answer.key === quoteKey ? answer.result : null;
  const quote = result?.ok ? result.quote : null;
  const failure = result && !result.ok ? result : null;
  const fmtDay = (day: string | null) => (day ? formatDate(day) : t("datePlaceholder"));

  return (
    <section
      id="booking"
      aria-labelledby={`${id}-title`}
      data-booking-box
      data-mode={mode}
      className={cn(
        "rounded-3xl border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-6",
        className,
      )}
    >
      <h2 id={`${id}-title`} className="sr-only">
        {t("label")}
      </h2>
      <div className="flex items-center justify-between gap-3">
        {price !== null ? (
          <p className="flex items-baseline gap-1.5" data-box-price={price}>
            <span className="text-sm font-bold">SAR</span>
            <span className="text-3xl font-bold">{formatAmount(price)}</span>
            <span className="text-lg text-muted-foreground">
              / {mode === "day" ? t("perNight") : t("perHour")}
            </span>
          </p>
        ) : (
          <span />
        )}
        {stay.rating ? (
          <p dir="ltr" className="flex items-center gap-1 text-xs font-bold">
            <StarIcon className="size-3.5 text-highlight" />
            {formatRating(stay.rating.overall)}
            <span className="font-normal text-muted-foreground">
              {t("reviews", { count: stay.rating.count })}
            </span>
          </p>
        ) : null}
      </div>

      {modes.length > 1 ? (
        <div
          role="radiogroup"
          aria-label={t("modeLabel")}
          className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
        >
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              data-mode-button={m}
              onClick={() => switchMode(m)}
              className={cn(
                "h-11 rounded-lg text-sm font-bold transition-colors",
                mode === m ? "bg-card text-primary shadow-sm" : "text-muted-foreground",
              )}
            >
              {m === "day" ? t("byDay") : t("byHour")}
            </button>
          ))}
        </div>
      ) : null}

      <div ref={datesRef} className="relative mt-6">
        <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border">
          {mode === "day" ? (
            <>
              <DateField
                label={t("checkIn")}
                value={fmtDay(range.start)}
                empty={!range.start}
                onClick={() => setCalendarOpen((o) => !o)}
                name="check-in"
              />
              <DateField
                label={t("checkOut")}
                value={fmtDay(range.end)}
                empty={!range.end}
                onClick={() => setCalendarOpen((o) => !o)}
                name="check-out"
                className="border-s border-border"
              />
            </>
          ) : (
            <DateField
              label={t("date")}
              value={fmtDay(range.start)}
              empty={!range.start}
              onClick={() => setCalendarOpen((o) => !o)}
              name="day"
              className="col-span-2"
            />
          )}
        </div>
        {calendarOpen ? (
          <div
            role="dialog"
            aria-labelledby={`${id}-calendar`}
            data-stay-calendar
            className="absolute end-0 top-full z-40 mt-2 w-[min(40rem,calc(100vw-2rem))] rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 id={`${id}-calendar`} className="text-base font-bold">
                {mode === "day" ? t("calendarTitle") : t("calendarDayTitle")}
              </h3>
              <button
                type="button"
                onClick={() => setCalendarOpen(false)}
                aria-label={t("done")}
                className="flex size-8 items-center justify-center rounded-lg bg-muted hover:bg-accent"
              >
                <CloseIcon className="size-4" />
              </button>
            </div>
            <RangeCalendar
              value={range}
              onChange={pickRange}
              isDisabled={isDisabled}
              single={mode === "hour"}
            />
            {range.start ? (
              <button
                type="button"
                onClick={() => pickRange({ start: null, end: null })}
                className="mt-4 text-sm font-bold text-primary underline-offset-4 hover:underline"
              >
                {t("clearDates")}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {mode === "hour" ? (
        <div className="mt-3 grid grid-cols-2 overflow-hidden rounded-xl border border-border">
          <HourSelect
            id={`${id}-start`}
            label={t("startHour")}
            placeholder={t("hourPlaceholder")}
            value={startHour}
            options={HOURS.map((hour, h) => ({
              value: h,
              label: formatHour(h, locale),
              disabled: !range.start || taken.has(hour) || pastHour(h),
            }))}
            disabled={!range.start}
            onChange={(h) => {
              setStartHour(h);
              setEndHour(null);
              setHint(null);
            }}
          />
          <HourSelect
            id={`${id}-end`}
            label={t("endHour")}
            placeholder={t("hourPlaceholder")}
            value={endHour}
            options={ends.map((h) => ({ value: h, label: formatHour(h, locale), disabled: false }))}
            disabled={startHour === null}
            onChange={(h) => {
              setEndHour(h);
              setHint(null);
            }}
            className="border-s border-border"
          />
        </div>
      ) : null}

      <ul className="mt-3 divide-y divide-border">
        <Counter
          label={t("adults")}
          hint={t("adultsHint")}
          value={adults}
          canAdd={!full}
          onChange={(n) => {
            setAdults(n);
            setHint(null);
          }}
          name="adults"
        />
        <Counter
          label={t("children")}
          hint={t("childrenHint")}
          value={children}
          canAdd={!full}
          onChange={setChildren}
          name="children"
        />
      </ul>

      {optional.length ? (
        <fieldset className="mt-5">
          <legend className="text-sm font-bold">{t("extras")}</legend>
          <ul className="mt-3 flex flex-col gap-3">
            {optional.map((service) => (
              <li key={service.id} className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <input
                    type="checkbox"
                    data-service={service.id}
                    checked={services.includes(service.id)}
                    onChange={(e) =>
                      setServices((all) =>
                        e.target.checked
                          ? [...all, service.id]
                          : all.filter((x) => x !== service.id),
                      )
                    }
                    className="size-4 accent-primary"
                  />
                  {service.name}
                </label>
                <span dir="ltr" className="text-sm font-bold">
                  {formatAmount(service.price)} <span className="text-xs">SAR</span>
                </span>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}

      <button
        type="button"
        onClick={book}
        data-book={stay.instant ? "instant" : "request"}
        className="mt-6 flex h-14 w-full items-center justify-center gap-3 rounded-xl bg-primary text-base font-bold text-primary-foreground transition-colors hover:bg-primary/90"
      >
        {stay.instant ? t("book") : t("request")}
        <ArrowForwardIcon className="size-5" />
      </button>

      {hint ? (
        <p
          role="alert"
          data-box-hint
          className="mt-3 text-center text-sm font-medium text-destructive"
        >
          {hint}
        </p>
      ) : null}

      <div aria-live="polite">
        {quoting && !quote ? (
          <p className="mt-4 text-center text-sm text-muted-foreground">{t("quoting")}</p>
        ) : null}
        {failure ? (
          <p
            role="alert"
            data-quote-error={failure.error}
            className="mt-4 text-center text-sm text-destructive"
          >
            {failure.error === "rate_limited"
              ? t("rateLimited")
              : failure.error === "backend" && "message" in failure && failure.message
                ? failure.message
                : t("quoteError")}
          </p>
        ) : null}
        {quote && period ? (
          <QuoteView quote={quote} stale={quoting} mode={mode} />
        ) : !period && !hint ? (
          <p className="mt-4 text-center text-xs text-muted-foreground">
            {mode === "day" ? t("pickDates") : t("pickHours")}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function DateField({
  label,
  value,
  empty,
  onClick,
  name,
  className,
}: {
  label: string;
  value: string;
  empty: boolean;
  onClick: () => void;
  name: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-date-field={name}
      className={cn("flex flex-col items-center gap-1 px-3 py-4 hover:bg-accent/40", className)}
    >
      <span className="text-sm font-bold">{label}</span>
      <span
        dir="ltr"
        className={cn("text-sm", empty ? "text-muted-foreground" : "text-foreground")}
      >
        {value}
      </span>
    </button>
  );
}

export function HourSelect({
  id,
  label,
  placeholder,
  value,
  options,
  disabled,
  onChange,
  className,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: number | null;
  options: { value: number; label: string; disabled: boolean }[];
  disabled: boolean;
  onChange: (hour: number | null) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-1 px-3 py-3", className)}>
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <select
        id={id}
        value={value === null ? "" : String(value)}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className="w-full max-w-[9rem] rounded-md bg-transparent text-center text-sm text-foreground disabled:text-muted-foreground"
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Counter({
  label,
  hint,
  value,
  canAdd,
  onChange,
  name,
}: {
  label: string;
  hint: string;
  value: number;
  canAdd: boolean;
  onChange: (n: number) => void;
  name: string;
}) {
  const t = useTranslations("web.stay.box");
  const labelId = useId();
  return (
    <li className="flex items-center justify-between gap-4 py-4">
      <div>
        <p id={labelId} className="text-base font-bold">
          {label}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      </div>
      <div role="group" aria-labelledby={labelId} className="flex items-center gap-3">
        <button
          type="button"
          className={stepButton}
          aria-label={t("decrease", { label })}
          disabled={value <= 0}
          onClick={() => onChange(value - 1)}
        >
          <MinusIcon className="size-4" strokeWidth={1.75} />
        </button>
        <output
          aria-live="polite"
          data-count={name}
          className="w-5 text-center text-base font-bold"
        >
          {value}
        </output>
        <button
          type="button"
          className={stepButton}
          aria-label={t("increase", { label })}
          disabled={!canAdd}
          onClick={() => onChange(value + 1)}
        >
          <PlusIcon className="size-4" strokeWidth={1.75} />
        </button>
      </div>
    </li>
  );
}

/** The quote lines of the backend: nights or hours, services, discounts, fee, VAT, total, deposit. */
function QuoteView({ quote, stale, mode }: { quote: StayQuote; stale: boolean; mode: RentMode }) {
  const t = useTranslations("web.stay.box");
  const money = (value: number, negative = false) => (
    <span dir="ltr" data-money className="text-sm font-bold whitespace-nowrap">
      {negative && value > 0 ? "-" : ""}
      {formatAmount(value)} <span className="text-xs">SAR</span>
    </span>
  );
  return (
    <div data-quote className={cn("mt-4 transition-opacity", stale && "opacity-60")}>
      <p className="text-center text-sm font-bold">{t("notCharged")}</p>
      <dl className="mt-5 flex flex-col gap-4">
        {quote.lines.map((line, i) => {
          const label =
            line.kind === "nights"
              ? t("line", {
                  label:
                    line.group === "other_days"
                      ? ""
                      : /^\d{4}-/.test(line.group)
                        ? formatDate(line.group)
                        : t(`groups.${line.group as "deal"}`),
                  count: t("nights", { count: line.count }),
                  price: formatAmount(line.price),
                }).trim()
              : line.kind === "hours"
                ? t("line", {
                    label: "",
                    count: t("hours", { count: line.count }),
                    price: formatAmount(line.price),
                  }).trim()
                : line.name;
          return (
            <div
              key={`${line.kind}-${i}`}
              className="flex items-center justify-between gap-3"
              data-quote-line={line.kind}
              data-amount={line.amount}
            >
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd>{money(line.amount)}</dd>
            </div>
          );
        })}
        {quote.discount > 0 ? (
          <div
            className="flex items-center justify-between gap-3 text-destructive"
            data-quote-line="discount"
            data-amount={quote.discount}
          >
            <dt className="text-sm">{t("discounts")}</dt>
            <dd>{money(quote.discount, true)}</dd>
          </div>
        ) : null}
        <div
          className="flex items-center justify-between gap-3"
          data-quote-line="fee"
          data-amount={quote.fee}
        >
          <dt className="text-sm text-muted-foreground">{t("fee")}</dt>
          <dd>{money(quote.fee)}</dd>
        </div>
        <div
          className="flex items-center justify-between gap-3"
          data-quote-line="vat"
          data-amount={quote.vat}
        >
          <dt className="text-sm text-muted-foreground">
            {t("vat", { percent: quote.vatPercent })}
          </dt>
          <dd>{money(quote.vat)}</dd>
        </div>
      </dl>
      <div
        className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-5"
        data-quote-line="total"
        data-amount={quote.total}
      >
        <span className="text-lg font-bold text-primary">{t("total")}</span>
        <span dir="ltr" data-money className="text-xl font-bold">
          {formatAmount(quote.total)} <span className="text-sm">SAR</span>
        </span>
      </div>
      <dl className="mt-5 flex flex-col gap-3 rounded-xl bg-accent px-4 py-4">
        <div
          className="flex items-center justify-between gap-3"
          data-quote-line="now"
          data-amount={quote.now}
        >
          <dt className="text-sm">{t("payNow")}</dt>
          <dd dir="ltr" data-money className="text-base font-bold text-primary">
            {formatAmount(quote.now)} <span className="text-xs">SAR</span>
          </dd>
        </div>
        <div
          className="flex items-center justify-between gap-3"
          data-quote-line="later"
          data-amount={quote.later}
        >
          <dt className="text-sm">{t("payLater")}</dt>
          <dd dir="ltr" data-money className="text-base font-bold">
            {formatAmount(quote.later)} <span className="text-xs">SAR</span>
          </dd>
        </div>
      </dl>
      <span className="sr-only" data-quote-mode={mode} />
    </div>
  );
}
