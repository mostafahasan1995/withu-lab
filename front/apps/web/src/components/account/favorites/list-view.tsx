"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { PencilIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { ListingCard } from "@/components/cards/listing-card";
import { HeartIcon } from "@/components/site/icons";
import { useRouter } from "@/i18n/navigation";
import { removeFromListAction } from "@/lib/account/favorites-actions";
import type { FavoriteUnit } from "@/lib/account/favorites";
import { cn } from "@withu/ui";
import { NoteDialog } from "./favorite-dialogs";
import { BrowseStaysLink, FavoritesEmpty } from "./favorites-parts";

/**
 * The units of one list (design A08 -1): each stay card with the red heart (a click takes the
 * unit out of this list at once, with a short notice) and the note line (the note, or
 * «لا توجد ملاحظة», and «تعديل» / «اضافة ملاحظة» opening «إضافة ملاحظة»).
 */
export function ListUnitsView({ listId, units }: { listId: string; units: FavoriteUnit[] }) {
  const t = useTranslations("web.favorites.list");
  const locale = useLocale();
  const router = useRouter();
  // Taken out or noted here, before the page is read again (router.refresh).
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
  const [notes, setNotes] = useState<ReadonlyMap<string, string | null>>(() => new Map());
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; seq: number } | null>(null);
  const [editing, setEditing] = useState<FavoriteUnit | null>(null);
  const shown = units
    .filter((unit) => !removed.has(unit.id))
    .map((unit) => (notes.has(unit.id) ? { ...unit, note: notes.get(unit.id) ?? null } : unit));

  // The notice goes away after a few seconds.
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const remove = async (unit: FavoriteUnit) => {
    if (removing) return;
    setRemoving(unit.id);
    const result = await removeFromListAction(locale, listId, unit.id);
    setRemoving(null);
    setNotice((current) => ({ ok: result.ok, seq: (current?.seq ?? 0) + 1 }));
    if (!result.ok) return;
    setRemoved((current) => new Set(current).add(unit.id));
    router.refresh();
  };

  return (
    <>
      <p
        role="status"
        aria-live="polite"
        data-notice={notice ? (notice.ok ? "removed" : "remove-failed") : undefined}
        className={cn(
          "rounded-xl px-4 py-3 text-sm font-medium empty:hidden",
          notice && (notice.ok ? tones.success : tones.danger),
        )}
      >
        {notice ? (notice.ok ? t("removed") : t("removeFailed")) : null}
      </p>

      {shown.length ? (
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((unit, i) => (
            <li key={unit.id} data-list-unit={unit.title}>
              <ListingCard
                stay={unit}
                className="h-full w-full"
                priority={i < 3}
                heart={
                  <button
                    type="button"
                    onClick={() => void remove(unit)}
                    disabled={removing !== null}
                    aria-label={t("remove", { title: unit.title })}
                    title={t("remove", { title: unit.title })}
                    data-remove-unit={unit.id}
                    className="pointer-events-auto relative z-10 flex size-10 items-center justify-center rounded-full bg-card text-destructive shadow-sm transition-opacity hover:opacity-80 disabled:cursor-wait disabled:opacity-60"
                  >
                    <HeartIcon className="size-[1.125rem]" strokeWidth={1.75} fill="currentColor" />
                  </button>
                }
                footer={<NoteLine unit={unit} onEdit={() => setEditing(unit)} />}
              />
            </li>
          ))}
        </ul>
      ) : (
        <FavoritesEmpty
          state="empty-list"
          title={t("empty.title")}
          body={t("empty.body")}
          action={<BrowseStaysLink />}
        />
      )}

      {editing ? (
        <NoteDialog
          listId={listId}
          unitId={editing.id}
          note={editing.note}
          onClose={() => setEditing(null)}
          onSaved={(note) => {
            setNotes((current) => new Map(current).set(editing.id, note));
            setEditing(null);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

/** The pencil, the note (or «لا توجد ملاحظة») and «تعديل» / «اضافة ملاحظة». */
function NoteLine({ unit, onEdit }: { unit: FavoriteUnit; onEdit: () => void }) {
  const t = useTranslations("web.favorites.list");
  return (
    <div
      data-note-line
      className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3"
    >
      <p className="flex min-w-0 items-center gap-2 text-[0.8125rem] text-muted-foreground">
        <PencilIcon className="size-4 shrink-0" />
        <span className="truncate" data-note={unit.note ?? ""}>
          {unit.note ?? t("noNote")}
        </span>
      </p>
      <button
        type="button"
        onClick={onEdit}
        data-edit-note={unit.id}
        aria-label={`${unit.note ? t("editNote") : t("addNote")}: ${unit.title}`}
        className="relative z-10 shrink-0 text-[0.8125rem] font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {unit.note ? t("editNote") : t("addNote")}
      </button>
    </div>
  );
}
