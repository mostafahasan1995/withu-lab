"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { ListNameDialog } from "@/components/account/favorites/favorite-dialogs";
import { CheckIcon, HeartIcon, PlusIcon } from "@/components/site/icons";
import {
  addToListAction,
  listsForUnitAction,
  removeFromListAction,
} from "@/lib/account/favorites-actions";
import type { FavoriteList } from "@/lib/account/favorites";
import { loginHref } from "@/lib/login-routes";
import { useFavourites } from "./favourites";

/**
 * The heart of a stay (design A08 «STAYS»). A guest goes to the user sign-in and comes back to
 * this page. A signed-in user gets «إضافة الى»: their lists, «+» puts the stay in a list and a
 * list that has it shows a check (a click takes it out). A user without lists gets «اضافة قائمة»
 * instead, and the stay goes into the new list. The heart is filled while the stay is in a list.
 *
 * `round`: the photo button of the stay cards (the popover covers the photo). `pill`: «حفظ» of
 * the stay page header (the popover opens under it).
 */
export function FavouriteHeart({
  unitId,
  title,
  variant = "round",
  initialSaved,
  className,
}: {
  unitId: string;
  title: string;
  variant?: "round" | "pill";
  /** What the page already knows (the stay page reads it with the unit). */
  initialSaved?: boolean;
  className?: string;
}) {
  const t = useTranslations("web.favorites.popover");
  const tc = useTranslations("web.cards");
  const ts = useTranslations("web.stay");
  const locale = useLocale();
  const { signedIn, isSaved, setSaved, load } = useFavourites();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [lists, setLists] = useState<FavoriteList[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const saved = isSaved(unitId);

  useEffect(() => {
    if (initialSaved !== undefined) setSaved(unitId, initialSaved);
    load();
  }, [initialSaved, unitId, setSaved, load]);

  // A click outside or Esc closes the popover (Esc gives the focus back to the heart).
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open && lists) panel.current?.querySelector<HTMLElement>("button")?.focus();
  }, [open, lists]);

  const fetchLists = async () => {
    setFailed(false);
    setLists(null);
    const result = await listsForUnitAction(locale, unitId);
    if (!result.ok) {
      if (result.error === "session") window.location.assign(signIn());
      setFailed(true);
      return;
    }
    if (result.lists.length === 0) {
      // No list yet: «اضافة قائمة» instead of an empty popover.
      setOpen(false);
      setCreating(true);
      return;
    }
    setLists(result.lists);
    setSaved(
      unitId,
      result.lists.some((list) => list.hasUnit),
    );
  };

  const signIn = () =>
    loginHref(locale, "user", `${window.location.pathname}${window.location.search}`);

  const onHeart = () => {
    if (!signedIn) {
      window.location.assign(signIn());
      return;
    }
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    void fetchLists();
  };

  const toggle = async (list: FavoriteList) => {
    if (busy) return;
    setBusy(list.id);
    const result = list.hasUnit
      ? await removeFromListAction(locale, list.id, unitId)
      : await addToListAction(locale, list.id, unitId);
    setBusy(null);
    if (!result.ok) {
      if (result.error === "session") window.location.assign(signIn());
      setFailed(true);
      return;
    }
    setFailed(false);
    const next = (lists ?? []).map((row) =>
      row.id === list.id
        ? {
            ...row,
            hasUnit: !list.hasUnit,
            unitsCount: result.list?.unitsCount ?? row.unitsCount,
          }
        : row,
    );
    setLists(next);
    setSaved(
      unitId,
      next.some((row) => row.hasUnit),
    );
  };

  const label = saved ? tc("saved") : tc("save");

  return (
    <div
      ref={root}
      className={cn(variant === "pill" ? "relative" : "contents", className)}
      data-favourite-heart={unitId}
    >
      <button
        ref={button}
        type="button"
        onClick={onHeart}
        aria-pressed={saved}
        aria-expanded={signedIn ? open : undefined}
        aria-controls={open ? panelId : undefined}
        aria-label={variant === "round" ? `${label}: ${title}` : undefined}
        title={variant === "round" ? label : signedIn ? undefined : ts("saveHint")}
        data-favourite={saved ? "saved" : "not-saved"}
        className={
          variant === "round"
            ? cn(
                "pointer-events-auto relative z-10 flex size-10 items-center justify-center rounded-full bg-card text-foreground shadow-sm transition-colors duration-(--duration-fast) hover:text-destructive",
                saved && "text-destructive",
              )
            : cn(
                "inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-card px-6 text-sm font-medium text-foreground transition-colors hover:bg-accent",
                saved && "border-destructive/40 text-destructive",
              )
        }
      >
        <HeartIcon
          className={variant === "round" ? "size-[1.125rem]" : "size-5"}
          strokeWidth={1.75}
          fill={saved ? "currentColor" : "none"}
        />
        {variant === "pill" ? (saved ? ts("saved") : ts("save")) : null}
      </button>

      {open ? (
        <div
          ref={panel}
          id={panelId}
          role="dialog"
          aria-label={t("title")}
          data-favourite-popover={unitId}
          className={cn(
            "pointer-events-auto z-30 flex flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl",
            variant === "round"
              ? "absolute inset-x-0 top-0 max-h-full"
              : "absolute end-0 top-full mt-2 max-h-80 w-64",
          )}
        >
          <p className="shrink-0 border-b border-border px-4 py-3 text-start text-base font-bold text-foreground">
            {t("title")}
          </p>
          <div className="flex min-h-0 flex-col gap-0.5 overflow-y-auto p-1.5">
            {lists === null && !failed ? (
              <p className="px-2 py-3 text-sm text-muted-foreground" aria-live="polite">
                {t("loading")}
              </p>
            ) : null}
            {(lists ?? []).map((list) => (
              <button
                key={list.id}
                type="button"
                onClick={() => void toggle(list)}
                disabled={busy !== null}
                aria-pressed={Boolean(list.hasUnit)}
                aria-label={t(list.hasUnit ? "remove" : "add", { name: list.name })}
                data-favourite-list={list.name}
                data-has-unit={list.hasUnit ? "true" : "false"}
                className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2 text-start text-sm font-bold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full transition-colors",
                    list.hasUnit
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground",
                    busy === list.id && "opacity-60",
                  )}
                >
                  {list.hasUnit ? (
                    <CheckIcon className="size-3.5" strokeWidth={2.25} />
                  ) : (
                    <PlusIcon className="size-3.5" strokeWidth={1.75} />
                  )}
                </span>
                <span className="min-w-0 truncate">{list.name}</span>
              </button>
            ))}
            {failed ? (
              <p role="alert" className="px-2 py-2 text-xs font-medium text-destructive">
                {t("failed")}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {creating ? (
        <ListNameDialog
          unitId={unitId}
          onClose={() => {
            setCreating(false);
            button.current?.focus();
          }}
          onSaved={() => {
            setSaved(unitId, true);
            setCreating(false);
          }}
        />
      ) : null}
    </div>
  );
}
