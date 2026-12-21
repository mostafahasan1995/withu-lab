"use client";

import { cn } from "@withu/ui";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { DotsIcon, TrashIcon } from "@/components/business/bookings/booking-icons";
import { ArrowEndIcon, PencilIcon, PlusIcon } from "@/components/business/icons";
import { ListHeader } from "@/components/business/customers/list-parts";
import { outlineLink } from "@/components/business/properties/parts";
import { Link, useRouter } from "@/i18n/navigation";
import { favoriteListHref, recentViewsHref, type FavoriteList } from "@/lib/account/favorites";
import { HeartLineIcon } from "../account-icons";
import { DeleteListDialog, ListNameDialog } from "./favorite-dialogs";
import { BrowseStaysLink, FavoritesEmpty } from "./favorites-parts";

/**
 * «المفضلة» (design A08, "WithU _ لوحة تحكم"): «اضف قائمة +», «القوائم المحفوظة» with their count
 * (each list: the newest unit's photo, its name, its unit count, ⋮ «تعديل الاسم» / «حذف», and the
 * arrow that opens it), then the «شوهدت مؤخراً» row. Changes go through the windows of
 * ./favorite-dialogs.tsx; the page is read again after each one.
 */

type Dialog =
  { kind: "add" } | { kind: "edit"; list: FavoriteList } | { kind: "delete"; list: FavoriteList };

const squareButton =
  "relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const menuItem =
  "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-start text-sm font-medium hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";

export function FavoritesView({
  lists,
  recent,
}: {
  lists: FavoriteList[];
  recent: { count: number; cover: string | null };
}) {
  const t = useTranslations("web.favorites");
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const done = () => {
    setDialog(null);
    router.refresh();
  };

  const addButton = (
    <button
      type="button"
      onClick={() => setDialog({ kind: "add" })}
      data-action="add-list"
      className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold whitespace-nowrap text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {t("addList")}
      <PlusIcon className="size-4" />
    </button>
  );

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <ListHeader title={t("title")} crumbs={[{ label: t("title") }]} />
        {addButton}
      </div>

      <section aria-labelledby="favorite-lists-title" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="favorite-lists-title" className="text-base font-bold text-foreground">
            {t("savedLists")}
          </h2>
          <p className="text-xs text-muted-foreground" data-lists-count>
            {t("listsCount", { count: lists.length })}
          </p>
        </div>
        {lists.length ? (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(14.5rem,16rem))]">
            {lists.map((list) => (
              <li key={list.id}>
                <ListCard
                  list={list}
                  onEdit={() => setDialog({ kind: "edit", list })}
                  onDelete={() => setDialog({ kind: "delete", list })}
                />
              </li>
            ))}
          </ul>
        ) : (
          <FavoritesEmpty
            state="no-lists"
            title={t("empty.title")}
            body={t("empty.body")}
            action={
              <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
                {addButton}
                <BrowseStaysLink />
              </div>
            }
          />
        )}
      </section>

      <section aria-labelledby="recent-views-title" className="flex flex-col gap-3">
        <h2 id="recent-views-title" className="text-base font-bold text-foreground">
          {t("recent.title")}
        </h2>
        <div
          data-recent-row
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="relative flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-accent text-primary">
              {recent.cover ? (
                <Image src={recent.cover} alt="" fill sizes="5rem" className="object-cover" />
              ) : (
                <HeartLineIcon className="size-6" />
              )}
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <p className="truncate text-sm font-bold text-foreground">{t("recent.title")}</p>
              <p className="text-xs text-muted-foreground" data-recent-count>
                {t("unitsCount", { count: recent.count })}
              </p>
            </div>
          </div>
          <Link href={recentViewsHref} className={outlineLink} data-action="open-recent">
            {t("recent.view")}
            <ArrowEndIcon className="size-4 rtl:rotate-180" />
          </Link>
        </div>
      </section>

      {dialog?.kind === "add" ? <ListNameDialog onClose={close} onSaved={done} /> : null}
      {dialog?.kind === "edit" ? (
        <ListNameDialog list={dialog.list} onClose={close} onSaved={done} />
      ) : null}
      {dialog?.kind === "delete" ? (
        <DeleteListDialog listId={dialog.list.id} onClose={close} onDeleted={done} />
      ) : null}
    </div>
  );
}

/** One saved list: photo, name, unit count, ⋮ and the arrow that opens it. */
function ListCard({
  list,
  onEdit,
  onDelete,
}: {
  list: FavoriteList;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("web.favorites");
  const href = favoriteListHref(list.id);
  return (
    <article
      data-favorite-list={list.name}
      className="relative flex h-full flex-col rounded-xl border border-border bg-card"
    >
      {/* Not clipped by the card: the ⋮ menu opens past its bottom edge. */}
      <div className="relative aspect-[255/138] overflow-hidden rounded-t-xl bg-accent">
        {list.cover ? (
          <Image
            src={list.cover}
            alt=""
            fill
            sizes="(min-width: 640px) 16rem, 100vw"
            className="object-cover"
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-primary/60">
            <HeartLineIcon className="size-10" />
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 px-3 py-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="truncate text-sm font-bold text-foreground">
            <Link href={href} className="after:absolute after:inset-0 focus-visible:outline-none">
              {list.name}
            </Link>
          </h3>
          <p className="text-xs text-muted-foreground" data-units-count>
            {t("unitsCount", { count: list.unitsCount })}
          </p>
        </div>
        <ListMenu name={list.name} onEdit={onEdit} onDelete={onDelete} />
        <Link
          href={href}
          aria-label={t("openList", { name: list.name })}
          className={cn(squareButton, "bg-accent text-primary hover:bg-accent-strong")}
        >
          <ArrowEndIcon className="size-4 rtl:rotate-180" />
        </Link>
      </div>
    </article>
  );
}

/** ⋮ of a list card: «تعديل الاسم» and «حذف». */
function ListMenu({
  name,
  onEdit,
  onDelete,
}: {
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("web.favorites");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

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

  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <div ref={root} className={cn("relative", open ? "z-30" : "z-10")}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t("menu", { name })}
        data-list-menu={name}
        onClick={() => setOpen((v) => !v)}
        className={cn(squareButton, "border border-border bg-card text-foreground hover:bg-accent")}
      >
        <DotsIcon className="size-4" />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute end-0 top-full z-20 mt-1 flex w-40 flex-col gap-0.5 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={choose(onEdit)}
            data-action="rename-list"
            className={cn(menuItem, "text-foreground")}
          >
            <PencilIcon className="size-4 text-primary" />
            {t("rename")}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={choose(onDelete)}
            data-action="delete-list"
            className={cn(menuItem, "text-destructive")}
          >
            <TrashIcon className="size-4" />
            {t("delete")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
