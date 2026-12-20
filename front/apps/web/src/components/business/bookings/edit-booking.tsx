"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { PencilIcon } from "@/components/business/icons";
import { useRouter } from "@/i18n/navigation";
import { editBody, type EditProblem, type EditValues } from "@/lib/business/booking-edit";
import { updateBookingAction } from "@/lib/business/bookings-actions";
import { XIcon } from "./booking-icons";
import { Field, inputClass } from "./new/form-ui";

/**
 * "تعديل" of the booking page: new dates (reception bookings; the backend prices them again and
 * updates the invoice) and the note. Saved with a server action, then the page is read again.
 */
export function EditBooking({
  id,
  start,
  hourly,
  datesAllowed,
}: {
  id: string;
  start: EditValues;
  hourly: boolean;
  /** WithU bookings keep their dates (paid online at their price). */
  datesAllowed: boolean;
}) {
  const t = useTranslations("web.business.bookings.edit");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-edit-booking="true"
        className="inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-card px-5 text-sm font-bold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <PencilIcon className="size-4" />
        {t("button")}
      </button>
      {open ? (
        <EditDialog
          id={id}
          start={start}
          hourly={hourly}
          datesAllowed={datesAllowed}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function EditDialog({
  id,
  start,
  hourly,
  datesAllowed,
  onClose,
}: {
  id: string;
  start: EditValues;
  hourly: boolean;
  datesAllowed: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("web.business.bookings.edit");
  const errors = useTranslations("web.business.bookings.errors");
  const locale = useLocale();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [values, setValues] = useState<EditValues>(start);
  // Errors follow the typing: a date problem shows after a refused save and goes as soon as the
  // dates are valid; a backend error goes when the dates or the note change.
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<{ for: string; message: string } | null>(null);
  const built = editBody(start, values, hourly, datesAllowed);
  const problem: EditProblem = tried && "problem" in built ? built.problem : null;
  const message = failure && failure.for === JSON.stringify(values) ? failure.message : null;
  const [pending, startSaving] = useTransition();
  const type = hourly ? "datetime-local" : "date";

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const save = () =>
    startSaving(async () => {
      setFailure(null);
      if ("problem" in built) {
        setTried(true);
        return;
      }
      const sent = JSON.stringify(values);
      const answer = await updateBookingAction(locale, id, built.body);
      if (answer.ok) {
        dialog.current?.close();
        router.refresh();
      } else setFailure({ for: sent, message: answer.message ?? errors(answer.error) });
    });

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby={titleId}
      data-dialog="edit-booking"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl backdrop:bg-scrim/40"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label={t("close")}
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
        >
          <XIcon className="size-4" />
        </button>
      </div>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="edit-from" label={t("from")}>
            <input
              id="edit-from"
              type={type}
              value={values.from}
              disabled={!datesAllowed}
              dir="ltr"
              onChange={(e) => {
                const next = e.currentTarget.value;
                setValues((v) => ({ ...v, from: next }));
              }}
              {...(problem === "from" ? { "aria-invalid": true as const } : {})}
              className={inputClass}
            />
          </Field>
          <Field id="edit-to" label={t("to")}>
            <input
              id="edit-to"
              type={type}
              value={values.to}
              disabled={!datesAllowed}
              dir="ltr"
              onChange={(e) => {
                const next = e.currentTarget.value;
                setValues((v) => ({ ...v, to: next }));
              }}
              {...(problem === "to" || problem === "order"
                ? { "aria-invalid": true as const }
                : {})}
              className={inputClass}
            />
          </Field>
        </div>
        <p
          className="text-xs text-muted-foreground"
          data-dates-note={datesAllowed ? "reprice" : "locked"}
        >
          {datesAllowed ? t("repriceNote") : t("datesLocked")}
        </p>
        {problem ? (
          <p className="text-xs font-medium text-destructive" data-field-error={problem}>
            {t(`problems.${problem}`)}
          </p>
        ) : null}
        <Field id="edit-note" label={t("note")}>
          <textarea
            id="edit-note"
            value={values.note}
            maxLength={5000}
            rows={4}
            onChange={(e) => {
              const next = e.currentTarget.value;
              setValues((v) => ({ ...v, note: next }));
            }}
            className="w-full rounded-lg border border-border bg-card px-4 py-3 text-sm leading-7 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Field>
        {message ? (
          <p role="alert" className="text-sm font-medium text-destructive" data-edit-error="true">
            {message}
          </p>
        ) : null}
      </div>
      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="h-11 rounded-lg border border-border px-5 text-sm font-bold text-foreground hover:bg-accent"
        >
          {t("cancel")}
        </button>
        <button
          type="button"
          onClick={save}
          disabled={pending}
          aria-busy={pending}
          data-save-edit="true"
          className="h-11 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
        </button>
      </div>
    </dialog>
  );
}
