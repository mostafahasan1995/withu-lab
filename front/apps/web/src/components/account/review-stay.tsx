"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type SVGProps,
} from "react";
import { CloseIcon, HomeIcon, PencilIcon } from "@/components/business/icons";
import { useRouter } from "@/i18n/navigation";
import {
  checkStayReview,
  emptyStayReview,
  formatOverall,
  overallOf,
  REVIEW_TEXT_MAX,
  REVIEWED_NOTICE,
  UNIT_CRITERIA,
  type ReviewUnit,
  type Stars,
  type StayReviewField,
  type StayReviewResult,
  type StayReviewValues,
} from "@/lib/account/stay-review";
import { reviewMyStayAction } from "@/lib/account/stay-review-actions";

/**
 * «قيّم إقامتك» (design A07): the outline button of a finished booking's card in "حجوزاتي", and the
 * window it opens: the unit (title and address), its five criteria (stars, all required) with the
 * live «التقييم العام», an optional comment, then the host's rating and its reason (required).
 * «ارسال» saves both reviews at once; the list then comes back without the button and with a note.
 * A native modal <dialog>: the page behind is inert (focus stays inside) and Esc closes it.
 */
export function ReviewStayButton({
  id,
  code,
  unit,
  doneHref,
}: {
  id: string;
  code: string;
  unit: ReviewUnit | null;
  /** The list with the "review sent" note (`?notice=reviewed`). */
  doneHref: string;
}) {
  const t = useTranslations("web.userDashboard.bookings.review");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-review-stay={id}
        aria-label={t("label", { code })}
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-primary/30 bg-accent px-3 text-sm font-bold whitespace-nowrap text-primary hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <StarShape filled={false} className="size-4" />
        {t("button")}
      </button>
      {open ? (
        <ReviewStayWindow id={id} unit={unit} doneHref={doneHref} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

/** A star that is filled (chosen) or only outlined (the design's grey). */
function StarShape({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      strokeWidth={1.5}
      strokeLinejoin="round"
      className={cn(
        filled ? "fill-highlight stroke-highlight" : "fill-transparent stroke-current",
        className,
      )}
    >
      <path d="M12 2.8l2.8 5.8 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.2 1.2-6.4-4.7-4.4 6.4-.8z" />
    </svg>
  );
}

/** The host's icon of the design: a person in a rounded square. */
function HostIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <circle cx="12" cy="10" r="3" />
      <path d="M7 18.5c.9-2.4 2.8-3.6 5-3.6s4.1 1.2 5 3.6" />
    </svg>
  );
}

/**
 * One row of stars (1..5) with its number: native radios, so Tab reaches the row and the arrow
 * keys choose; the stars follow the pointer before a click.
 */
function StarRow({
  name,
  label,
  value,
  onChange,
  error,
  disabled,
  strong = false,
}: {
  name: StayReviewField;
  label: string;
  value: Stars;
  onChange: (stars: number) => void;
  error: string | null;
  disabled: boolean;
  strong?: boolean;
}) {
  const t = useTranslations("web.userDashboard.bookings.review");
  const [hover, setHover] = useState<number | null>(null);
  const labelId = useId();
  const errorId = useId();
  const shown = hover ?? value ?? 0;
  return (
    <div className="flex flex-col gap-1 border-b border-border py-2.5 last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <span
          id={labelId}
          className={cn("text-sm text-foreground", strong ? "font-bold" : "font-medium")}
        >
          {label}
        </span>
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            data-stars-value={name}
            className="w-4 text-center text-xs text-muted-foreground tabular-nums"
          >
            {value ?? "–"}
          </span>
          {/* Star 1 first in both directions (the design fills from the left). */}
          <div
            role="radiogroup"
            aria-labelledby={labelId}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            data-stars={name}
            dir="ltr"
            onMouseLeave={() => setHover(null)}
            className="flex items-center gap-1"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                onMouseEnter={() => setHover(n)}
                className={cn(
                  "relative flex size-7 cursor-pointer items-center justify-center rounded-md has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  n <= shown ? "text-highlight" : "text-muted-foreground/50",
                  disabled && "cursor-default",
                )}
              >
                <input
                  type="radio"
                  name={name}
                  value={n}
                  checked={value === n}
                  disabled={disabled}
                  onChange={() => onChange(n)}
                  className="sr-only"
                />
                <span className="sr-only">{t("starsOf", { count: n })}</span>
                <StarShape filled={n <= shown} className="size-6" />
              </label>
            ))}
          </div>
        </div>
      </div>
      {error ? (
        <p id={errorId} className="text-xs font-medium text-destructive" data-field-error={name}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** «تعليق على الوحدة» (optional) / «سبب التقييم» (required). */
function TextBox({
  name,
  label,
  note,
  placeholder,
  value,
  onChange,
  error,
  disabled,
}: {
  name: "reason" | "host_reason";
  label: string;
  note: string;
  placeholder: string;
  value: string;
  onChange: (text: string) => void;
  error: string | null;
  disabled: boolean;
}) {
  const id = useId();
  const errorId = useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-bold text-foreground">
          {label}
        </label>
        <span className="text-xs text-muted-foreground">{note}</span>
      </div>
      <textarea
        id={id}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={REVIEW_TEXT_MAX}
        rows={2}
        disabled={disabled}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "min-h-16 w-full resize-y rounded-lg border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          error ? "border-destructive" : "border-border",
        )}
      />
      {error ? (
        <p id={errorId} className="text-xs font-medium text-destructive" data-field-error={name}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ReviewStayWindow({
  id,
  unit,
  doneHref,
  onClose,
}: {
  id: string;
  unit: ReviewUnit | null;
  doneHref: string;
  onClose: () => void;
}) {
  const t = useTranslations("web.userDashboard.bookings.review");
  const locale = useLocale();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const [values, setValues] = useState<StayReviewValues>(emptyStayReview);
  const [missing, setMissing] = useState<StayReviewField[]>([]);
  const [result, setResult] = useState<StayReviewResult | null>(null);
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    // Tab wraps inside the window: a modal <dialog> alone lets it reach the browser's own controls.
    const wrap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const edges = el.querySelectorAll<HTMLElement>("[data-focus-edge]");
      const first = edges[0];
      const last = edges[edges.length - 1];
      if (!first || !last) return;
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    };
    el.addEventListener("keydown", wrap);
    return () => el.removeEventListener("keydown", wrap);
  }, []);

  const busy = pending || done;
  const overall = overallOf(values);
  const errorOf = (field: StayReviewField) =>
    missing.includes(field) ? t(field === "host_reason" ? "errors.reason" : "errors.stars") : null;
  const set = <K extends keyof StayReviewValues>(key: K, value: StayReviewValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setMissing((m) => m.filter((f) => f !== key));
  };

  /** Moves the focus to the first field with an error (its chosen star, or its first). */
  const focusFirst = (fields: StayReviewField[]) => {
    const first = fields[0];
    if (!first) return;
    requestAnimationFrame(() => {
      const scope = form.current;
      const target =
        scope?.querySelector<HTMLElement>(`[name="${first}"]:checked`) ??
        scope?.querySelector<HTMLElement>(`[name="${first}"]`);
      target?.focus();
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const checked = checkStayReview(values);
    if (!checked.ok) {
      setMissing(checked.missing);
      setResult(null);
      focusFirst(checked.missing);
      return;
    }
    start(async () => {
      const answer = await reviewMyStayAction(locale, id, values);
      setResult(answer);
      if (answer.ok) {
        setDone(true);
        // The list again, without this card's button and with the "review sent" note.
        if (new URLSearchParams(window.location.search).get("notice") === REVIEWED_NOTICE) {
          router.refresh();
        } else {
          router.replace(doneHref, { scroll: false });
        }
        dialog.current?.close();
      } else if (answer.error === "invalid" && answer.missing) {
        setMissing(answer.missing);
        focusFirst(answer.missing);
      }
    });
  };

  const failure = result && !result.ok && result.error !== "invalid" ? result : null;
  const failureText = failure
    ? failure.error === "already"
      ? (failure.message ?? t("errors.already"))
      : failure.error === "backend" && failure.message
        ? failure.message
        : t(`errors.${failure.error}`)
    : null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-dialog="review-stay"
      onClose={() => {
        // Already reviewed elsewhere: the list drops the button when the window closes.
        if (failure?.error === "already") router.refresh();
        onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[30.5rem] flex-col overflow-hidden rounded-2xl border border-border bg-card p-0 text-start text-card-foreground shadow-xl backdrop:bg-scrim/40 open:flex"
    >
      <form ref={form} noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-accent text-primary">
              <PencilIcon className="size-5" />
            </span>
            <div className="flex flex-col gap-0.5">
              <h2 id={titleId} className="text-lg font-bold text-foreground">
                {t("title")}
              </h2>
              <p className="text-xs text-muted-foreground">{t("subtitle")}</p>
            </div>
          </div>
          <button
            type="button"
            data-focus-edge
            onClick={() => dialog.current?.close()}
            aria-label={t("close")}
            className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-5 sm:px-6">
          {unit ? (
            <section
              data-review-unit
              aria-label={t("unit")}
              className="flex items-center gap-3 rounded-xl border border-border bg-muted/50 p-3"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                <HomeIcon className="size-5" />
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="truncate text-sm font-bold text-foreground" data-review-unit-title>
                  {unit.title}
                </p>
                {unit.address ? (
                  <p className="truncate text-xs text-muted-foreground">{unit.address}</p>
                ) : null}
              </div>
            </section>
          ) : null}

          <section aria-labelledby={`${titleId}-unit`} className="flex flex-col gap-1">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h3 id={`${titleId}-unit`} className="text-base font-bold text-foreground">
                  {t("unitTitle")}
                </h3>
                <p className="text-xs text-muted-foreground">{t("allRequired")}</p>
              </div>
              <p
                data-overall={formatOverall(overall)}
                className="flex items-baseline gap-1.5 rounded-lg bg-accent px-3 py-1.5"
              >
                <span className="text-xs text-primary">{t("overall")}</span>
                <span className="text-lg font-bold text-primary tabular-nums" dir="ltr">
                  {formatOverall(overall)}
                </span>
                <span className="text-xs text-muted-foreground" dir="ltr">
                  / 5
                </span>
              </p>
            </div>
            <div className="flex flex-col">
              {UNIT_CRITERIA.map((criterion) => (
                <StarRow
                  key={criterion}
                  name={criterion}
                  label={t(`criteria.${criterion}`)}
                  value={values[criterion]}
                  onChange={(stars) => set(criterion, stars)}
                  error={errorOf(criterion)}
                  disabled={busy}
                />
              ))}
            </div>
          </section>

          <TextBox
            name="reason"
            label={t("comment")}
            note={t("optional")}
            placeholder={t("commentPlaceholder")}
            value={values.reason}
            onChange={(text) => set("reason", text)}
            error={null}
            disabled={busy}
          />

          <section
            aria-labelledby={`${titleId}-host`}
            className="flex flex-col gap-2 border-t border-border pt-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3
                id={`${titleId}-host`}
                className="flex items-center gap-2 text-base font-bold text-foreground"
              >
                <HostIcon className="size-5 text-primary" />
                {t("hostTitle")}
              </h3>
              <span className="text-xs text-muted-foreground">{t("required")}</span>
            </div>
            <StarRow
              name="host_rating"
              label={t("hostRating")}
              value={values.host_rating}
              onChange={(stars) => set("host_rating", stars)}
              error={errorOf("host_rating")}
              disabled={busy}
              strong
            />
            <TextBox
              name="host_reason"
              label={t("hostReason")}
              note={t("required")}
              placeholder={t("hostReasonPlaceholder")}
              value={values.host_reason}
              onChange={(text) => set("host_reason", text)}
              error={errorOf("host_reason")}
              disabled={busy}
            />
          </section>

          {failureText ? (
            <p
              role="alert"
              data-review-error={failure?.error}
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive"
            >
              {failureText}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 sm:px-6">
          <button
            type="submit"
            data-review-submit
            disabled={busy}
            aria-busy={busy}
            className="h-11 min-w-36 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {busy ? t("sending") : t("send")}
          </button>
          <button
            type="button"
            data-focus-edge
            onClick={() => dialog.current?.close()}
            className="h-11 rounded-lg border border-border bg-muted/60 px-5 text-sm font-bold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("cancel")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
