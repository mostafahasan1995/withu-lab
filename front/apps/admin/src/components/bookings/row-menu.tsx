"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import {
  cancelBookingAction,
  deleteBookingAction,
  type ActionResult,
} from "@/lib/bookings/actions";
import { bookingHref } from "@/lib/bookings/query";
import type { BookingStatus } from "@/lib/bookings/types";
import { DotsIcon, LinesIcon, TrashIcon, XIcon } from "./booking-icons";

type Kind = "cancel" | "delete";

const itemClass =
  "flex w-full items-center gap-3 rounded-md px-3 py-2 text-start text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent";

/**
 * The ⋮ menu of a booking card: details, cancel, delete (design). Cancel and delete ask first
 * (the two dialogs of the design), then call the server action and refresh the list. A cancelled
 * booking cannot be cancelled again, and only a cancelled one can be deleted (backend rule, as
 * for the lessor): the item that does not apply stays in the menu, disabled, with the reason.
 */
export function RowMenu({ id, code, status }: { id: string; code: string; status: BookingStatus }) {
  const t = useTranslations("admin.bookings.menu");
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<Kind | null>(null);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const cancelled = status === "cancel";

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

  const action = (kind: Kind, enabled: boolean, reason: string) => {
    const Icon = kind === "cancel" ? XIcon : TrashIcon;
    return (
      <button
        type="button"
        role="menuitem"
        data-menu-item={kind}
        aria-disabled={enabled ? undefined : true}
        title={enabled ? undefined : reason}
        onClick={() => (enabled ? ask(kind) : undefined)}
        className={cn(itemClass, "text-destructive")}
      >
        <Icon className="size-4" />
        {t(kind)}
        {enabled ? null : <span className="sr-only">{reason}</span>}
      </button>
    );
  };

  return (
    <div ref={root} className="relative print:hidden">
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
          aria-label={t("label", { code })}
          className="absolute end-0 top-full z-20 mt-1 flex w-44 flex-col gap-0.5 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          <Link
            role="menuitem"
            href={bookingHref(id)}
            data-menu-item="details"
            className={cn(itemClass, "text-foreground")}
          >
            <LinesIcon className="size-4" />
            {t("details")}
          </Link>
          {action("cancel", !cancelled, t("cancelled"))}
          {action("delete", cancelled, t("cancelFirst"))}
        </div>
      ) : null}
      {confirm ? <ConfirmDialog kind={confirm} id={id} onClose={() => setConfirm(null)} /> : null}
    </div>
  );
}

/** "Are you sure?" of a cancel or a delete (designs -1 / -2); shows why the backend refused. */
export function ConfirmDialog({
  kind,
  id,
  onClose,
}: {
  kind: Kind;
  id: string;
  onClose: () => void;
}) {
  const t = useTranslations("admin.bookings.confirm");
  const errors = useTranslations("admin.bookings.errors");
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
      const answer =
        kind === "cancel"
          ? await cancelBookingAction(locale, id)
          : await deleteBookingAction(locale, id);
      setResult(answer);
      if (answer.ok) {
        dialog.current?.close();
        router.refresh();
      }
    });

  const Icon = kind === "cancel" ? XIcon : TrashIcon;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-confirm={kind}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-[19rem] rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-scrim/40 backdrop:backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={() => dialog.current?.close()}
        aria-label={t("close")}
        className="absolute start-3 top-3 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
      >
        <XIcon className="size-4" />
      </button>
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive ring-4 ring-destructive/5">
          <Icon className="size-5" />
        </span>
        <h2 id={titleId} className="text-base font-bold text-foreground">
          {t(`${kind}.title`)}
        </h2>
        <p className="text-xs text-muted-foreground">{t(`${kind}.body`)}</p>
        {result && !result.ok ? (
          <p
            role="alert"
            className="text-sm font-medium text-destructive"
            data-error={result.error}
          >
            {result.message ?? errors(result.error)}
          </p>
        ) : null}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={run}
          disabled={pending}
          aria-busy={pending}
          data-confirm-button={kind}
          className="h-10 rounded-lg bg-destructive text-sm font-bold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60"
        >
          {pending ? t("working") : t("confirm")}
        </button>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="h-10 rounded-lg border border-border text-sm font-bold text-muted-foreground hover:bg-accent"
        >
          {t("dismiss")}
        </button>
      </div>
    </dialog>
  );
}
