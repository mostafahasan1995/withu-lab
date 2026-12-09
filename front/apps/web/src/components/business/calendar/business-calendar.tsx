"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { ChevronDownIcon } from "@/components/business/bookings/booking-icons";
import { ChevronEndIcon, HomeIcon } from "@/components/business/icons";
import { Link, useRouter } from "@/i18n/navigation";
import {
  calendarHref,
  daysBetween,
  isEditable,
  monthGrid,
  nextSelection,
  shiftMonth,
  summarize,
  unitLabel,
  type CalendarDay,
  type CalendarMonth,
  type CalendarUnitOption,
  type Selection,
} from "@/lib/business/calendar";
import { bookingHref } from "@/lib/business/routes";
import { formatAmount, intlLocale } from "./calendar-format";
import { NightPanel } from "./night-panel";
import { SettingsPanel } from "./settings-panel";

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

const navButton =
  "flex size-10 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The business calendar (design business-calendar 0-6): the month of one unit, each day with its
 * price, and next to it the unit's settings or, once days are picked, the panel of those days.
 */
export function BusinessCalendar({
  units,
  calendar,
}: {
  units: CalendarUnitOption[];
  calendar: CalendarMonth;
}) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [notice, setNotice] = useState("");
  const asideRef = useRef<HTMLDivElement>(null);
  const summary = useMemo(
    () => (selection ? summarize(selection, calendar.days) : null),
    [selection, calendar.days],
  );

  // On a phone the panel is under the month: bring it into view when days are picked.
  useEffect(() => {
    const aside = asideRef.current;
    if (!selection || !aside || !window.matchMedia("(max-width: 79.98rem)").matches) return;
    aside.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [selection]);

  return (
    <div className="flex flex-col gap-5 xl:flex-row xl:items-start" data-calendar-page>
      <section
        aria-labelledby="calendar-month"
        className="min-w-0 flex-1 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm"
        data-calendar
        data-unit={calendar.unit.id}
        data-month={calendar.month}
      >
        <CalendarHeader units={units} calendar={calendar} />
        <MonthGrid
          calendar={calendar}
          selection={selection}
          onPick={(day, shift) => {
            setNotice("");
            setSelection((current) => nextSelection(current, day, shift));
          }}
        />
      </section>
      {/* As tall as the month at least (the design's two cards line up), taller when its content is. */}
      <div ref={asideRef} className="w-full shrink-0 scroll-mt-24 xl:w-[21rem] xl:self-stretch">
        {selection && summary ? (
          <NightPanel
            key={`${selection.anchor}|${selection.end}|${summary.price}|${summary.status}`}
            unit={calendar.unit}
            selection={selection}
            summary={summary}
            onClose={() => setSelection(null)}
            onSaved={setNotice}
          />
        ) : (
          <SettingsPanel unit={calendar.unit} onSaved={setNotice} />
        )}
        <p role="status" className="sr-only" data-notice>
          {notice}
        </p>
      </div>
    </div>
  );
}

/** Month and year, the discounts counter, previous / next / today, and the unit picker. */
function CalendarHeader({
  units,
  calendar,
}: {
  units: CalendarUnitOption[];
  calendar: CalendarMonth;
}) {
  const t = useTranslations("web.business.calendar");
  const locale = useLocale();
  const router = useRouter();
  const { unit, month } = calendar;
  const [y, m] = month.split("-").map(Number) as [number, number];
  const title = new Intl.DateTimeFormat(intlLocale(locale), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(y, m - 1, 1));
  const options = units.some((u) => u.id === unit.id)
    ? units
    : [
        {
          id: unit.id,
          title: unit.title,
          propertyName: unit.propertyName,
          rentType: unit.rentType,
        },
        ...units,
      ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-4 py-4 sm:px-6 sm:py-5">
      <div className="flex items-center gap-5 sm:gap-8">
        <div className="flex flex-col gap-1">
          <h2 id="calendar-month" className="text-xl font-bold text-foreground sm:text-2xl">
            {title}
          </h2>
          <p className="text-xs text-muted-foreground" data-discount-count={unit.enabledDiscounts}>
            {t("discountsCount", { count: unit.enabledDiscounts })}
          </p>
        </div>
        <nav aria-label={t("monthLabel")} className="flex items-center gap-2">
          <Link
            href={calendarHref(unit.id, shiftMonth(month, -1))}
            aria-label={t("prevMonth")}
            className={navButton}
            data-nav="prev"
          >
            <ChevronEndIcon className="size-4 ltr:rotate-180" />
          </Link>
          <Link
            href={calendarHref(unit.id, shiftMonth(month, 1))}
            aria-label={t("nextMonth")}
            className={navButton}
            data-nav="next"
          >
            <ChevronEndIcon className="size-4 rtl:rotate-180" />
          </Link>
          <Link
            href={calendarHref(unit.id)}
            className={cn(navButton, "ms-1 w-auto px-4 text-sm font-bold")}
            data-nav="today"
          >
            {t("today")}
          </Link>
        </nav>
      </div>

      {/* The card is the design's; the select inside it opens the list (native, so phones get their picker). */}
      <label
        className="relative flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 focus-within:ring-2 focus-within:ring-ring sm:min-w-[13rem]"
        data-unit-picker
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
          <HomeIcon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs text-muted-foreground">{t("pickUnit")}</span>
          <span className="truncate text-sm font-bold text-foreground" data-unit-name>
            {unitLabel(unit)}
          </span>
        </span>
        <ChevronDownIcon className="ms-4 size-4 shrink-0 text-foreground" />
        <select
          aria-label={t("pickUnit")}
          value={unit.id}
          onChange={(event) => router.push(calendarHref(event.target.value, month))}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          data-unit-select
        >
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {unitLabel(option)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** The weekday header (Sunday first) and the days of the month, with the weeks around it. */
function MonthGrid({
  calendar,
  selection,
  onPick,
}: {
  calendar: CalendarMonth;
  selection: Selection | null;
  onPick: (day: string, shift: boolean) => void;
}) {
  const t = useTranslations("web.business.calendar");
  const byDate = useMemo(() => new Map(calendar.days.map((d) => [d.date, d])), [calendar.days]);
  const picked = useMemo(
    () => new Set(selection ? daysBetween(selection.anchor, selection.end) : []),
    [selection],
  );
  const cells = monthGrid(calendar.month);

  return (
    <div className="grid grid-cols-7 gap-px bg-border" data-grid>
      {WEEKDAYS.map((day) => (
        <div
          key={day}
          className="flex h-11 items-center justify-center bg-card px-1 text-center text-xs font-medium text-muted-foreground sm:text-sm"
          aria-hidden="true"
        >
          {t(`weekdays.${day}`)}
        </div>
      ))}
      {cells.map(({ date, inMonth }) => (
        <DayCell
          key={date}
          date={date}
          day={inMonth ? byDate.get(date) : undefined}
          inMonth={inMonth}
          today={date === calendar.today}
          selected={inMonth && picked.has(date)}
          onPick={onPick}
        />
      ))}
    </div>
  );
}

const cellBase =
  "relative flex h-16 min-w-0 flex-col justify-between p-1.5 text-start sm:h-24 sm:p-3 xl:h-[6.5rem]";

function DayCell({
  date,
  day,
  inMonth,
  today,
  selected,
  onPick,
}: {
  date: string;
  day: CalendarDay | undefined;
  inMonth: boolean;
  today: boolean;
  selected: boolean;
  onPick: (day: string, shift: boolean) => void;
}) {
  const t = useTranslations("web.business.calendar");
  const locale = useLocale();
  const number = Number(date.slice(8));
  const separator = locale === "ar" ? "، " : ", ";
  const fullDate = new Intl.DateTimeFormat(intlLocale(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(Date.parse(`${date}T00:00:00Z`));

  if (!inMonth || !day) {
    return (
      <div
        className={cn(cellBase, "bg-card")}
        data-day={date}
        data-state="outside"
        aria-hidden="true"
      >
        <span className="text-xs font-bold text-muted-foreground/50 sm:text-sm">{number}</span>
      </div>
    );
  }

  const numberClass = cn(
    "text-xs font-bold sm:text-sm",
    day.blocked && "line-through decoration-2",
    today && !selected
      ? "-m-0.5 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground sm:-m-1 sm:size-7"
      : selected
        ? "text-primary-foreground"
        : day.past
          ? "text-muted-foreground"
          : "text-foreground",
  );
  const price =
    day.price === null ? null : (
      <span
        dir="ltr"
        className={cn(
          "flex items-baseline gap-1 self-end whitespace-nowrap",
          selected
            ? "text-primary-foreground"
            : day.past
              ? "text-muted-foreground"
              : "text-foreground",
        )}
        data-price={day.price}
      >
        <span className="text-xs font-bold sm:text-base">{formatAmount(day.price)}</span>
        <span className="hidden text-[0.625rem] font-bold opacity-70 sm:inline">
          {t("currency")}
        </span>
      </span>
    );
  const states = [
    today ? t("day.today") : null,
    day.blocked ? t("day.blocked") : null,
    selected ? t("day.selected") : null,
    day.past ? t("day.past") : null,
  ].filter(Boolean);
  const label = [
    t("day.label", {
      date: fullDate,
      price:
        day.price === null ? t("day.noPrice") : t("day.price", { price: formatAmount(day.price) }),
    }),
    ...states,
  ].join(separator);
  const common = {
    "data-day": date,
    "data-blocked": day.blocked ? "true" : "false",
    "data-source": day.source,
  };

  // A day a real booking holds: its own colour, the guest and the booking number; it opens the
  // booking and cannot be changed here (owner rule).
  if (day.booking) {
    const code = day.booking.code ? `#${day.booking.code}` : "";
    const guest = day.booking.guest ?? t("day.guestUnknown");
    return (
      <Link
        href={bookingHref(day.booking.id)}
        className={cn(
          cellBase,
          "bg-secondary text-secondary-foreground transition-colors hover:bg-accent-strong focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        )}
        aria-label={`${fullDate}${separator}${t("day.booked", { code: code || "-", guest })}`}
        data-state="booked"
        data-booking={day.booking.id}
        {...common}
      >
        <span className={cn(numberClass, !today && "text-secondary-foreground")}>{number}</span>
        <span className="flex min-w-0 flex-col items-end gap-0.5 self-stretch text-end">
          <span className="hidden max-w-full truncate text-xs font-bold sm:block" data-guest>
            {guest}
          </span>
          <span
            dir="ltr"
            className="max-w-full truncate text-[0.625rem] font-medium sm:text-xs"
            data-code
          >
            {code}
          </span>
        </span>
      </Link>
    );
  }

  if (!isEditable(day)) {
    return (
      <div className={cn(cellBase, "bg-muted/60")} data-state="past" {...common}>
        <span className="sr-only">{label}</span>
        <span className={numberClass} aria-hidden="true">
          {number}
        </span>
        <span className="contents" aria-hidden="true">
          {price}
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={(event: MouseEvent<HTMLButtonElement>) => onPick(date, event.shiftKey)}
      aria-pressed={selected}
      aria-label={label}
      className={cn(
        cellBase,
        "transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        selected ? "bg-primary" : "bg-card hover:bg-accent",
      )}
      data-state={selected ? "selected" : "open"}
      {...common}
    >
      <span className={numberClass}>{number}</span>
      {price}
    </button>
  );
}
