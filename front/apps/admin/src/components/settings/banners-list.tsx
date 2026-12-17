"use client";

import type { Locale } from "@withu/i18n";
import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { rankBannersAction } from "@/lib/settings/banners-actions";
import {
  bannersHref,
  moveId,
  orderLabel,
  plainTitle,
  sameOrder,
  type Banner,
} from "@/lib/settings/banners";
import { GripIcon, ImageIcon, PencilIcon, TrashIcon } from "./settings-icons";

type Status = "idle" | "saving" | "saved" | "failed";

const iconButton =
  "flex size-[2.125rem] shrink-0 items-center justify-center rounded-lg border border-border bg-card transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The banners card (design banners-s): count, drag hint, one row per banner in display order
 * (order number, image, title and description, slider chip, edit and delete) and "عرض 3 من أصل
 * 3". A row is moved by dragging its handle (mouse, pen or touch) or with the arrow keys on the
 * handle; the new order is saved at once (admin/Banner/updateRanking) and the public
 * Banner/active follows it. While a search is on, only the full list can be reordered.
 */
export function BannersList({ rows, total, q }: { rows: Banner[]; total: number; q: string }) {
  const t = useTranslations("admin.banners.list");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const list = useRef<HTMLOListElement>(null);
  const [order, setOrder] = useState<readonly string[]>(() => rows.map((row) => row.id));
  const [shown, setShown] = useState(rows);
  // The row being dragged (for its look) and, for the handlers, the drag itself and the
  // order it has reached.
  const [dragId, setDragId] = useState<string | null>(null);
  const drag = useRef<{ id: string; start: readonly string[]; order: readonly string[] } | null>(
    null,
  );
  const [status, setStatus] = useState<Status>("idle");
  const [announce, setAnnounce] = useState("");
  // True from a saved order until the refreshed rows arrive: no new drag meanwhile, so the
  // refresh cannot reset a row that is being dragged.
  const [refreshing, setRefreshing] = useState(false);
  const [, startSaving] = useTransition();

  // New rows from the server (after a save or a search): start from their order.
  if (shown !== rows) {
    setShown(rows);
    setOrder(rows.map((row) => row.id));
    setRefreshing(false);
  }

  const byId = new Map(rows.map((row) => [row.id, row]));
  const ordered = order.map((id) => byId.get(id)).filter((row): row is Banner => Boolean(row));
  const canReorder = !q && rows.length > 1 && status !== "saving" && !refreshing;

  const save = (next: readonly string[], previous: readonly string[]) => {
    setStatus("saving");
    startSaving(async () => {
      const result = await rankBannersAction(locale, [...next]);
      if (result.ok) {
        setStatus("saved");
        setRefreshing(true);
        router.refresh();
      } else {
        setOrder(previous);
        setStatus("failed");
      }
    });
  };

  /** Index the dragged row goes to: the rows (not itself) whose middle is above the pointer. */
  const targetIndex = (id: string, y: number) => {
    let index = 0;
    for (const el of list.current?.querySelectorAll<HTMLElement>("[data-banner-row]") ?? []) {
      if (el.dataset.bannerRow === id) continue;
      const box = el.getBoundingClientRect();
      if (y > box.top + box.height / 2) index += 1;
    }
    return index;
  };

  // The pointer is captured by the list, not by the handle: React moves the dragged row's
  // node when the order changes, and a moved node loses its pointer capture.
  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>, id: string) => {
    if (!canReorder || event.button !== 0 || !list.current) return;
    event.preventDefault();
    list.current.setPointerCapture(event.pointerId);
    drag.current = { id, start: order, order };
    setDragId(id);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLOListElement>) => {
    const current = drag.current;
    if (!current) return;
    const next = moveId(current.order, current.id, targetIndex(current.id, event.clientY));
    if (next === current.order) return;
    current.order = next;
    setOrder(next);
  };
  const onPointerEnd = () => {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    setDragId(null);
    const { id, start, order: next } = current;
    if (sameOrder(next, start)) return;
    const banner = byId.get(id);
    setAnnounce(
      t("moved", { title: plainTitle(banner?.title ?? ""), position: next.indexOf(id) + 1 }),
    );
    save(next, start);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (!canReorder || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    const from = order.indexOf(id);
    const next = moveId(order, id, event.key === "ArrowUp" ? from - 1 : from + 1);
    if (next === order) return;
    setOrder(next);
    setAnnounce(
      t("moved", { title: plainTitle(byId.get(id)?.title ?? ""), position: next.indexOf(id) + 1 }),
    );
    save(next, order);
  };

  const statusText =
    status === "saving"
      ? t("saving")
      : status === "saved"
        ? t("saved")
        : status === "failed"
          ? t("rankFailed")
          : "";

  return (
    <section
      aria-labelledby="banners-list-title"
      className="overflow-hidden rounded-xl border border-border bg-card"
      data-banners-list="true"
    >
      <div className="flex items-center gap-3 px-4 py-4 sm:px-5">
        <h2 id="banners-list-title" className="flex-1 text-base font-bold text-foreground">
          {t("title")}
        </h2>
        <span className="text-xs text-muted-foreground" data-banners-count={total}>
          {t("count", { count: total })}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-y border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground sm:px-5">
        <GripIcon className="size-4 shrink-0" />
        <span className="flex-1">{q ? t("searchHint") : t("dragHint")}</span>
        <span
          role="status"
          className={cn("font-bold", status === "failed" ? "text-destructive" : "text-primary")}
          data-rank-status={status}
        >
          {statusText}
        </span>
      </div>
      <p className="sr-only" aria-live="assertive">
        {announce}
      </p>

      {ordered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-6 py-14 text-center" data-banners-empty>
          <p className="font-bold text-foreground">{q ? t("noMatch") : t("empty")}</p>
          {q ? (
            <Link href={bannersHref("")} className="text-sm font-bold text-primary hover:underline">
              {t("clearSearch")}
            </Link>
          ) : (
            <p className="text-sm text-muted-foreground">{t("emptyBody")}</p>
          )}
        </div>
      ) : (
        <ol
          ref={list}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onLostPointerCapture={onPointerEnd}
          className={cn("flex flex-col", dragId && "select-none")}
        >
          {ordered.map((banner, index) => {
            const dragging = dragId === banner.id;
            const title = plainTitle(banner.title);
            return (
              <li
                key={banner.id}
                data-banner-row={banner.id}
                className={cn(
                  "relative flex items-center gap-3 border-b border-border px-4 py-3 transition-colors sm:gap-4 sm:px-5",
                  dragging && "z-10 bg-accent shadow-md",
                )}
              >
                <div className="flex shrink-0 flex-col items-center gap-1">
                  <span
                    className="text-[0.6875rem] text-muted-foreground"
                    aria-label={t("order", { order: index + 1 })}
                    data-banner-order
                  >
                    {orderLabel(index)}
                  </span>
                  <button
                    type="button"
                    aria-label={t("handle", { title })}
                    aria-disabled={!canReorder || undefined}
                    data-drag-handle={banner.id}
                    onPointerDown={(event) => onPointerDown(event, banner.id)}
                    onKeyDown={(event) => onKeyDown(event, banner.id)}
                    className={cn(
                      "flex size-6 touch-none items-center justify-center rounded text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      canReorder
                        ? "cursor-grab hover:bg-muted active:cursor-grabbing"
                        : "opacity-50",
                    )}
                  >
                    <GripIcon className="size-4" />
                  </button>
                </div>
                {banner.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- same-origin /media URL
                  <img
                    src={banner.image}
                    alt=""
                    className="h-[3.25rem] w-[4.25rem] shrink-0 rounded-md object-cover"
                  />
                ) : (
                  <span className="flex h-[3.25rem] w-[4.25rem] shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <ImageIcon className="size-5" />
                  </span>
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="truncate text-sm font-bold text-foreground" data-banner-title>
                    {title}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{banner.description}</p>
                </div>
                <span
                  className="hidden shrink-0 rounded-full bg-accent px-4 py-1 text-[0.6875rem] font-bold text-primary sm:inline-flex sm:me-3"
                  data-banner-slider={banner.slider}
                >
                  {t("slider", { number: banner.slider })}
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={bannersHref(q, { edit: banner.id })}
                    scroll={false}
                    aria-label={t("edit", { title })}
                    data-action="edit"
                    className={cn(iconButton, "text-info hover:bg-info/10")}
                  >
                    <PencilIcon className="size-4" />
                  </Link>
                  <Link
                    href={bannersHref(q, { delete: banner.id })}
                    scroll={false}
                    aria-label={t("delete", { title })}
                    data-action="delete"
                    className={cn(iconButton, "text-destructive hover:bg-destructive/10")}
                  >
                    <TrashIcon className="size-4" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <p className="px-4 py-4 text-xs text-muted-foreground sm:px-5" data-banners-showing>
        {t("showing", { shown: ordered.length, total })}
      </p>
    </section>
  );
}
