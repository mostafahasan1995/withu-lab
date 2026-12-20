"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { DotsIcon, LinesIcon, XIcon } from "@/components/business/bookings/booking-icons";
import { Link, useRouter } from "@/i18n/navigation";
import { cancelMyBookingAction } from "@/lib/account/actions";
import { REASON_MAX, type CancelMode, type CancelResult } from "@/lib/account/bookings";
import { myBookingHref } from "@/lib/account/routes";

const itemClass =
  "flex w-full items-center gap-3 rounded-md px-3 py-2 text-start text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";

/**
 * The ⋮ menu of a booking card (design user-dashboard bookings 00): "تفاصيل" opens the booking
 * page, "الغاء" (only while the backend still allows it) asks first (design 02).
 */
export function MyBookingMenu({
  id,
  code,
  canCancel,
  mode,
}: {
  id: string;
  code: string;
  canCancel: boolean;
  mode: CancelMode;
}) {
  const t = useTranslations("web.userDashboard.bookings.menu");
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !root.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t("label", { code })}
        data-booking-menu={id}
        onClick={() => setOpen((v) => !v)}
        className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <DotsIcon className="size-5" />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute end-0 top-full z-20 mt-1 flex w-44 flex-col gap-0.5 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          <Link
            role="menuitem"
            href={myBookingHref(id)}
            className={cn(itemClass, "text-foreground")}
            data-action="details"
          >
            <LinesIcon className="size-4" />
            {t("details")}
          </Link>
          {canCancel ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                setConfirm(true);
              }}
              className={cn(itemClass, "text-destructive")}
              data-action="cancel"
            >
              <XIcon className="size-4" />
              {t("cancel")}
            </button>
          ) : null}
        </div>
      ) : null}
      {confirm ? <CancelDialog id={id} mode={mode} onClose={() => setConfirm(false)} /> : null}
    </div>
  );
}

/**
 * "هل انت متأكد من الإلغاء ؟" (design 02). A confirmed WithU booking cannot be cancelled by the
 * guest directly (backend rule): the same dialog asks for a reason and sends a cancellation
 * request. The backend's refusal (start day passed, the lessor's terms, …) is shown in it.
 */
function CancelDialog({
  id,
  mode,
  onClose,
}: {
  id: string;
  mode: CancelMode;
  onClose: () => void;
}) {
  const t = useTranslations("web.userDashboard.bookings.cancel");
  const locale = useLocale();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<CancelResult | null>(null);
  const [reason, setReason] = useState("");
  const titleId = useId();
  const request = mode === "request";

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const run = () =>
    start(async () => {
      const answer = await cancelMyBookingAction(locale, id, request ? reason : null);
      setResult(answer);
      if (answer.ok) {
        router.refresh();
        // A request leaves the booking as it is: the dialog says it was sent.
        if (answer.mode === "now") dialog.current?.close();
      }
    });
  const sent = result?.ok === true && result.mode === "request";

  const failure = result && !result.ok ? result : null;
  const failureText = failure
    ? failure.error === "reason"
      ? t("errors.reason")
      : failure.refusal
        ? t(`refusals.${failure.refusal}`)
        : failure.error === "backend" && failure.message
          ? failure.message
          : t(`errors.${failure.error}`)
    : null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-confirm="cancel"
      data-cancel-mode={mode}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl backdrop:bg-scrim/40"
    >
      <button
        type="button"
        onClick={() => dialog.current?.close()}
        aria-label={t("close")}
        className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
      >
        <XIcon className="size-4" />
      </button>
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <XIcon className="size-6" />
        </span>
        <h2 id={titleId} className="text-lg font-bold text-foreground">
          {sent ? t("requestSentTitle") : t("title")}
        </h2>
        <p className="text-sm text-muted-foreground" data-cancel-body="true">
          {sent ? t("requestSent") : request ? t("requestBody") : t("body")}
        </p>
        {request && !sent ? (
          <label className="flex w-full flex-col gap-2 text-start">
            <span className="text-sm font-bold text-foreground">{t("reason")}</span>
            <textarea
              id="cancel-reason"
              name="reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={REASON_MAX}
              rows={3}
              placeholder={t("reasonPlaceholder")}
              className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
        ) : null}
        {failureText ? (
          <p
            role="alert"
            className="text-sm font-medium text-destructive"
            data-error={failure?.refusal ?? failure?.error}
          >
            {failureText}
          </p>
        ) : null}
      </div>
      {sent ? (
        <div className="mt-6">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="h-11 w-full rounded-lg border border-border text-sm font-bold text-foreground hover:bg-accent"
          >
            {t("close")}
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={run}
            disabled={pending}
            aria-busy={pending}
            data-confirm-button="cancel"
            className="h-11 rounded-lg bg-destructive text-sm font-bold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60"
          >
            {pending ? t("working") : request ? t("sendRequest") : t("confirm")}
          </button>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="h-11 rounded-lg border border-border text-sm font-bold text-foreground hover:bg-accent"
          >
            {t("dismiss")}
          </button>
        </div>
      )}
    </dialog>
  );
}
