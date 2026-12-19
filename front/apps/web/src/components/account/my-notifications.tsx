"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import type { IconProps } from "@/components/business/icons";
import { BellIcon } from "@/components/business/shell/nav-icons";
import { ListError } from "@/components/business/customers/list-parts";
import { useRouter } from "@/i18n/navigation";
import {
  deleteNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/lib/account/actions";
import { accountRoutes } from "@/lib/account/routes";
import type { MyNotification } from "@/lib/account/notifications";

/**
 * "اشعارات" (design A11): the user's notifications inbox. Header with the unread count, "تعليم الكل
 * كمقروء" and, for the checked rows, "حذف المحدد". Each row shows the bell, title, body, its relative
 * time and an unread dot; a click marks it read. Reads come from the page; every change calls the
 * backend with the user's token (src/lib/account/actions.ts) and then refreshes.
 */

function CheckIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="m5 12.5 4 4 10-10" />
    </svg>
  );
}

function TrashIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M4 7h16M10 11v6M14 11v6M5 7l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
    </svg>
  );
}

/** Relative time ("قبل ٥ دقائق"), oldest sensible unit. Formatted on the client (hydration safe). */
function relativeTime(iso: string | null, locale: string): string {
  if (!iso) return "";
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "";
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const diff = then - Date.now();
  const abs = Math.abs(diff);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (abs < minute) return rtf.format(Math.round(diff / 1000), "second");
  if (abs < hour) return rtf.format(Math.round(diff / minute), "minute");
  if (abs < day) return rtf.format(Math.round(diff / hour), "hour");
  if (abs < 30 * day) return rtf.format(Math.round(diff / day), "day");
  return rtf.format(Math.round(diff / (30 * day)), "month");
}

export function MyNotifications({ initial }: { initial: MyNotification[] }) {
  const t = useTranslations("web.userDashboard.notifications");
  const locale = useLocale();
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [pending, start] = useTransition();

  const unread = useMemo(() => rows.filter((row) => row.unread).length, [rows]);
  const allSelected = rows.length > 0 && selected.size === rows.length;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected((prev) => (prev.size === rows.length ? new Set() : new Set(rows.map((r) => r.id))));

  const markRead = (id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row || !row.unread) return;
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, unread: false } : r)));
    start(async () => {
      await markNotificationReadAction(locale, id);
      router.refresh();
    });
  };

  const markAll = () => {
    if (unread === 0) return;
    setRows((prev) => prev.map((r) => ({ ...r, unread: false })));
    start(async () => {
      await markAllNotificationsReadAction(locale);
      router.refresh();
    });
  };

  const deleteSelected = () => {
    const ids = [...selected];
    if (!ids.length) return;
    setRows((prev) => prev.filter((r) => !selected.has(r.id)));
    setSelected(new Set());
    start(async () => {
      await deleteNotificationsAction(locale, ids);
      router.refresh();
    });
  };

  return (
    <section
      aria-label={t("title")}
      data-card="my-notifications"
      className="flex flex-col rounded-2xl border border-border bg-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-bold text-foreground">{t("title")}</h2>
          <span
            data-testid="unread-pill"
            className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary"
          >
            {t("unreadPill", { count: unread })}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={deleteSelected}
            disabled={pending || selected.size === 0}
            data-action="delete-selected"
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold text-destructive hover:bg-destructive/10 disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <TrashIcon className="size-4" />
            {t("deleteSelected")}
          </button>
          <button
            type="button"
            onClick={markAll}
            disabled={pending || unread === 0}
            data-action="read-all"
            className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <CheckIcon className="size-4" />
            {t("readAll")}
          </button>
        </div>
      </header>

      {rows.length === 0 ? (
        <div
          data-testid="notifications-empty"
          className="flex flex-col items-center gap-2 px-6 py-16 text-center"
        >
          <span className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <BellIcon className="size-6" />
          </span>
          <p className="text-base font-bold text-foreground">{t("empty.title")}</p>
          <p className="text-sm text-muted-foreground">{t("empty.body")}</p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 border-b border-border px-5 py-2">
            <input
              id="notifications-select-all"
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              className="size-4 rounded border-border text-primary accent-primary focus-visible:ring-2 focus-visible:ring-ring"
            />
            <label
              htmlFor="notifications-select-all"
              className="text-xs font-medium text-muted-foreground"
            >
              {t("selectAll")}
            </label>
          </div>
          <ul className="divide-y divide-border">
            {rows.map((row) => (
              <li
                key={row.id}
                data-notification={row.id}
                data-unread={row.unread ? "true" : "false"}
                className={cn(
                  "flex items-center justify-between gap-4 px-5 py-4 transition-colors",
                  row.unread && "bg-primary/[0.03]",
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => markRead(row.id)}
                    data-action="read"
                    className="flex min-w-0 flex-1 items-center gap-3 text-start"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-foreground">
                        {row.title ?? t("fallbackTitle")}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {row.body ?? ""}
                      </span>
                    </span>
                  </button>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <BellIcon className="size-4" />
                  </span>
                  <input
                    type="checkbox"
                    checked={selected.has(row.id)}
                    onChange={() => toggle(row.id)}
                    aria-label={t("selectRow")}
                    data-action="select"
                    className="size-4 shrink-0 rounded border-border text-primary accent-primary focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <time
                    className="whitespace-nowrap text-xs text-muted-foreground"
                    suppressHydrationWarning
                  >
                    {relativeTime(row.createdAt, locale)}
                  </time>
                  {row.unread ? (
                    <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

export function MyNotificationsError() {
  const t = useTranslations("web.userDashboard.notifications");
  return <ListError title={t("error")} retryHref={accountRoutes.notifications} />;
}
