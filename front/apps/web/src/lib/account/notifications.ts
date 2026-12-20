import "server-only";
import type { Locale } from "@withu/i18n";
import { getData } from "@/lib/business/data";
import { isRow, str, totalOf } from "@/lib/business/map";
import { ordinaryClient } from "./data";

/**
 * The user's in-app notifications ("اشعارات", design A11), read and changed with the signed-in
 * ordinary user's token (routes under `ordinaries/notification`; each only touches this user's own
 * rows):
 * - GET  ordinaries/notification            the list (newest first, Laravel paginator)
 * - GET  ordinaries/notification/readAll    mark every notification read
 * - GET  ordinaries/notification/read/:id   mark one read
 * - POST ordinaries/notification/delete     delete the given ids (`{ values: [...] }`)
 * A failing backend shows the error state, never sample data.
 */

export const NOTIFICATIONS = "/api/v1/ordinaries/notification";
/** Rows per page; the design shows one scrolling list, so we read a generous first page. */
export const NOTIFICATIONS_PER_PAGE = 30;

export type MyNotification = {
  id: string;
  title: string | null;
  body: string | null;
  /** Laravel timestamp (`created_at`); the row's relative time is formatted on the client. */
  createdAt: string | null;
  unread: boolean;
};

export type MyNotificationsResult =
  { state: "ok"; rows: MyNotification[]; total: number; unread: number } | { state: "error" };

/** One stored notification row -> the card's fields, or null when it has no id. */
function toNotification(row: unknown): MyNotification | null {
  if (!isRow(row)) return null;
  const id = str(row.id);
  if (!id) return null;
  const data = isRow(row.data) ? row.data : {};
  return {
    id,
    title: str(data.title),
    body: str(data.body),
    createdAt: str(row.created_at),
    unread: row.read_at === null || row.read_at === undefined,
  };
}

/** The rows of a notifications page (the paginator's `data`, or a bare array). */
export function notificationRowsOf(data: unknown): MyNotification[] {
  const list = Array.isArray(data)
    ? data
    : isRow(data) && Array.isArray(data.data)
      ? data.data
      : [];
  return list.flatMap((row) => {
    const mapped = toNotification(row);
    return mapped ? [mapped] : [];
  });
}

/** The user's notifications (first page). */
export async function getMyNotifications(locale: Locale): Promise<MyNotificationsResult> {
  const client = await ordinaryClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, NOTIFICATIONS, `per_page=${NOTIFICATIONS_PER_PAGE}`);
  if (!result.ok) return { state: "error" };
  const rows = notificationRowsOf(result.data);
  const total = (isRow(result.data) ? totalOf(result.data) : null) ?? rows.length;
  const unread = rows.filter((row) => row.unread).length;
  return { state: "ok", rows, total, unread };
}
