"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CloseIcon } from "@/components/icons";
import { SITE_PAGES_NS, type FieldError } from "@/lib/site-pages/types";

/** Building blocks of the site pages editor (designs admin-pages terms / privacy / contact-us). */

export const NS = SITE_PAGES_NS;

export const inputClass = (invalid?: boolean) =>
  cn(
    "h-9 w-full rounded-lg border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    invalid ? "border-destructive" : "border-border",
  );

export const toolButton =
  "inline-flex h-8 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium whitespace-nowrap text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

export const primaryButton =
  "inline-flex h-8 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold whitespace-nowrap text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

/** A white card with an icon and a title ("الهيرو", "المعلومات"). */
export function SectionCard({
  id,
  icon,
  title,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-card-title`}
      data-card={id}
      className="rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm lg:p-5"
    >
      <h2
        id={`${id}-card-title`}
        className="mb-4 flex items-center gap-2 text-base font-bold text-foreground"
      >
        <span className="text-primary">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function useFieldError() {
  const t = useTranslations(`${NS}.errors`);
  return (error: FieldError | undefined) => (error ? t(error.key, { max: error.max ?? 0 }) : null);
}

/** Label, control and the error under it. */
export function Field({
  id,
  label,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  error: string | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={id} className="text-xs font-bold text-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive" data-field-error={id}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The hero gradient as an SVG (colours as attributes: no inline style, so the CSP holds).
 * Drawn from the start to the end side of the reading direction.
 */
export function GradientSwatch({
  from,
  to,
  className,
}: {
  from: string;
  to: string;
  className?: string;
}) {
  const id = `hero-gradient-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg
      viewBox="0 0 100 24"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={cn("rounded-md", className)}
      data-gradient={`${from} ${to}`}
    >
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      </defs>
      <rect width="100" height="24" rx="5" fill={`url(#${id})`} />
    </svg>
  );
}

/** Closes on Escape and moves the focus into the dialog when it opens. */
function useDialogKeys(onClose: () => void, focusId: string) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    document.getElementById(focusId)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [focusId]);
}

/**
 * A dialog over the page, in the style of the business and admin dialogs (scrim, centred card,
 * close button at the end corner). Escape or the scrim closes it.
 */
export function Modal({
  id,
  title,
  onClose,
  focusId,
  alert,
  children,
  className,
  titleClassName,
  describedBy,
}: {
  id: string;
  title: ReactNode;
  onClose: () => void;
  focusId: string;
  alert?: boolean;
  children: ReactNode;
  className?: string;
  titleClassName?: string;
  /** Id of the text that explains the dialog (alert dialogs). */
  describedBy?: string;
}) {
  const t = useTranslations(`${NS}.dialog`);
  useDialogKeys(onClose, focusId);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-dialog={id}>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-scrim/40 backdrop-blur-sm"
      />
      <div
        role={alert ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby={`${id}-card-title`}
        aria-describedby={describedBy}
        className={cn(
          "relative flex max-h-[90vh] w-full flex-col gap-4 overflow-y-auto rounded-xl bg-card p-6 text-card-foreground shadow-xl",
          className,
        )}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close")}
          className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CloseIcon className="size-4" />
        </button>
        <h2
          id={`${id}-card-title`}
          className={cn("text-lg font-bold text-foreground", titleClassName)}
        >
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

export type Notice = { kind: "ok" | "error"; text: string; seq: number };

/** A short message at the bottom of the screen after a save; it goes away by itself. */
export function Toast({ notice, onDone }: { notice: Notice | null; onDone: () => void }) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => done.current(), notice.kind === "ok" ? 4000 : 8000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4"
    >
      {notice ? (
        <p
          key={notice.seq}
          data-notice={notice.kind}
          data-seq={notice.seq}
          className={cn(
            "pointer-events-auto rounded-lg px-4 py-3 text-sm font-medium shadow-lg",
            notice.kind === "ok"
              ? "bg-foreground text-background"
              : "bg-destructive text-destructive-foreground",
          )}
        >
          {notice.text}
        </p>
      ) : null}
    </div>
  );
}

/** Notice state with a sequence number that never repeats, so the same text twice still shows again. */
export function useNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const seq = useRef(0);
  const show = (kind: Notice["kind"], text: string) => {
    seq.current += 1;
    setNotice({ kind, text, seq: seq.current });
  };
  return { notice, show, clear: () => setNotice(null) };
}
