"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { FormEvent, ReactNode } from "react";
import { TrashIcon } from "@/components/business/bookings/booking-icons";
import { CloseIcon, PencilIcon, PlusIcon } from "@/components/business/icons";
import {
  createListAction,
  deleteListAction,
  renameListAction,
  saveNoteAction,
} from "@/lib/account/favorites-actions";
import {
  checkListName,
  checkNote,
  LIST_NAME_MAX,
  NOTE_MAX,
  type FavoriteActionResult,
  type FavoriteList,
} from "@/lib/account/favorites";

/**
 * The windows of «المفضلة» (design A08 -3 .. -6): «اضافة قائمة» / «تعديل قائمة» (the list name),
 * «إضافة ملاحظة» (the note of a unit in a list) and the delete confirmation. Native modal
 * <dialog>s: the page behind is inert, Esc and ✕ close them, Tab stays inside. They take clicks
 * even inside the photo box of a stay card, which lets clicks through to the card link.
 */

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const primaryButton =
  "h-11 min-w-24 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const secondaryButton =
  "h-11 rounded-lg border border-border bg-muted/60 px-5 text-sm font-bold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Opens the <dialog> as a modal on mount; Tab wraps between its first and last control. */
function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!el.open) el.showModal();
    const wrap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const edges = el.querySelectorAll<HTMLElement>(
        "button:not([disabled]), input:not([disabled]), a[href]",
      );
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
  return ref;
}

/** A failed action -> the window's text: the backend's own (translated) text when it has one. */
function useFailureText() {
  const t = useTranslations("web.favorites.dialogs.errors");
  return (result: FavoriteActionResult | null): string | null => {
    if (!result || result.ok) return null;
    if (result.field === "required") return t("required");
    if (result.field === "tooLong") return t("tooLong", { max: LIST_NAME_MAX });
    if (result.error === "backend" && result.message) return result.message;
    return t(result.error);
  };
}

/** Header (icon tile, title, subtitle, ✕), the field and «حفظ» / «إلغاء». */
function FieldDialog({
  name,
  icon,
  title,
  subtitle,
  children,
  busy,
  onSubmit,
  onClose,
}: {
  name: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
  children: ReactNode;
  busy: boolean;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("web.favorites.dialogs");
  const dialog = useModal();
  const titleId = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) onSubmit();
  };
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-dialog={name}
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop (the <dialog> itself, outside its box) closes it.
        if (event.target === dialog.current) dialog.current.close();
      }}
      className="pointer-events-auto m-auto w-[calc(100%-2rem)] max-w-[21.75rem] flex-col overflow-hidden rounded-2xl border border-border bg-card p-0 text-start text-card-foreground shadow-xl backdrop:bg-scrim/40 backdrop:backdrop-blur-sm open:flex"
    >
      <form noValidate onSubmit={submit} className="flex flex-col">
        <div className="flex items-start gap-3 border-b border-border px-5 py-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-accent text-primary">
            {icon}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 id={titleId} className="text-lg font-bold text-foreground">
              {title}
            </h2>
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label={t("close")}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>
        <div className="flex flex-col gap-2 px-5 pt-5">{children}</div>
        <div className="flex flex-wrap items-center gap-3 px-5 pt-6 pb-5">
          <button
            type="submit"
            data-dialog-save
            disabled={busy}
            aria-busy={busy}
            className={primaryButton}
          >
            {busy ? t("saving") : t("save")}
          </button>
          <button type="button" onClick={() => dialog.current?.close()} className={secondaryButton}>
            {t("cancel")}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function FieldError({ id, text }: { id: string; text: string | null }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" data-field-error className="text-xs font-medium text-destructive">
      {text}
    </p>
  );
}

/**
 * «اضافة قائمة» (-4) and «تعديل قائمة» (-5). `unitId` (a heart of a user without lists): the unit
 * goes into the new list. The name is checked here first (required, 50 characters); a name the
 * user already has comes back from the backend with its own text.
 */
export function ListNameDialog({
  list,
  unitId = null,
  onClose,
  onSaved,
}: {
  /** The list to rename; none for a new list. */
  list?: Pick<FavoriteList, "id" | "name">;
  unitId?: string | null;
  onClose: () => void;
  onSaved: (list: FavoriteList) => void;
}) {
  const t = useTranslations("web.favorites.dialogs");
  const locale = useLocale();
  const failureText = useFailureText();
  const [name, setName] = useState(list?.name ?? "");
  const [result, setResult] = useState<FavoriteActionResult | null>(null);
  const [pending, start] = useTransition();
  const errorId = useId();
  const editing = Boolean(list);
  const error = failureText(result);

  const save = () => {
    // Required and 50 characters are checked here first; a taken name comes from the backend.
    const checked = checkListName(name);
    if (!checked.ok) {
      setResult({ ok: false, error: "invalid", field: checked.error });
      return;
    }
    start(async () => {
      const answer = list
        ? await renameListAction(locale, list.id, checked.name)
        : await createListAction(locale, checked.name, unitId);
      setResult(answer);
      if (answer.ok) onSaved(answer.list);
    });
  };

  return (
    <FieldDialog
      name={editing ? "edit-list" : "add-list"}
      icon={editing ? <PencilIcon className="size-5" /> : <PlusIcon className="size-5" />}
      title={t(editing ? "edit.title" : "add.title")}
      subtitle={t(editing ? "edit.subtitle" : "add.subtitle")}
      busy={pending}
      onSubmit={save}
      onClose={onClose}
    >
      <>
        <label htmlFor="favorite-list-name" className="text-sm font-bold text-foreground">
          {t("nameLabel")}
        </label>
        <input
          id="favorite-list-name"
          name="name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setResult(null);
          }}
          placeholder={t("namePlaceholder")}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={inputClass}
        />
        <FieldError id={errorId} text={error} />
      </>
    </FieldDialog>
  );
}

/** «إضافة ملاحظة» (-3): the note of a unit in a list; empty removes it. */
export function NoteDialog({
  listId,
  unitId,
  note,
  onClose,
  onSaved,
}: {
  listId: string;
  unitId: string;
  note: string | null;
  onClose: () => void;
  onSaved: (note: string | null) => void;
}) {
  const t = useTranslations("web.favorites.dialogs");
  const locale = useLocale();
  const failureText = useFailureText();
  const [text, setText] = useState(note ?? "");
  const [result, setResult] = useState<FavoriteActionResult | null>(null);
  const [pending, start] = useTransition();
  const errorId = useId();
  const error =
    result && !result.ok && result.field === "tooLong"
      ? t("errors.noteTooLong", { max: NOTE_MAX })
      : failureText(result);

  const save = () => {
    if (checkNote(text) === null) {
      setResult({ ok: false, error: "invalid", field: "tooLong" });
      return;
    }
    start(async () => {
      const answer = await saveNoteAction(locale, listId, unitId, text);
      setResult(answer);
      if (answer.ok) onSaved(answer.note);
    });
  };

  return (
    <FieldDialog
      name="note"
      icon={<PencilIcon className="size-5" />}
      title={t(note ? "note.editTitle" : "note.title")}
      subtitle={t("note.subtitle")}
      busy={pending}
      onSubmit={save}
      onClose={onClose}
    >
      <>
        <label htmlFor="favorite-note" className="text-sm font-bold text-foreground">
          {t("note.label")}
        </label>
        <input
          id="favorite-note"
          name="note"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setResult(null);
          }}
          placeholder={t("note.placeholder")}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={inputClass}
        />
        <FieldError id={errorId} text={error} />
      </>
    </FieldDialog>
  );
}

/** «هل أنت متأكد من حذف القائمة؟» (-6): «تأكيد» deletes the list (never its units). */
export function DeleteListDialog({
  listId,
  onClose,
  onDeleted,
}: {
  listId: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const t = useTranslations("web.favorites.dialogs");
  const locale = useLocale();
  const dialog = useModal();
  const titleId = useId();
  const failureText = useFailureText();
  const [result, setResult] = useState<FavoriteActionResult | null>(null);
  const [pending, start] = useTransition();
  const error = failureText(result);

  const confirm = () =>
    start(async () => {
      const answer = await deleteListAction(locale, listId);
      setResult(answer);
      if (answer.ok) onDeleted();
    });

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-dialog="delete-list"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current.close();
      }}
      className="pointer-events-auto m-auto w-[calc(100%-2rem)] max-w-[19rem] rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-scrim/40 backdrop:backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={() => dialog.current?.close()}
        aria-label={t("close")}
        className="absolute end-4 top-4 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CloseIcon className="size-4" />
      </button>
      <div className="flex flex-col items-center gap-3 pt-3 text-center">
        <span className="flex size-11 items-center justify-center rounded-xl border border-destructive/20 bg-destructive/10 text-destructive">
          <TrashIcon className="size-5" />
        </span>
        <h2 id={titleId} className="text-base font-bold text-foreground">
          {t("delete.title")}
        </h2>
        <p className="text-xs text-muted-foreground">{t("delete.body")}</p>
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={confirm}
          disabled={pending}
          aria-busy={pending}
          data-confirm-delete
          className="h-10 rounded-lg bg-destructive text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {pending ? t("deleting") : t("delete.confirm")}
        </button>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className={cn(
            "h-10 rounded-lg border border-border text-sm font-bold text-foreground hover:bg-accent",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          {t("cancel")}
        </button>
      </div>
    </dialog>
  );
}
