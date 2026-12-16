"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { RangeCalendar } from "@/components/search/range-calendar";
import { Counter, HourSelect } from "@/components/stay/booking-box";
import { CloseIcon } from "@/components/site/icons";
import { formatHour } from "@/lib/stays/format";
import { toBookingChoice, type CheckoutChoice } from "@/lib/stays/checkout";
import {
  dayDisabled,
  endHours,
  HOURS,
  nightsOf,
  periodOf,
  takenHours,
  type StayCalendar,
  type StayDetails,
} from "@/lib/stays/stay-details";

/**
 * "تعديل" of the trip card: the stay page's pickers in a dialog (booked and blocked days or hours
 * cannot be picked, the guests stop at the unit's capacity). "تطبيق" gives the new choice; the
 * checkout then asks for a new quote.
 */
export function TripEditor({
  stay,
  calendar,
  choice,
  today,
  hourNow,
  onApply,
  onClose,
}: {
  stay: Pick<StayDetails, "capacity" | "minStay" | "maxStay">;
  calendar: StayCalendar;
  choice: CheckoutChoice;
  today: string;
  hourNow: number;
  onApply: (choice: CheckoutChoice) => void;
  onClose: () => void;
}) {
  const t = useTranslations("web.checkout.trip");
  const tb = useTranslations("web.stay.box");
  const locale = useLocale();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const initial = toBookingChoice(choice);
  const mode = choice.mode;
  const [range, setRange] = useState<{ start: string | null; end: string | null }>({
    start: initial.from,
    end: mode === "day" ? initial.to : null,
  });
  const [startHour, setStartHour] = useState<number | null>(initial.startHour);
  const [endHour, setEndHour] = useState<number | null>(initial.endHour);
  const [adults, setAdults] = useState(choice.adults);
  const [children, setChildren] = useState(choice.children);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const taken = useMemo(
    () => (mode === "hour" && range.start ? takenHours(calendar, range.start) : new Set<string>()),
    [calendar, mode, range.start],
  );
  const ends = startHour === null ? [] : endHours(taken, startHour);
  const full = stay.capacity > 0 && adults + children >= stay.capacity;
  const isDisabled = (day: string) =>
    mode === "day" ? dayDisabled(calendar, day, range) : calendar.closed.includes(day);

  function apply() {
    const period = periodOf({
      mode,
      from: range.start,
      to: mode === "day" ? range.end : null,
      startHour: mode === "hour" ? startHour : null,
      endHour: mode === "hour" ? endHour : null,
      adults,
      children,
      services: choice.services,
    });
    if (!period) {
      setHint(mode === "day" ? t("pickDates") : t("pickHours"));
      return;
    }
    const nights = mode === "day" ? nightsOf(period.from, period.to) : 0;
    if (nights && stay.minStay > 0 && nights < stay.minStay) {
      setHint(tb("minStay", { count: stay.minStay }));
      return;
    }
    if (nights && stay.maxStay > 0 && nights > stay.maxStay) {
      setHint(tb("maxStay", { count: stay.maxStay }));
      return;
    }
    if (adults < 1) {
      setHint(t("pickAdult"));
      return;
    }
    onApply({ ...choice, ...period, adults, children });
    dialog.current?.close();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      data-dialog="trip"
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[44rem] overflow-y-auto rounded-2xl border border-border bg-card p-5 text-start text-card-foreground shadow-xl backdrop:bg-scrim/40 sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="text-lg font-bold text-foreground">
          {t("editTitle")}
        </h2>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label={t("cancel")}
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
        >
          <CloseIcon className="size-4" />
        </button>
      </div>
      <div data-stay-calendar>
        <RangeCalendar
          value={range}
          onChange={(next) => {
            setHint(null);
            if (mode === "hour") {
              setRange({ start: next.start, end: null });
              setStartHour(null);
              setEndHour(null);
            } else {
              setRange(next);
            }
          }}
          isDisabled={isDisabled}
          single={mode === "hour"}
        />
      </div>
      {mode === "hour" ? (
        <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl border border-border">
          <HourSelect
            id={`${id}-start`}
            label={tb("startHour")}
            placeholder={tb("hourPlaceholder")}
            value={startHour}
            options={HOURS.map((hour, h) => ({
              value: h,
              label: formatHour(h, locale),
              disabled: !range.start || taken.has(hour) || (range.start === today && h <= hourNow),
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
            label={tb("endHour")}
            placeholder={tb("hourPlaceholder")}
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
      <ul className="mt-2 divide-y divide-border">
        <Counter
          label={tb("adults")}
          hint={tb("adultsHint")}
          value={adults}
          canAdd={!full}
          onChange={(n) => {
            setAdults(n);
            setHint(null);
          }}
          name="adults"
        />
        <Counter
          label={tb("children")}
          hint={tb("childrenHint")}
          value={children}
          canAdd={!full}
          onChange={setChildren}
          name="children"
        />
      </ul>
      {hint ? (
        <p role="alert" data-trip-hint className="mt-3 text-sm font-medium text-destructive">
          {hint}
        </p>
      ) : null}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={apply}
          data-trip-apply
          className="h-11 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
        >
          {t("apply")}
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
