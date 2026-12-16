"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import {
  BOOKING_STEPS,
  emptyDraft,
  periodClashes,
  stepErrors,
  type BookedDay,
  type BookingDraft,
  type BookingFormData,
  type BookingStep,
  type DraftErrors,
  type Quote,
} from "@/lib/business/booking-form";
import {
  bookedDaysAction,
  createBookingAction,
  quoteBookingAction,
} from "@/lib/business/bookings-actions";
import { bookingsHref, noFilters } from "@/lib/business/query";
import { ArrowEndIcon } from "@/components/business/icons";
import { SaveIcon } from "../booking-icons";
import { BookingSummary } from "./booking-summary";
import { StepBooking, StepPayment, StepPricing } from "./form-steps";

export type QuoteState =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "ok"; quote: Quote }
  | { state: "error"; message: string };

/** Fields that change the price: a new quote is asked for when one of them changes. */
const priceKey = (d: BookingDraft) =>
  JSON.stringify([
    d.rentType,
    d.unitIds,
    d.from,
    d.to,
    d.services,
    d.discountOn && [d.discountType, d.discountValue],
    d.insuranceOn && d.insurance,
    d.tax,
    d.couponOn && d.coupon,
    d.escorts,
    d.escortsChild,
  ]);

/**
 * "Add booking" (designs 05-07, revised by the reception booking v2 design): three steps (booking
 * & customer, contract & pricing, payment) with the booking summary beside them. The summary is the backend's own quote, asked again
 * (debounced) whenever a price field changes; saving quotes once more and books from it.
 */
export function BookingForm({ data }: { data: BookingFormData }) {
  const t = useTranslations("web.business.bookings.form");
  const errorsT = useTranslations("web.business.bookings.errors");
  const locale = useLocale();
  const router = useRouter();
  const [draft, setDraft] = useState<BookingDraft>(emptyDraft);
  const [step, setStep] = useState<BookingStep>("booking");
  // After a refused "continue" / "save", the step's problems show and follow the typing.
  const [tried, setTried] = useState<BookingStep | null>(null);
  const shown: DraftErrors = tried === step ? stepErrors(draft, step, data) : {};
  // The last quote answer, for the price fields it was asked with (`key`).
  const [answer, setAnswer] = useState<{ key: string; quote: QuoteState } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const top = useRef<HTMLDivElement>(null);

  const update = (patch: Partial<BookingDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const bookingReady = Object.keys(stepErrors(draft, "booking", data)).length === 0;
  // The coupon is only sent with "apply" (design 06), not while it is typed.
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const priced = useMemo(
    () => ({ ...draft, coupon: appliedCoupon, couponOn: draft.couponOn && appliedCoupon !== "" }),
    [draft, appliedCoupon],
  );
  const key = priceKey(priced);
  // Idle until step 1 is complete; loading until the answer for these fields is back.
  const quote: QuoteState = !bookingReady
    ? { state: "idle" }
    : answer?.key === key
      ? answer.quote
      : { state: "loading" };

  useEffect(() => {
    if (!bookingReady) return;
    let live = true;
    const timer = setTimeout(async () => {
      const result = await quoteBookingAction(locale, JSON.stringify(priced));
      if (!live) return;
      setAnswer({
        key,
        quote: result.ok
          ? { state: "ok", quote: result.quote }
          : { state: "error", message: result.message ?? errorsT(result.error) },
      });
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // `key` holds every price field of `priced`: other changes (customer, contract) need no quote.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, bookingReady, locale, errorsT]);

  // Booked and blocked days of the picked units: listed by the dates, and a period over one of
  // them stops "متابعة" right away (the backend's quote refuses it too, with its own message).
  const unitsKey = [...draft.unitIds].sort().join(",");
  const [booked, setBooked] = useState<{ key: string; days: BookedDay[] } | null>(null);
  useEffect(() => {
    if (!unitsKey) return;
    let live = true;
    void bookedDaysAction(locale, unitsKey.split(",")).then((result) => {
      if (live && result.ok) setBooked({ key: unitsKey, days: result.days });
    });
    return () => {
      live = false;
    };
  }, [unitsKey, locale]);
  const bookedDays = booked && booked.key === unitsKey ? booked.days : [];
  const clashes = periodClashes(draft, bookedDays);
  const periodProblem =
    clashes.length > 0 ? { clashes } : quote.state === "error" ? { message: quote.message } : null;

  const index = BOOKING_STEPS.indexOf(step);
  const go = (next: BookingStep) => {
    setStep(next);
    setTried(null);
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const next = () => {
    const errors = stepErrors(draft, step, data);
    if (Object.keys(errors).length) {
      setTried(step);
      return;
    }
    // Taken dates (or a refused quote) keep the form on the period, where the message shows.
    if (step === "booking" && periodProblem) {
      setTried(step);
      document.getElementById("booking-period")?.scrollIntoView({ block: "center" });
      return;
    }
    const following = BOOKING_STEPS[index + 1];
    if (following) go(following);
  };

  const save = () =>
    startSaving(async () => {
      setSaveError(null);
      for (const s of BOOKING_STEPS) {
        const errors = stepErrors(draft, s, data);
        if (Object.keys(errors).length) {
          setStep(s);
          setTried(s);
          return;
        }
      }
      const result = await createBookingAction(locale, JSON.stringify(priced));
      if (result.ok) {
        router.push(bookingsHref(noFilters, { booking: result.id }));
        router.refresh();
        return;
      }
      if (result.step) setStep(result.step);
      setSaveError(
        result.fields?.includes("totalPaymentsError") && !result.message
          ? t("errors.total")
          : (result.message ?? errorsT(result.error)),
      );
    });

  const final = quote.state === "ok" ? quote.quote.final : null;

  return (
    <div ref={top} className="flex scroll-mt-24 flex-col gap-6">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
          <ol className="grid grid-cols-3 border-b border-border" aria-label={t("stepsLabel")}>
            {BOOKING_STEPS.map((s, i) => {
              const current = s === step;
              const done = i < index;
              return (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => (i <= index ? go(s) : next())}
                    aria-current={current ? "step" : undefined}
                    data-step-tab={s}
                    className={cn(
                      "flex w-full items-center gap-3 border-b-2 px-3 py-4 text-start sm:px-5",
                      current ? "border-primary" : "border-transparent",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                        current || done
                          ? "bg-primary text-primary-foreground"
                          : "border border-border text-muted-foreground",
                      )}
                      dir="ltr"
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="hidden min-w-0 flex-col sm:flex">
                      <span
                        className={cn(
                          "truncate text-sm font-bold",
                          current ? "text-primary" : "text-foreground",
                        )}
                      >
                        {t(`steps.${s}.title`)}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {t(`steps.${s}.text`)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-col gap-6 px-4 py-6 sm:px-6" data-step={step}>
            {step === "booking" ? (
              <StepBooking
                draft={draft}
                data={data}
                update={update}
                errors={shown}
                booked={bookedDays}
                problem={periodProblem}
              />
            ) : null}
            {step === "pricing" ? (
              <StepPricing
                draft={draft}
                data={data}
                update={update}
                errors={shown}
                quote={quote}
                appliedCoupon={appliedCoupon}
                onApplyCoupon={() => setAppliedCoupon(draft.coupon.trim())}
              />
            ) : null}
            {step === "payment" ? (
              <StepPayment draft={draft} data={data} update={update} errors={shown} final={final} />
            ) : null}
          </div>
        </div>
        <BookingSummary draft={draft} data={data} quote={quote} />
      </div>

      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-4 py-3 lg:-mx-8 lg:px-8">
        <div className="flex items-center gap-3">
          {index > 0 ? (
            <button
              type="button"
              onClick={() => go(BOOKING_STEPS[index - 1] ?? "booking")}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-border px-5 text-sm font-bold text-foreground hover:bg-accent"
            >
              <ArrowEndIcon className="size-4 rotate-180 rtl:rotate-0" />
              {t("back")}
            </button>
          ) : null}
          {step === "payment" ? (
            <button
              type="button"
              onClick={save}
              disabled={saving}
              aria-busy={saving}
              data-save-booking="true"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              <SaveIcon className="size-4" />
              {saving ? t("saving") : t("save")}
            </button>
          ) : (
            <button
              type="button"
              onClick={next}
              data-next="true"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90"
            >
              {t("next")}
              <ArrowEndIcon className="size-4 rtl:rotate-180" />
            </button>
          )}
        </div>
        {saveError ? (
          <p
            role="alert"
            className="order-last w-full text-sm font-medium text-destructive sm:order-none sm:w-auto"
            data-save-error="true"
          >
            {saveError}
          </p>
        ) : null}
        {/* Design 05-07: the buttons at the start, the "new booking" mark at the end. */}
        <span className="order-last flex items-center gap-2 text-xs text-muted-foreground">
          <span aria-hidden="true" className="size-2 rounded-full bg-highlight" />
          {t("newBooking")}
        </span>
      </div>
    </div>
  );
}
