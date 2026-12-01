"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import {
  cancelBookingAction,
  deleteBookingAction,
  type ActionResult,
} from "@/lib/business/bookings-actions";
import { bookingHref } from "@/lib/business/routes";
import { DotsIcon, LinesIcon, TrashIcon, XIcon } from "./booking-icons";

type Kind = "cancel" | "delete";

const itemClass =
  "flex w-full items-center gap-3 rounded-md px-3 py-2 text-start text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";

/**
 * The ⋮ menu of a booking card: details, cancel, delete (design 00). Cancel and delete ask first
 * (designs 02, 03), then call the server action and refresh the list.
 */
export function RowMenu({ id, code, canCancel }: { id: string; code: string; canCancel: boolean }) {
  const t = useTranslations("web.business.bookings.menu");
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<Kind | null>(null);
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

  const ask = (kind: Kind) => {
    setOpen(false);
    setConfirm(kind);
  };

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t("label", { code })}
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
          <Link role="menuitem" href={bookingHref(id)} className={cn(itemClass, "text-foreground")}>
            <LinesIcon className="size-4" />
            {t("details")}
          </Link>
          {canCancel ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => ask("cancel")}
              className={cn(itemClass, "text-destructive")}
            >
              <XIcon className="size-4" />
              {t("cancel")}
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => ask("delete")}
            className={cn(itemClass, "text-destructive")}
          >
            <TrashIcon className="size-4" />
            {t("delete")}
          </button>
        </div>
      ) : null}
      {confirm ? <ConfirmDialog kind={confirm} id={id} onClose={() => setConfirm(null)} /> : null}
    </div>
  );
}

/** "Are you sure?" of a cancel or a delete; shows the backend's reason when it refuses. */
export function ConfirmDialog({
  kind,
  id,
  onClose,
  onDone,
}: {
  kind: Kind;
  id: string;
  onClose: () => void;
  /** After a success (default: refresh the page). */
  onDone?: () => void;
}) {
  const t = useTranslations("web.business.bookings.confirm");
  const errors = useTranslations("web.business.bookings.errors");
  const locale = useLocale();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const run = () =>
    start(async () => {
      const action = kind === "cancel" ? cancelBookingAction : deleteBookingAction;
      const answer = await action(locale, id);
      setResult(answer);
      if (answer.ok) {
        dialog.current?.close();
        if (onDone) onDone();
        else router.refresh();
      }
    });

  const failure = result && !result.ok ? result : null;
  const Icon = kind === "cancel" ? XIcon : TrashIcon;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-confirm={kind}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl backdrop:bg-scrim/40"
    >
      <button
        type="button"
        onClick={() => dialog.current?.close()}
        aria-label={t("close")}
        className="absolute start-4 top-4 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
      >
        <XIcon className="size-4" />
      </button>
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <Icon className="size-6" />
        </span>
        <h2 id={titleId} className="text-lg font-bold text-foreground">
          {t(`${kind}.title`)}
        </h2>
        <p className="text-sm text-muted-foreground">{t(`${kind}.body`)}</p>
        {failure ? (
          <p
            role="alert"
            className="text-sm font-medium text-destructive"
            data-error={failure.error}
          >
            {failure.message ?? errors(failure.error)}
          </p>
        ) : null}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="h-11 rounded-lg border border-border text-sm font-bold text-foreground hover:bg-accent"
        >
          {t("dismiss")}
        </button>
        <button
          type="button"
          onClick={run}
          disabled={pending}
          aria-busy={pending}
          data-confirm-button={kind}
          className="h-11 rounded-lg bg-destructive text-sm font-bold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60"
        >
          {pending ? t("working") : t("confirm")}
        </button>
      </div>
    </dialog>
  );
}
