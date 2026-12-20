"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition, type FormEvent } from "react";
import { CheckIcon, XIcon } from "@/components/business/bookings/booking-icons";
import { useRouter } from "@/i18n/navigation";
import {
  priceProblem,
  westernDigits,
  type CalendarUnit,
  type Selection,
  type SelectionSummary,
} from "@/lib/business/calendar";
import { saveCalendarDaysAction } from "@/lib/business/calendar-actions";
import { EditField, primaryButton, quietButton, useFailureText } from "./settings-panel";

/**
 * "ليلة" (designs 5, 6): the picked day, or "N ليالي" for a range (owner rule). متاح / محجوز
 * saves at once (a blocked day is struck through in the month); the price saves with حفظ.
 * Days a real booking holds are skipped (the panel says how many). An hour unit shows days.
 */
export function NightPanel({
  unit,
  selection,
  summary,
  onClose,
  onSaved,
}: {
  unit: CalendarUnit;
  selection: Selection;
  summary: SelectionSummary;
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const t = useTranslations("web.business.calendar");
  const locale = useLocale();
  const router = useRouter();
  const failureText = useFailureText();
  const [pending, start] = useTransition();
  const initial = summary.price === null ? "" : String(summary.price);
  const [price, setPrice] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [from, to] =
    selection.anchor <= selection.end
      ? [selection.anchor, selection.end]
      : [selection.end, selection.anchor];
  const count = summary.days.length;
  const hourly = unit.rentType === "hour";
  const title =
    count === 1
      ? t(hourly ? "night.dayTitle" : "night.title")
      : t(hourly ? "night.dayRange" : "night.range", { count });
  const nothing = summary.editable.length === 0;
  const dirty = westernDigits(price) !== initial;

  const save = (change: { status: "available" | "blocked" } | { price: string }) =>
    start(async () => {
      setError(null);
      const result = await saveCalendarDaysAction({
        locale,
        unitId: unit.id,
        from,
        to,
        ...change,
      });
      if (result.ok) {
        onSaved(t("saved"));
        router.refresh();
      } else {
        setError(failureText(result));
      }
    });

  const submitPrice = (event: FormEvent) => {
    event.preventDefault();
    const problem = priceProblem(price);
    if (problem) {
      setError(t(`errors.${problem}`));
      return;
    }
    save({ price });
  };

  return (
    <section
      aria-labelledby="calendar-night-title"
      className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-6 xl:h-full"
      data-night-panel
      data-from={from}
      data-to={to}
      aria-busy={pending}
    >
      <header className="flex items-center justify-between gap-3">
        <h2
          id="calendar-night-title"
          className="text-lg font-bold text-foreground sm:text-xl"
          data-title
        >
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("night.close")}
          className="flex size-7 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          data-close
        >
          <XIcon className="size-3.5" />
        </button>
      </header>

      {summary.booked > 0 ? (
        <p
          className="mt-4 rounded-lg bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground"
          data-skipped={summary.booked}
        >
          {t("night.skipped", { count: summary.booked })}
        </p>
      ) : null}
      {nothing ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("night.nothing")}</p>
      ) : (
        <>
          <div
            role="group"
            aria-label={t("night.statusLabel")}
            className="mt-5 grid grid-cols-2 gap-3"
          >
            {(["available", "blocked"] as const).map((status) => {
              const active = summary.status === status;
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={active}
                  disabled={pending}
                  onClick={() => (active ? undefined : save({ status }))}
                  className={cn(
                    "flex h-10 items-center justify-center gap-2 rounded-lg border text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-muted/60 text-foreground hover:bg-muted",
                  )}
                  data-status={status}
                >
                  <span>{t(`night.${status}`)}</span>
                  {active ? <CheckIcon className="size-4" /> : null}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={submitPrice}
            noValidate
            className="mt-3 flex flex-col gap-3"
            data-night-price-form
          >
            <label htmlFor="calendar-night-price" className="sr-only">
              {t("night.price")}
            </label>
            <EditField suffix={t("currency")} muted>
              <input
                id="calendar-night-price"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                inputMode="decimal"
                autoComplete="off"
                placeholder={summary.price === null ? t("night.pricePlaceholder") : "0"}
                disabled={pending}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "calendar-night-error" : undefined}
                className="field-sizing-content min-w-[1ch] max-w-full bg-transparent text-center text-3xl font-bold text-foreground outline-none placeholder:text-base placeholder:font-medium placeholder:text-muted-foreground"
              />
            </EditField>
            {dirty ? (
              <div className="grid grid-cols-2 gap-3">
                <button type="submit" className={primaryButton} disabled={pending} data-save>
                  {t("settings.save")}
                </button>
                <button
                  type="button"
                  className={quietButton}
                  disabled={pending}
                  onClick={() => {
                    setPrice(initial);
                    setError(null);
                  }}
                  data-cancel
                >
                  {t("settings.cancel")}
                </button>
              </div>
            ) : null}
          </form>
        </>
      )}
      {error ? (
        <p
          id="calendar-night-error"
          role="alert"
          className="mt-3 text-xs font-medium text-destructive"
          data-error
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}
