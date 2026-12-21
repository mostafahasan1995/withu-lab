"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { type ReactNode, useEffect, useId, useRef, useState, useTransition } from "react";
import { ArrowForwardIcon, ChevronEndIcon, CloseIcon, StarIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { PinIcon } from "@/components/stay/stay-icons";
import { Link, useRouter } from "@/i18n/navigation";
import { accountRoutes } from "@/lib/account/routes";
import {
  bookStayAction,
  quoteCheckoutAction,
  type CheckoutQuoteResult,
  type Problem,
} from "@/lib/stays/checkout-actions";
import {
  checkGift,
  COUPON_MAX,
  GIFT_MAX,
  NOTE_MAX,
  toBookingChoice,
  type CheckoutChoice,
  type CheckoutQuote,
  type GiftField,
  type GiftInput,
  type PayChoice,
} from "@/lib/stays/checkout";
import { formatAmount, formatDate, formatHour, formatRating } from "@/lib/stays/format";
import type { StayCalendar, StayDetails } from "@/lib/stays/stay-details";
import { PayChoiceList } from "./pay-choice";
import { TripEditor } from "./trip-editor";

type Stay = Pick<
  StayDetails,
  | "id"
  | "title"
  | "city"
  | "district"
  | "photos"
  | "rating"
  | "instant"
  | "services"
  | "capacity"
  | "minStay"
  | "maxStay"
  | "terms"
>;

type Props = {
  stay: Stay;
  calendar: StayCalendar;
  initial: CheckoutChoice;
  /** Today in app time (Asia/Riyadh) and its hour, for the editor's pickers. */
  today: string;
  hourNow: number;
};

const card = "rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-6";
const cardTitle = "text-xl font-bold text-foreground";
const input =
  "h-12 w-full rounded-lg border border-input bg-card px-4 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const primaryButton =
  "flex h-14 w-full items-center justify-center gap-3 rounded-xl bg-primary text-base font-bold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60";

const quoteKeyOf = (c: CheckoutChoice, coupon: string | null) =>
  JSON.stringify([c.mode, c.from, c.to, c.adults, c.children, [...c.services].sort(), coupon]);

/** The checkout's own URL for a choice (the link of the stay page, so a reload keeps it). */
function hrefOf(locale: string, unitId: string, c: CheckoutChoice): string {
  const query = new URLSearchParams({
    mode: c.mode,
    from: c.from,
    to: c.to,
    adults: String(c.adults),
    children: String(c.children),
  });
  if (c.services.length) query.set("services", c.services.join(","));
  return `/${locale}/stays/${encodeURIComponent(unitId)}/checkout?${query.toString()}`;
}

/**
 * The checkout (designs "booking checkout" and "booking request"): unit summary, dates and guests
 * (editable), extra services, coupon, note to the host, book for someone else, terms; the price
 * card with the backend's lines, the payment choice and "دفع" (instant units: the provider's page
 * opens) or "طلب حجز" (units on request: the "request sent" page). Every change asks for a new
 * quote; on phones the price comes first and a bar with the total and the button stays at the
 * bottom.
 */
export function CheckoutPage({ stay, calendar, initial, today, hourNow }: Props) {
  const t = useTranslations("web.checkout");
  const locale = useLocale();
  const router = useRouter();
  const ids = useId();
  const [choice, setChoice] = useState<CheckoutChoice>(initial);
  const [editing, setEditing] = useState(false);
  /** The coupon of the quote (null: none), the code typed, and its last refusal. */
  const [coupon, setCoupon] = useState<string | null>(null);
  const [couponText, setCouponText] = useState("");
  const [couponError, setCouponError] = useState<"invalid" | "empty" | null>(null);
  const [applying, startApply] = useTransition();
  /** The last quote answer and the choice + coupon it is for. */
  const [answer, setAnswer] = useState<{ key: string; result: CheckoutQuoteResult } | null>(null);
  const [quoting, startQuote] = useTransition();
  const [requote, setRequote] = useState(0);
  const asked = useRef(0);
  /** A choice + coupon whose quote is already there (the coupon's "تطبيق" asked for it). */
  const preset = useRef<string | null>(null);
  const [pay, setPay] = useState<PayChoice>("deposit");
  const [note, setNote] = useState("");
  const [giftOpen, setGiftOpen] = useState(false);
  const [gift, setGift] = useState<GiftInput>({ name: "", company: "", phone: "", identity: "" });
  const [giftErrors, setGiftErrors] = useState<Partial<Record<GiftField, string>>>({});
  const [agreed, setAgreed] = useState(false);
  const [termsError, setTermsError] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** A booking that exists but whose gift failed: where to go on. */
  const [booked, setBooked] = useState<{
    reservationId: string;
    checkoutUrl: string | null;
    giftProblem: Problem;
  } | null>(null);
  const [submitting, startSubmit] = useTransition();
  const [leaving, setLeaving] = useState(false);

  const key = quoteKeyOf(choice, coupon);
  const result = answer && answer.key === key ? answer.result : null;
  const quote = result?.ok ? result.quote : null;
  const quoteFailure = result && !result.ok ? result : null;
  const instant = stay.instant;
  const payChoice: PayChoice = quote && quote.deposit === null ? "full" : pay;
  // A booking whose gift failed exists already: only its banner goes on (no second booking).
  const busy = submitting || leaving || booked !== null;

  // A new quote on every change of the choice or of the coupon (and on "تحديث السعر").
  useEffect(() => {
    if (preset.current === key) {
      preset.current = null;
      return;
    }
    const ask = ++asked.current;
    startQuote(async () => {
      const next = await quoteCheckoutAction({
        locale,
        unitId: stay.id,
        ...choice,
        coupon,
      });
      if (ask !== asked.current) return;
      // A coupon that stopped working (used up, expired): drop it and quote without it.
      if (!next.ok && next.problem === "coupon" && coupon) {
        setCoupon(null);
        setCouponError("invalid");
        return;
      }
      setAnswer({ key, result: next });
    });
    // `key` stands for the choice and the coupon.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, requote]);

  function changeChoice(next: CheckoutChoice) {
    setChoice(next);
    setProblem(null);
    window.history.replaceState(null, "", hrefOf(locale, stay.id, next));
  }

  function applyCoupon() {
    const code = couponText.trim();
    if (!code) {
      setCouponError("empty");
      return;
    }
    setCouponError(null);
    startApply(async () => {
      const next = await quoteCheckoutAction({ locale, unitId: stay.id, ...choice, coupon: code });
      if (!next.ok && next.problem === "coupon") {
        setCouponError("invalid");
        return;
      }
      asked.current += 1;
      preset.current = quoteKeyOf(choice, code);
      setAnswer({ key: preset.current, result: next });
      setCoupon(code);
      setProblem(null);
    });
  }

  function removeCoupon() {
    setCoupon(null);
    setCouponText("");
    setCouponError(null);
  }

  function submit() {
    if (!quote?.snapshotId || busy) return;
    setProblem(null);
    if (!agreed) {
      setTermsError(true);
      return;
    }
    let giftInput: GiftInput | null = null;
    if (giftOpen) {
      const checked = checkGift(gift);
      if (!checked.ok) {
        setGiftErrors(
          Object.fromEntries(
            Object.entries(checked.errors).map(([field, error]) => [
              field,
              t(
                `gift.errors.${field as GiftField}${error === "required" ? "Required" : "Invalid"}` as "gift.errors.phoneRequired",
              ),
            ]),
          ),
        );
        return;
      }
      giftInput = gift;
    }
    setGiftErrors({});
    startSubmit(async () => {
      const sent = await bookStayAction({
        locale,
        snapshotId: quote.snapshotId!,
        adults: choice.adults,
        children: choice.children,
        pay: instant ? payChoice : null,
        note,
        gift: giftInput,
      });
      if (!sent.ok) {
        setProblem(sent);
        if (sent.problem === "coupon") {
          setCoupon(null);
          setCouponError("invalid");
        }
        return;
      }
      if (sent.giftProblem) {
        setBooked({
          reservationId: sent.reservationId,
          checkoutUrl: sent.checkoutUrl,
          giftProblem: sent.giftProblem,
        });
        return;
      }
      go(sent.reservationId, sent.checkoutUrl);
    });
  }

  /** Off to the provider's page (instant) or to the "request sent" page. */
  function go(reservationId: string, checkoutUrl: string | null) {
    setLeaving(true);
    if (checkoutUrl) {
      window.location.assign(checkoutUrl);
      return;
    }
    router.push(`/booking/requested?reservation_id=${encodeURIComponent(reservationId)}`);
  }

  const place = [stay.city, stay.district].filter(Boolean).join(" · ");
  const label = instant ? t("submit.pay") : t("submit.request");
  const submitButton = (extra?: string) => (
    <button
      type="button"
      onClick={submit}
      disabled={!quote?.snapshotId || busy || quoting}
      aria-busy={submitting || leaving}
      data-submit={instant ? "pay" : "request"}
      className={cn(primaryButton, extra)}
    >
      {submitting || leaving
        ? leaving && instant
          ? t("submit.opening")
          : t("submit.working")
        : label}
      {submitting || leaving ? null : <ArrowForwardIcon className="size-5" />}
    </button>
  );

  return (
    <article
      data-checkout={stay.id}
      data-mode={choice.mode}
      className="pt-6 pb-36 lg:pt-10 lg:pb-[7.5rem]"
    >
      <nav aria-label={t("breadcrumb.label")}>
        <ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <li>
            <Link href={routes.home} className="hover:text-primary">
              {t("breadcrumb.home")}
            </Link>
          </li>
          <Chevron />
          <li>
            <Link href={routes.stays} className="hover:text-primary">
              {t("breadcrumb.stays")}
            </Link>
          </li>
          <Chevron />
          <li>
            <Link href={`/stays/${encodeURIComponent(stay.id)}`} className="hover:text-primary">
              {t("breadcrumb.stay")}
            </Link>
          </li>
          <Chevron />
          <li aria-current="page">{t("breadcrumb.current")}</li>
        </ol>
      </nav>
      <header className="mt-8">
        <p className="text-xs font-bold text-primary">{t("eyebrow")}</p>
        <h1 className="mt-2 text-3xl font-bold sm:text-[2.5rem] sm:leading-tight">{t("title")}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

      {problem ? (
        <ProblemBanner
          problem={problem}
          unitId={stay.id}
          onRefresh={() => {
            setProblem(null);
            setRequote((n) => n + 1);
          }}
        />
      ) : null}
      {booked ? (
        <section
          role="alert"
          data-gift-problem
          className="mt-6 flex flex-col gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-5 text-sm text-foreground"
        >
          <p className="font-bold">{t("errors.giftFailed")}</p>
          {booked.giftProblem.message ? <p>{booked.giftProblem.message}</p> : null}
          <div>
            <button
              type="button"
              onClick={() => go(booked.reservationId, booked.checkoutUrl)}
              className="h-11 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
            >
              {booked.checkoutUrl ? t("errors.continuePay") : t("errors.viewRequest")}
            </button>
          </div>
        </section>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,27rem)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-labelledby={`${ids}-unit`} className={card} data-card="unit">
            <h2 id={`${ids}-unit`} className="text-base font-bold text-foreground">
              {t("unit.title")}
            </h2>
            <div className="mt-4 flex items-center gap-4">
              {stay.photos[0] ? (
                <span className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-muted sm:h-20 sm:w-24">
                  <Image
                    src={stay.photos[0]}
                    alt=""
                    fill
                    sizes="6rem"
                    className="absolute inset-0 size-full object-cover"
                  />
                </span>
              ) : null}
              <div className="min-w-0">
                <p className="text-lg font-bold text-foreground" data-unit-title>
                  {stay.title}
                </p>
                {place ? (
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <PinIcon className="size-4" />
                    {place}
                  </p>
                ) : null}
                {stay.rating ? (
                  <p
                    className="mt-1 flex items-center gap-1 text-sm font-bold text-primary"
                    dir="ltr"
                  >
                    <StarIcon className="size-4 text-highlight" />
                    <span
                      aria-label={t("unit.rating", { rating: formatRating(stay.rating.overall) })}
                    >
                      {formatRating(stay.rating.overall)}
                    </span>
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          <section aria-labelledby={`${ids}-trip`} className={card} data-card="trip">
            <div className="flex items-center justify-between gap-3">
              <h2 id={`${ids}-trip`} className={cardTitle}>
                {t("trip.title")}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(true)}
                data-trip-edit
                className="text-sm font-bold text-primary underline-offset-4 hover:underline"
              >
                {t("trip.edit")}
              </button>
            </div>
            <TripSummary choice={choice} />
          </section>

          {stay.services.length ? (
            <section aria-labelledby={`${ids}-services`} className={card} data-card="services">
              <div className="flex items-center justify-between gap-3">
                <h2 id={`${ids}-services`} className={cardTitle}>
                  {t("services.title")}
                </h2>
                <span className="text-xs text-muted-foreground">{t("services.hint")}</span>
              </div>
              <ul className="mt-4 divide-y divide-border">
                {stay.services.map((service) => {
                  const checked = service.required || choice.services.includes(service.id);
                  return (
                    <li key={service.id} className="flex items-center justify-between gap-3 py-3">
                      <label className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          data-service={service.id}
                          checked={checked}
                          disabled={service.required || busy}
                          onChange={(e) =>
                            changeChoice({
                              ...choice,
                              services: e.target.checked
                                ? [...choice.services, service.id]
                                : choice.services.filter((x) => x !== service.id),
                            })
                          }
                          className="size-4 accent-primary"
                        />
                        <span className="flex flex-col">
                          <span className="text-sm font-bold text-foreground">{service.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {service.required ? t("services.required") : t("services.optional")}
                          </span>
                        </span>
                      </label>
                      <span dir="ltr" className="text-sm font-bold">
                        {formatAmount(service.price)} <span className="text-xs">SAR</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby={`${ids}-coupon`} className={card} data-card="coupon">
            <h2 id={`${ids}-coupon`} className={cardTitle}>
              {t("coupon.title")}
            </h2>
            <form
              className="mt-4 flex items-start gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (coupon) removeCoupon();
                else applyCoupon();
              }}
            >
              <label className="min-w-0 flex-1">
                <span className="sr-only">{t("coupon.label")}</span>
                <input
                  data-coupon-input
                  value={coupon ?? couponText}
                  readOnly={coupon !== null}
                  maxLength={COUPON_MAX}
                  onChange={(e) => {
                    setCouponText(e.target.value);
                    setCouponError(null);
                  }}
                  placeholder={t("coupon.placeholder")}
                  aria-invalid={couponError ? true : undefined}
                  aria-describedby={`${ids}-coupon-state`}
                  className={cn(input, couponError && "border-destructive")}
                  dir="auto"
                />
              </label>
              <button
                type="submit"
                disabled={applying || busy}
                data-coupon-action={coupon ? "remove" : "apply"}
                className="h-12 shrink-0 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {coupon ? t("coupon.remove") : t("coupon.apply")}
              </button>
            </form>
            <p
              id={`${ids}-coupon-state`}
              aria-live="polite"
              data-coupon-state={couponError ? couponError : coupon ? "applied" : undefined}
              className={cn("mt-2 text-sm", couponError ? "text-destructive" : "text-success")}
            >
              {couponError === "invalid"
                ? t("coupon.invalid")
                : couponError === "empty"
                  ? t("coupon.empty")
                  : coupon && quote?.couponCode
                    ? t("coupon.applied")
                    : null}
            </p>
          </section>

          <section aria-labelledby={`${ids}-note`} className={card} data-card="note">
            <div className="flex items-center justify-between gap-3">
              <h2 id={`${ids}-note`} className={cardTitle}>
                {t("note.title")}
              </h2>
              <span className="text-xs text-muted-foreground">{t("note.optional")}</span>
            </div>
            <label className="mt-4 block">
              <span className="sr-only">{t("note.label")}</span>
              <textarea
                data-note
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={NOTE_MAX}
                rows={3}
                placeholder={t("note.placeholder")}
                className="w-full rounded-lg border border-input bg-card px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
            </label>
          </section>

          <section aria-labelledby={`${ids}-gift`} className={card} data-card="gift">
            <div className="flex items-center justify-between gap-3">
              <h2 id={`${ids}-gift`} className={cardTitle}>
                {t("gift.title")}
              </h2>
              <span className="text-xs text-muted-foreground">{t("gift.hint")}</span>
            </div>
            <label className="mt-4 flex items-center gap-3 text-sm font-bold">
              <input
                type="checkbox"
                data-gift-toggle
                checked={giftOpen}
                onChange={(e) => {
                  setGiftOpen(e.target.checked);
                  setGiftErrors({});
                }}
                className="size-4 accent-primary"
              />
              {t("gift.toggle")}
            </label>
            {giftOpen ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-2" data-gift-form>
                <Field id={`${ids}-gift-name`} label={t("gift.name")}>
                  <input
                    id={`${ids}-gift-name`}
                    name="gift-name"
                    value={gift.name}
                    maxLength={GIFT_MAX}
                    onChange={(e) => setGift({ ...gift, name: e.target.value })}
                    placeholder={t("gift.namePlaceholder")}
                    className={input}
                  />
                </Field>
                <Field id={`${ids}-gift-company`} label={t("gift.company")}>
                  <input
                    id={`${ids}-gift-company`}
                    name="gift-company"
                    value={gift.company}
                    maxLength={GIFT_MAX}
                    onChange={(e) => setGift({ ...gift, company: e.target.value })}
                    placeholder={t("gift.companyPlaceholder")}
                    className={input}
                  />
                </Field>
                <Field id={`${ids}-gift-phone`} label={t("gift.phone")} error={giftErrors.phone}>
                  <div
                    dir="ltr"
                    className={cn(
                      "flex h-12 overflow-hidden rounded-lg border border-input bg-card focus-within:ring-2 focus-within:ring-ring",
                      giftErrors.phone && "border-destructive",
                    )}
                  >
                    <span className="flex items-center border-e border-border bg-muted px-3 text-sm font-bold">
                      {t("gift.countryCode")}
                    </span>
                    <input
                      id={`${ids}-gift-phone`}
                      name="gift-phone"
                      inputMode="tel"
                      autoComplete="off"
                      value={gift.phone}
                      maxLength={14}
                      onChange={(e) => setGift({ ...gift, phone: e.target.value })}
                      placeholder={t("gift.phonePlaceholder")}
                      aria-invalid={giftErrors.phone ? true : undefined}
                      className="min-w-0 flex-1 bg-transparent px-4 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
                    />
                  </div>
                </Field>
                <Field
                  id={`${ids}-gift-identity`}
                  label={t("gift.identity")}
                  error={giftErrors.identity}
                >
                  <input
                    id={`${ids}-gift-identity`}
                    name="gift-identity"
                    value={gift.identity}
                    maxLength={GIFT_MAX}
                    onChange={(e) => setGift({ ...gift, identity: e.target.value })}
                    placeholder={t("gift.identityPlaceholder")}
                    aria-invalid={giftErrors.identity ? true : undefined}
                    className={cn(input, giftErrors.identity && "border-destructive")}
                  />
                </Field>
              </div>
            ) : null}
          </section>

          <section aria-labelledby={`${ids}-terms`} className={card} data-card="terms">
            <h2 id={`${ids}-terms`} className={cardTitle}>
              {t("terms.title")}
            </h2>
            <label className="mt-4 flex items-center gap-3 text-sm text-muted-foreground">
              <input
                type="checkbox"
                data-terms-agree
                checked={agreed}
                onChange={(e) => {
                  setAgreed(e.target.checked);
                  setTermsError(false);
                }}
                className="size-4 shrink-0 accent-primary"
              />
              <span>
                {t.rich("terms.agree", {
                  terms: (chunks) => (
                    <TermsLink onClick={() => setTermsOpen(true)} name="terms">
                      {chunks}
                    </TermsLink>
                  ),
                  policy: (chunks) => (
                    <TermsLink onClick={() => setTermsOpen(true)} name="policy">
                      {chunks}
                    </TermsLink>
                  ),
                })}
              </span>
            </label>
            {termsError ? (
              <p role="alert" data-terms-error className="mt-2 text-sm text-destructive">
                {t("terms.required")}
              </p>
            ) : null}
          </section>
        </div>

        <aside
          aria-labelledby={`${ids}-price`}
          className={cn(card, "order-first flex flex-col gap-5 lg:sticky lg:top-6 lg:order-none")}
          data-card="price"
        >
          <h2 id={`${ids}-price`} className="text-2xl font-bold text-foreground">
            {t("price.title")}
          </h2>
          <div aria-live="polite">
            {quote ? (
              <PriceLines quote={quote} stale={quoting} mode={choice.mode} />
            ) : quoteFailure ? (
              <div
                role="alert"
                data-quote-error={quoteFailure.problem}
                className="flex flex-col gap-3"
              >
                <p className="text-sm text-destructive">
                  {quoteFailure.problem === "backend" && quoteFailure.message
                    ? quoteFailure.message
                    : t(`errors.${quoteFailure.problem}`)}
                </p>
                <button
                  type="button"
                  onClick={() => setRequote((n) => n + 1)}
                  className="self-start text-sm font-bold text-primary underline-offset-4 hover:underline"
                >
                  {t("price.retry")}
                </button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground" data-quoting>
                {t("price.quoting")}
              </p>
            )}
          </div>
          {quote && instant ? (
            <PayChoiceList
              value={payChoice}
              onChange={setPay}
              deposit={quote.deposit}
              total={quote.total}
              balance={quote.balance}
              disabled={busy}
            />
          ) : null}
          {quote && !instant ? (
            <p className="rounded-xl bg-accent px-4 py-3 text-sm text-foreground" data-request-note>
              {t("pay.requestNote")}
            </p>
          ) : null}
          {submitButton("hidden lg:flex")}
        </aside>
      </div>

      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-4 py-3 shadow-lg lg:hidden"
        data-pay-bar
      >
        <div className="mx-auto flex max-w-xl items-center gap-4">
          <div className="min-w-0 shrink-0">
            <p className="text-xs text-muted-foreground">
              {instant && payChoice === "deposit" && quote?.deposit != null
                ? t("bar.now")
                : t("bar.total")}
            </p>
            <p dir="ltr" className="text-lg font-bold text-foreground" data-bar-amount>
              {quote
                ? formatAmount(
                    instant && payChoice === "deposit" && quote.deposit !== null
                      ? quote.deposit
                      : quote.total,
                  )
                : "—"}{" "}
              <span className="text-xs">SAR</span>
            </p>
          </div>
          {submitButton("h-12 flex-1")}
        </div>
      </div>

      {editing ? (
        <TripEditor
          stay={stay}
          calendar={calendar}
          choice={choice}
          today={today}
          hourNow={hourNow}
          onApply={changeChoice}
          onClose={() => setEditing(false)}
        />
      ) : null}
      {termsOpen ? <TermsDialog terms={stay.terms} onClose={() => setTermsOpen(false)} /> : null}
    </article>
  );
}

function Chevron() {
  return (
    <li aria-hidden="true">
      <ChevronEndIcon className="size-3.5" />
    </li>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-bold text-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-destructive" data-field-error={id}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function TermsLink({
  onClick,
  name,
  children,
}: {
  onClick: () => void;
  name: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-terms-link={name}
      onClick={(e) => {
        // Inside the checkbox's label: open the terms without ticking it.
        e.preventDefault();
        onClick();
      }}
      className="font-bold text-primary underline-offset-4 hover:underline"
    >
      {children}
    </button>
  );
}

/** Dates (or the day and its hours) and the guests of the choice. */
function TripSummary({ choice }: { choice: CheckoutChoice }) {
  const t = useTranslations("web.checkout.trip");
  const locale = useLocale();
  const hourly = choice.mode === "hour";
  const picked = toBookingChoice(choice);
  const box = "flex flex-col gap-1 rounded-xl bg-muted/60 px-4 py-3";
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <div className={box} data-trip="dates">
        <span className="text-xs text-muted-foreground">{hourly ? t("date") : t("dates")}</span>
        <span className="text-sm font-bold text-foreground">
          {hourly && picked.from ? (
            <>
              <span dir="ltr">{formatDate(picked.from)}</span>
              {" · "}
              <span data-trip-hours>
                {formatHour(picked.startHour ?? 0, locale)} -{" "}
                {formatHour(picked.endHour ?? 0, locale)}
              </span>
            </>
          ) : (
            <span data-trip-range>{rangeText(choice.from, choice.to, locale)}</span>
          )}
        </span>
      </div>
      <div className={box} data-trip="guests">
        <span className="text-xs text-muted-foreground">{t("guests")}</span>
        <span className="text-sm font-bold text-foreground" data-trip-guests>
          {t("guestsValue", {
            total: choice.adults + choice.children,
            adults: choice.adults,
            children: choice.children,
          })}
        </span>
      </div>
    </div>
  );
}

/** `12 - 15 ديسمبر` / `December 12 – 15` (the check-in and check-out days). */
function rangeText(from: string, to: string, locale: string): string {
  const format = new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : "en-US", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return format.formatRange(
    new Date(`${from.slice(0, 10)}T00:00:00Z`),
    new Date(`${to.slice(0, 10)}T00:00:00Z`),
  );
}

/** The price lines in the backend's order, the total, and the insurance note under it. */
function PriceLines({
  quote,
  stale,
  mode,
}: {
  quote: CheckoutQuote;
  stale: boolean;
  mode: "day" | "hour";
}) {
  const t = useTranslations("web.checkout.price");
  const tb = useTranslations("web.stay.box");
  const money = (value: number, negative = false) => (
    <span dir="ltr" data-money className="text-sm font-bold whitespace-nowrap">
      {negative && value > 0 ? "-" : ""}
      {formatAmount(value)} <span className="text-xs">SAR</span>
    </span>
  );
  const line = (key: string, name: string, label: ReactNode, amount: number, tone?: "minus") => (
    <div
      key={key}
      className={cn(
        "flex items-center justify-between gap-3",
        tone === "minus" && "text-destructive",
      )}
      data-price-line={name}
      data-amount={amount}
    >
      <dt className={cn("text-sm", tone !== "minus" && "text-muted-foreground")}>{label}</dt>
      <dd>{money(amount, tone === "minus")}</dd>
    </div>
  );
  return (
    <div
      data-price
      data-price-mode={mode}
      className={cn("transition-opacity", stale && "opacity-60")}
    >
      <dl className="flex flex-col gap-4">
        {quote.rent.map((rent, i) =>
          line(
            `rent-${i}`,
            "rent",
            tb("line", {
              label:
                rent.kind === "hours" || rent.group === "other_days"
                  ? ""
                  : /^\d{4}-/.test(rent.group)
                    ? formatDate(rent.group)
                    : tb(`groups.${rent.group as "deal"}`),
              count:
                rent.kind === "hours"
                  ? tb("hours", { count: rent.count })
                  : tb("nights", { count: rent.count }),
              price: formatAmount(rent.price),
            }).trim(),
            rent.amount,
          ),
        )}
        {quote.discount > 0
          ? line("discount", "discount", t("discounts"), quote.discount, "minus")
          : null}
        {quote.services.map((service, i) =>
          line(`service-${i}`, "service", service.name, service.amount),
        )}
        {quote.coupon > 0
          ? line(
              "coupon",
              "coupon",
              t("coupon", { code: quote.couponCode ?? "" }),
              quote.coupon,
              "minus",
            )
          : null}
        {line("fee", "fee", t("fee"), quote.fee)}
        {line("vat", "vat", t("vat", { percent: quote.vatPercent }), quote.vat)}
      </dl>
      <div
        className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-5"
        data-price-line="total"
        data-amount={quote.total}
      >
        <span className="text-xl font-bold text-primary">{t("total")}</span>
        <span dir="ltr" data-money className="text-2xl font-bold">
          {formatAmount(quote.total)} <span className="text-sm">SAR</span>
        </span>
      </div>
      {quote.insurance > 0 ? (
        <p
          className="mt-4 rounded-xl bg-muted/60 px-4 py-3 text-xs leading-6 text-muted-foreground"
          data-insurance={quote.insurance}
        >
          {t("insurance", { amount: formatAmount(quote.insurance) })}
        </p>
      ) : null}
    </div>
  );
}

/** A refusal of the booking, with the way on: new quote, other dates, My Bookings. */
function ProblemBanner({
  problem,
  unitId,
  onRefresh,
}: {
  problem: Problem;
  unitId: string;
  onRefresh: () => void;
}) {
  const t = useTranslations("web.checkout.errors");
  const known = problem.problem;
  const text =
    known === "backend"
      ? problem.message
        ? `${t("backend")} ${problem.message}`
        : t("backend")
      : t(known as "coupon");
  return (
    <section
      role="alert"
      data-problem={known}
      className="mt-6 flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <CloseIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
        <div>
          <p className="font-bold text-destructive">{t("title")}</p>
          <p className="mt-1 text-foreground">{text}</p>
        </div>
      </div>
      {known === "expired" ? (
        <button
          type="button"
          onClick={onRefresh}
          data-refresh-price
          className="h-11 shrink-0 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
        >
          {t("refresh")}
        </button>
      ) : known === "taken" ? (
        <Link
          href={`/stays/${encodeURIComponent(unitId)}`}
          className="inline-flex h-11 shrink-0 items-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
        >
          {t("otherDates")}
        </Link>
      ) : known === "gateway" ? (
        <Link
          href={accountRoutes.bookings}
          className="inline-flex h-11 shrink-0 items-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
        >
          {t("myBookings")}
        </Link>
      ) : null}
    </section>
  );
}

/** The host's terms and cancellation policy (clean HTML from the stay page's model). */
function TermsDialog({ terms, onClose }: { terms: StayDetails["terms"]; onClose: () => void }) {
  const t = useTranslations("web.checkout.terms");
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  const rich =
    "mt-2 text-sm leading-7 text-foreground [&_li]:my-1 [&_ol]:list-decimal [&_ol]:ps-6 [&_p]:my-1 [&_ul]:list-disc [&_ul]:ps-6";
  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      data-dialog="terms"
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6 text-start text-card-foreground shadow-xl backdrop:bg-scrim/40"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-bold text-foreground">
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
      <section className="mt-4" data-terms-section="conditions">
        <h3 className="text-sm font-bold text-primary">{t("conditions")}</h3>
        {terms.conditions ? (
          // Clean HTML only (src/lib/business/rich-html.ts), as on the stay page.
          <div className={rich} dangerouslySetInnerHTML={{ __html: terms.conditions }} />
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{t("none")}</p>
        )}
      </section>
      <section className="mt-5" data-terms-section="policy">
        <h3 className="text-sm font-bold text-primary">{t("policy")}</h3>
        {terms.cancellationPolicy ? (
          <div className={rich} dangerouslySetInnerHTML={{ __html: terms.cancellationPolicy }} />
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{t("none")}</p>
        )}
        {terms.freeCancellationDays !== null ? (
          <p className="mt-2 text-sm text-success">
            {t("freeCancel", { count: terms.freeCancellationDays })}
          </p>
        ) : null}
      </section>
      <button
        type="button"
        onClick={() => dialog.current?.close()}
        className="mt-6 h-11 w-full rounded-lg border border-border text-sm font-bold text-foreground hover:bg-accent"
      >
        {t("close")}
      </button>
    </dialog>
  );
}
