"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useMemo, useState } from "react";
import { ChevronEndIcon, ChevronStartIcon } from "@/components/site/icons";
import {
  addMonths,
  compareMonths,
  type DateRange,
  dayState,
  type IsoDate,
  isoToUtcDate,
  monthCells,
  monthOf,
  selectDay,
  todayIso,
  type YearMonth,
} from "@/lib/search/calendar";

/** Month titles and the chosen range use Arabic-Indic digits in Arabic, as in the designs. */
export function localeWithDigits(locale: string): string {
  return locale === "ar" ? "ar-u-nu-arab" : locale;
}

type Props = {
  value: DateRange;
  onChange: (range: DateRange) => void;
  /** Months side by side from `md` up (one month on phones). */
  months?: number;
  /** Days that cannot be picked besides the past ones (booked or blocked days of a stay). */
  isDisabled?: (day: IsoDate) => boolean;
  /** Pick one day: every click starts a new range at that day (`end` stays null). */
  single?: boolean;
};

/** Two-month range calendar of the search popups. Days before today cannot be picked. */
export function RangeCalendar({ value, onChange, months = 2, isDisabled, single }: Props) {
  const t = useTranslations("web.search");
  const locale = useLocale();
  const today = useMemo(() => todayIso(), []);
  const thisMonth = monthOf(today);
  const [first, setFirst] = useState<YearMonth>(() =>
    value.start ? monthOf(value.start) : thisMonth,
  );
  const weekdays = t.raw("weekdays") as string[];
  const monthTitle = useMemo(
    () =>
      new Intl.DateTimeFormat(localeWithDigits(locale), {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    [locale],
  );
  const dayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    [locale],
  );

  const canGoBack = compareMonths(first, thisMonth) > 0;
  const shown = Array.from({ length: months }, (_, i) => addMonths(first, i));

  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-6">
      {shown.map((month, index) => (
        <div key={`${month.year}-${month.month}`} className={cn(index > 0 && "hidden md:block")}>
          <div className="flex h-10 items-center justify-between gap-2">
            <h3 className="text-base font-bold" aria-live="polite">
              {monthTitle.format(new Date(Date.UTC(month.year, month.month, 1)))}
            </h3>
            {index === 0 ? (
              <div className="flex gap-2">
                <NavButton
                  label={t("prevMonth")}
                  disabled={!canGoBack}
                  onClick={() => setFirst((m) => addMonths(m, -1))}
                >
                  <ChevronStartIcon className="size-4" />
                </NavButton>
                <NavButton label={t("nextMonth")} onClick={() => setFirst((m) => addMonths(m, 1))}>
                  <ChevronEndIcon className="size-4" />
                </NavButton>
              </div>
            ) : null}
          </div>

          <div role="grid" className="mt-3 grid grid-cols-7 gap-[0.1875rem] text-center">
            {weekdays.map((name) => (
              <div
                key={name}
                role="columnheader"
                className="pb-2 text-xs font-medium text-muted-foreground"
              >
                {name}
              </div>
            ))}
            {monthCells(month).map((day, i) =>
              day ? (
                <Day
                  key={day}
                  day={day}
                  past={day < today}
                  blocked={day >= today && (isDisabled?.(day) ?? false)}
                  state={dayState(value, day)}
                  label={dayLabel.format(isoToUtcDate(day))}
                  onPick={() =>
                    onChange(single ? { start: day, end: null } : selectDay(value, day))
                  }
                />
              ) : (
                <span key={`blank-${i}`} aria-hidden="true" />
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function NavButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-[1.625rem] items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-accent disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function Day({
  day,
  past,
  blocked,
  state,
  label,
  onPick,
}: {
  day: IsoDate;
  past: boolean;
  /** Not free (a stay's booked or blocked day): struck through, cannot be picked. */
  blocked: boolean;
  state: ReturnType<typeof dayState>;
  label: string;
  onPick: () => void;
}) {
  const edge = state === "start" || state === "end";
  const off = past || blocked;
  return (
    <button
      type="button"
      disabled={off}
      onClick={onPick}
      aria-label={label}
      aria-pressed={edge}
      data-day={day}
      data-blocked={blocked || undefined}
      className={cn(
        "flex h-[2.3125rem] items-center justify-center text-sm transition-colors duration-(--duration-fast)",
        off && "cursor-default text-muted-foreground/45",
        blocked && "line-through",
        !off && state === "none" && "rounded-md text-foreground hover:bg-accent",
        state === "inRange" && "bg-accent-strong text-primary",
        edge && "rounded-lg bg-primary font-bold text-primary-foreground",
      )}
    >
      {Number(day.slice(8))}
    </button>
  );
}
