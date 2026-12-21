"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { SearchIcon, PlusIcon } from "@/components/icons";
import { itemNumber, matchesItem, moveBy, moveTo } from "@/lib/site-pages/form";
import type { SiteItem } from "@/lib/site-pages/types";
import { CheckIcon, ChevronDownIcon, ColumnsIcon, DragIcon, PencilIcon, TrashIcon } from "./icons";
import { NS, primaryButton, toolButton } from "./parts";

/** Parts of a clause the "الأعمدة" menu can hide (the title always shows). */
export const ITEM_COLUMNS = ["number", "description"] as const;
export type ItemColumn = (typeof ITEM_COLUMNS)[number];
export type Columns = Record<ItemColumn, boolean>;

/** Search box, "الأعمدة" menu and "اضافة", as in the design's toolbar. */
export function ItemsToolbar({
  query,
  onQuery,
  columns,
  onColumns,
  onAdd,
}: {
  query: string;
  onQuery: (value: string) => void;
  columns: Columns;
  onColumns: (next: Columns) => void;
  onAdd: () => void;
}) {
  const t = useTranslations(`${NS}.toolbar`);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (menu.current && !menu.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <form
        role="search"
        onSubmit={(event) => event.preventDefault()}
        className="relative w-full sm:w-64"
      >
        <label htmlFor="items-search" className="sr-only">
          {t("search")}
        </label>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          id="items-search"
          type="search"
          value={query}
          maxLength={100}
          onChange={(event) => onQuery(event.target.value)}
          placeholder={t("search")}
          className="h-8 w-full rounded-lg border border-border bg-card ps-9 pe-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </form>
      <div className="flex items-center gap-2 self-end sm:self-auto">
        <div ref={menu} className="relative" data-dropdown="columns">
          <button
            type="button"
            aria-expanded={open}
            aria-controls="items-columns"
            onClick={() => setOpen((v) => !v)}
            className={toolButton}
          >
            <ColumnsIcon className="size-4 text-muted-foreground" />
            {t("columns")}
            <ChevronDownIcon className="size-3.5 text-muted-foreground" />
          </button>
          {open ? (
            <ul
              id="items-columns"
              className="absolute end-0 top-full z-20 mt-2 flex w-44 flex-col rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
            >
              {ITEM_COLUMNS.map((column) => (
                <li key={column}>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={columns[column]}
                    data-column={column}
                    onClick={() => onColumns({ ...columns, [column]: !columns[column] })}
                    className="flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-4 items-center justify-center rounded border",
                        columns[column]
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border",
                      )}
                    >
                      {columns[column] ? <CheckIcon className="size-3" /> : null}
                    </span>
                    {t(`column.${column}`)}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <button type="button" onClick={onAdd} data-add-item className={cn(primaryButton, "px-5")}>
          <PlusIcon className="size-4" />
          {t("add")}
        </button>
      </div>
    </div>
  );
}

/**
 * "بنود السياسة": the clauses in order. Each has a drag handle (drag and drop, or the arrow keys
 * on the focused handle), its number, title and a two-line description that "عرض الوصف" opens,
 * plus edit and delete. While a search is typed the order cannot change (the list is partial).
 */
export function PolicyItems({
  items,
  query,
  columns,
  busy,
  onReorder,
  onEdit,
  onDelete,
  page,
}: {
  /** Which page the items belong to: the card title says so (QA A3). */
  page: "privacy" | "terms";
  items: SiteItem[];
  query: string;
  columns: Columns;
  busy: boolean;
  onReorder: (next: SiteItem[]) => void;
  onEdit: (item: SiteItem) => void;
  onDelete: (item: SiteItem) => void;
}) {
  const t = useTranslations(`${NS}.items`);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const searching = query.trim() !== "";
  const canDrag = !searching && !busy && items.length > 1;
  const shown = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => matchesItem(item, query));
  const withText = shown.filter(({ item }) => item.description);
  const allOpen = withText.length > 0 && withText.every(({ item }) => expanded.has(item.id));

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () =>
    setExpanded(allOpen ? new Set() : new Set(withText.map(({ item }) => item.id)));

  const endDrag = () => {
    setDragId(null);
    setOverId(null);
  };

  const onDragStart = (event: DragEvent<HTMLElement>, id: string) => {
    if (!canDrag) return event.preventDefault();
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
    const row = document.querySelector<HTMLElement>(`[data-item-row="${id}"]`);
    if (row) event.dataTransfer.setDragImage(row, 24, 24);
    setDragId(id);
  };

  const onDragOver = (event: DragEvent<HTMLElement>, id: string) => {
    if (!dragId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (overId !== id) setOverId(id);
  };

  const onDrop = (event: DragEvent<HTMLElement>, id: string) => {
    event.preventDefault();
    const from = dragId ?? event.dataTransfer.getData("text/plain");
    endDrag();
    if (from && from !== id) onReorder(moveTo(items, from, id));
  };

  const onHandleKey = (event: KeyboardEvent<HTMLElement>, id: string) => {
    const delta = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!delta || !canDrag) return;
    event.preventDefault();
    const next = moveBy(items, id, delta);
    if (next.some((item, i) => item.id !== items[i]?.id)) onReorder(next);
  };

  return (
    <section
      aria-labelledby="items-title"
      data-list="items"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 px-4 py-3 lg:px-5">
        <h2 id="items-title" className="text-base font-bold text-foreground">
          {t(`titles.${page}`)}
        </h2>
        <button
          type="button"
          onClick={toggleAll}
          disabled={withText.length === 0}
          aria-pressed={allOpen}
          data-expand-all
          className={cn(toolButton, "font-bold")}
        >
          {allOpen ? t("collapseAll") : t("expandAll")}
        </button>
      </header>
      <p
        id="items-hint"
        className="flex items-center gap-2 border-y border-border bg-muted/60 px-4 py-3 text-xs text-muted-foreground lg:px-5"
      >
        <DragIcon className="size-4" />
        {searching ? t("searchStopsDrag") : t("hint")}
      </p>

      {items.length === 0 ? (
        <div className="px-6 py-14 text-center" data-items-empty>
          <p className="font-bold text-foreground">{t("emptyTitle")}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t("emptyBody")}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="px-6 py-14 text-center text-sm text-muted-foreground" data-items-no-match>
          {t("noMatch", { query: query.trim() })}
        </p>
      ) : (
        <ol className="flex flex-col px-3 lg:px-4">
          {shown.map(({ item, index }) => {
            const open = expanded.has(item.id);
            return (
              <li
                key={item.id}
                data-item-row={item.id}
                data-item-title={item.title}
                onDragOver={(event) => onDragOver(event, item.id)}
                onDrop={(event) => onDrop(event, item.id)}
                className={cn(
                  "flex flex-col gap-2 border-b border-border px-1 py-4 last:border-b-0",
                  dragId === item.id && "opacity-50",
                  overId === item.id &&
                    dragId !== item.id &&
                    "rounded-lg bg-accent ring-2 ring-primary",
                )}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    draggable={canDrag}
                    onDragStart={(event) => onDragStart(event, item.id)}
                    onDragEnd={endDrag}
                    onKeyDown={(event) => onHandleKey(event, item.id)}
                    aria-disabled={!canDrag}
                    aria-label={t("drag", { title: item.title })}
                    aria-describedby="items-hint"
                    data-drag-handle={item.id}
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      canDrag
                        ? "cursor-grab hover:bg-accent active:cursor-grabbing"
                        : "cursor-not-allowed opacity-50",
                    )}
                  >
                    <DragIcon className="size-4" />
                  </button>
                  {columns.number ? (
                    <span
                      data-item-number
                      className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted px-1.5 text-xs text-muted-foreground tabular-nums"
                    >
                      {itemNumber(index)}
                    </span>
                  ) : null}
                  <h3 className="min-w-0 flex-1 truncate text-sm font-bold text-foreground">
                    {item.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => onEdit(item)}
                    disabled={busy}
                    aria-label={t("edit", { title: item.title })}
                    data-action="edit"
                    className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-info hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    <PencilIcon className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    disabled={busy}
                    aria-label={t("delete", { title: item.title })}
                    data-action="delete"
                    className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-destructive hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    <TrashIcon className="size-4" />
                  </button>
                </div>
                {columns.description && item.description ? (
                  <div
                    className={cn(
                      "flex flex-col items-start gap-1",
                      columns.number ? "ps-[4.75rem]" : "ps-9",
                    )}
                  >
                    <p
                      id={`item-text-${item.id}`}
                      data-item-description
                      data-open={open ? "true" : "false"}
                      className={cn(
                        "text-xs leading-6 whitespace-pre-line text-foreground/80",
                        !open && "line-clamp-2",
                      )}
                    >
                      {item.description}
                    </p>
                    <button
                      type="button"
                      onClick={() => toggle(item.id)}
                      aria-expanded={open}
                      aria-controls={`item-text-${item.id}`}
                      data-toggle-description
                      className="inline-flex items-center gap-1 rounded text-xs font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {open ? t("hideDescription") : t("showDescription")}
                      <ChevronDownIcon
                        className={cn("size-3.5 transition-transform", open && "rotate-180")}
                      />
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
