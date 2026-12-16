"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import {
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { CloseIcon } from "@/components/site/icons";
import {
  contactHostAction,
  reportReasonsAction,
  reportStayAction,
  type UserActionResult,
} from "@/lib/stays/stay-actions";
import { MESSAGE_MAX, REPORT_MAX, type RentMode } from "@/lib/stays/stay-details";
import { ChatIcon, FlagIcon } from "./stay-icons";

const field =
  "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const primaryButton =
  "h-11 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60";
const outlineButton =
  "h-11 rounded-lg border border-border px-5 text-sm font-bold text-foreground hover:bg-accent";

/** Closes the `<dialog>` the clicked button is in (its `onClose` then unmounts it). */
const closeDialog = (e: MouseEvent<HTMLElement>) => e.currentTarget.closest("dialog")?.close();

/** A modal `<dialog>` opened as soon as it mounts; closing it unmounts it (`onClose`). */
function Dialog({
  name,
  title,
  closeLabel,
  onClose,
  children,
}: {
  name: string;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-dialog={name}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-start text-card-foreground shadow-xl backdrop:bg-scrim/40"
    >
      <button
        type="button"
        onClick={closeDialog}
        aria-label={closeLabel}
        className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
      >
        <CloseIcon className="size-4" />
      </button>
      <h2 id={titleId} className="pe-8 text-lg font-bold text-foreground">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

function failureText(result: UserActionResult | null, t: (key: "error") => string): string | null {
  if (!result || result.ok) return null;
  return result.error === "backend" && "message" in result && result.message
    ? result.message
    : t("error");
}

/**
 * "تواصل مع المضيف": a guest signs in first; a signed-in user writes a first message about the
 * unit (the web has no chat screen yet, so the replies reach the user in the WithU app).
 */
export function ContactHost({
  unitId,
  hostName,
  loginHref,
  mode,
  label,
  className,
}: {
  unitId: string;
  hostName: string;
  loginHref: string | null;
  mode: RentMode;
  /** The button's text (default "تواصل مع المضيف") and extra classes (the booking result pages). */
  label?: string;
  className?: string;
}) {
  const t = useTranslations("web.stay.contact");
  const th = useTranslations("web.stay.host");
  const te = useTranslations("web.stay");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<UserActionResult | null>(null);
  const [pending, start] = useTransition();

  const button = (
    <button
      type="button"
      data-contact-host
      onClick={() => {
        if (loginHref) {
          window.location.assign(loginHref);
          return;
        }
        setResult(null);
        setOpen(true);
      }}
      className={cn(
        "inline-flex h-12 items-center gap-2 rounded-xl border border-border bg-card px-5 text-sm font-bold text-primary transition-colors hover:bg-accent",
        className,
      )}
    >
      <ChatIcon className="size-5" />
      {label ?? th("contact")}
    </button>
  );

  return (
    <>
      {button}
      {open ? (
        <Dialog
          name="contact"
          title={t("title", { name: hostName })}
          closeLabel={t("close")}
          onClose={() => setOpen(false)}
        >
          {result?.ok ? (
            <>
              <p role="status" data-contact-sent className="mt-4 text-sm text-success">
                {t("sent")}
              </p>
              <button
                type="button"
                onClick={closeDialog}
                className={`${outlineButton} mt-6 w-full`}
              >
                {t("close")}
              </button>
            </>
          ) : (
            <form
              className="mt-2 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!message.trim()) {
                  setResult({ ok: false, error: "backend", message: t("empty") });
                  return;
                }
                start(async () => {
                  setResult(
                    await contactHostAction({
                      locale,
                      unitId,
                      message,
                      mode,
                      from: null,
                      to: null,
                    }),
                  );
                });
              }}
            >
              <p className="text-sm text-muted-foreground">{t("body")}</p>
              <label className="flex flex-col gap-2">
                <span className="text-sm font-bold">{t("label")}</span>
                <textarea
                  name="message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={MESSAGE_MAX}
                  rows={4}
                  placeholder={t("placeholder")}
                  className={field}
                />
              </label>
              {failureText(result, (key) => te(`${key}.title`)) ? (
                <p role="alert" className="text-sm text-destructive">
                  {failureText(result, (key) => te(`${key}.title`))}
                </p>
              ) : null}
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="submit"
                  disabled={pending}
                  aria-busy={pending}
                  className={primaryButton}
                >
                  {pending ? t("sending") : t("send")}
                </button>
                <button type="button" onClick={closeDialog} className={outlineButton}>
                  {t("cancel")}
                </button>
              </div>
            </form>
          )}
        </Dialog>
      ) : null}
    </>
  );
}

/**
 * "الإبلاغ عن هذا الإعلان": a guest signs in first; a signed-in user picks a reason (from the
 * backend's list) and may add details.
 */
export function ReportStay({
  unitId,
  hostId,
  loginHref,
}: {
  unitId: string;
  hostId: string | null;
  loginHref: string | null;
}) {
  const t = useTranslations("web.stay.report");
  const te = useTranslations("web.stay");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [reasons, setReasons] = useState<{ id: string; name: string }[] | null>(null);
  const [reason, setReason] = useState("");
  const [text, setText] = useState("");
  const [result, setResult] = useState<UserActionResult | null>(null);
  const [pending, start] = useTransition();

  function openDialog() {
    if (loginHref) {
      window.location.assign(loginHref);
      return;
    }
    setResult(null);
    setOpen(true);
    if (!reasons) {
      start(async () => {
        const answer = await reportReasonsAction(locale);
        setReasons(answer.ok ? answer.reasons : []);
        if (!answer.ok) setResult(answer);
      });
    }
  }

  if (!hostId) return null;
  return (
    <>
      <button
        type="button"
        data-report
        onClick={openDialog}
        className="mx-auto mt-5 flex items-center gap-2 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        <FlagIcon className="size-4" />
        {t("link")}
      </button>
      {open ? (
        <Dialog
          name="report"
          title={t("title")}
          closeLabel={t("close")}
          onClose={() => setOpen(false)}
        >
          {result?.ok ? (
            <>
              <p role="status" data-report-sent className="mt-4 text-sm text-success">
                {t("sent")}
              </p>
              <button
                type="button"
                onClick={closeDialog}
                className={`${outlineButton} mt-6 w-full`}
              >
                {t("close")}
              </button>
            </>
          ) : (
            <form
              className="mt-4 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!reason) {
                  setResult({ ok: false, error: "backend", message: t("pickReason") });
                  return;
                }
                start(async () => {
                  setResult(
                    await reportStayAction({ locale, unitId, hostId, reasonId: reason, text }),
                  );
                });
              }}
            >
              <label className="flex flex-col gap-2">
                <span className="text-sm font-bold">{t("reason")}</span>
                <select
                  name="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className={field}
                  disabled={!reasons?.length}
                >
                  <option value="">{t("choose")}</option>
                  {(reasons ?? []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              {reasons && !reasons.length ? (
                <p className="text-sm text-muted-foreground">{t("noReasons")}</p>
              ) : null}
              <label className="flex flex-col gap-2">
                <span className="text-sm font-bold">{t("details")}</span>
                <textarea
                  name="details"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={REPORT_MAX}
                  rows={3}
                  className={field}
                />
              </label>
              {failureText(result, (key) => te(`${key}.title`)) ? (
                <p role="alert" className="text-sm text-destructive">
                  {failureText(result, (key) => te(`${key}.title`))}
                </p>
              ) : null}
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="submit"
                  disabled={pending}
                  aria-busy={pending}
                  className={primaryButton}
                >
                  {pending ? t("sending") : t("send")}
                </button>
                <button type="button" onClick={closeDialog} className={outlineButton}>
                  {t("cancel")}
                </button>
              </div>
            </form>
          )}
        </Dialog>
      ) : null}
    </>
  );
}
