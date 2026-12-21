import { settingsRoutes } from "@/components/shell/nav";

/**
 * "رسائل تواصل معنا" (no design: the admin's list pages pattern). Messages of the website's
 * contact form, backend withunew-back src/cms/contact-messages (admin token):
 * - GET    /admin/contact-us/messages?page=&per_page=&search=&status=read|unread   newest first
 * - GET    /admin/contact-us/messages/:id   one message; the first open marks it read
 * - DELETE /admin/contact-us/messages/:id
 * Pure helpers: the backend rows, the URL state of the page and the backend query.
 */

export type ContactMessage = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  message: string;
  read: boolean;
  /** Backend timestamp (ISO). */
  createdAt: string | null;
};

export type MessagesList = {
  rows: ContactMessage[];
  total: number;
  page: number;
  lastPage: number;
  perPage: number;
};

export const MESSAGE_STATUSES = ["unread", "read"] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export type MessagesDialog = { kind: "view"; id: string } | { kind: "delete"; id: string } | null;

export const MESSAGE_NOTICES = ["deleted"] as const;
export type MessageNotice = (typeof MESSAGE_NOTICES)[number];

export type MessagesQuery = {
  q: string;
  status: MessageStatus | null;
  page: number;
  dialog: MessagesDialog;
  notice: MessageNotice | null;
};

/** Rows per page of the table. */
export const PER_PAGE = 10;
const MAX_PAGE = 100_000;

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export function toMessage(row: unknown): ContactMessage | null {
  if (!isRow(row) || !isUuid(row.id)) return null;
  return {
    id: row.id,
    name: text(row.name) ?? "-",
    email: text(row.email),
    phone: text(row.phone),
    message: typeof row.message === "string" ? row.message : "",
    read: row.is_read === true || text(row.read_at) !== null,
    createdAt: text(row.created_at),
  };
}

const int = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isInteger(v) && v > 0 ? v : fallback;

/** The Laravel-style page of the backend. */
export function messagesOf(data: unknown, page: number): MessagesList {
  const body = isRow(data) ? data : {};
  const rows = (Array.isArray(body.data) ? body.data : [])
    .map(toMessage)
    .filter((m): m is ContactMessage => m !== null);
  return {
    rows,
    total: typeof body.total === "number" ? body.total : rows.length,
    page: int(body.current_page, page),
    lastPage: int(body.last_page, 1),
    perPage: int(body.per_page, PER_PAGE),
  };
}

const riyadh = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Riyadh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** A backend timestamp in app time (Asia/Riyadh): `{ day: "14/12/2026", time: "12:30" }`, or null. */
export function receivedAt(iso: string | null): { day: string; time: string } | null {
  const date = iso ? new Date(iso.replace(/(\.\d{3})\d+Z$/, "$1Z")) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  const parts = riyadh.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return {
    day: `${part("day")}/${part("month")}/${part("year")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

/** A stored phone `9665XXXXXXXX` as `+966 5XXXXXXXX`; anything else as it is. */
export function displayPhone(phone: string | null): string | null {
  if (!phone) return null;
  const match = /^9665(\d{8})$/.exec(phone);
  return match ? `+966 5${match[1]}` : phone;
}

export type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** URL search params -> the page state. Anything invalid is dropped, never an error. */
export function parseMessagesQuery(params: SearchParams): MessagesQuery {
  const status = first(params.status);
  const page = Number.parseInt(first(params.page), 10);
  const view = first(params.message);
  const del = first(params.delete);
  const notice = first(params.notice);
  return {
    q: first(params.q).trim().slice(0, 100),
    status: (MESSAGE_STATUSES as readonly string[]).includes(status)
      ? (status as MessageStatus)
      : null,
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
    dialog: isUuid(view)
      ? { kind: "view", id: view }
      : isUuid(del)
        ? { kind: "delete", id: del }
        : null,
    notice: (MESSAGE_NOTICES as readonly string[]).includes(notice)
      ? (notice as MessageNotice)
      : null,
  };
}

type HrefState = Pick<MessagesQuery, "q" | "status" | "page">;

/** The page with these filters, plus an open message, a delete question or a notice. */
export function messagesHref(
  f: HrefState,
  extra: { message?: string; delete?: string; notice?: MessageNotice } = {},
): string {
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.status) params.set("status", f.status);
  if (f.page > 1) params.set("page", String(f.page));
  if (extra.message) params.set("message", extra.message);
  if (extra.delete) params.set("delete", extra.delete);
  if (extra.notice) params.set("notice", extra.notice);
  const query = params.toString();
  const path = settingsRoutes.contactMessages;
  return query ? `${path}?${query}` : path;
}

/** Query string of `GET /admin/contact-us/messages`. */
export function backendQuery(f: HrefState): string {
  const params = new URLSearchParams();
  params.set("page", String(f.page));
  params.set("per_page", String(PER_PAGE));
  if (f.q) params.set("search", f.q);
  if (f.status) params.set("status", f.status);
  return params.toString();
}

/** Same-page path to come back to after a delete (anything else: the plain list). */
export function safeBack(value: unknown): string {
  const path = settingsRoutes.contactMessages;
  return typeof value === "string" && (value === path || value.startsWith(`${path}?`))
    ? value
    : path;
}

/** The filters of a page path made by `messagesHref` (for the way back after a delete). */
export function filtersOfHref(href: string): HrefState {
  const params = new URLSearchParams(href.split("?")[1] ?? "");
  const query = parseMessagesQuery(Object.fromEntries(params.entries()));
  return { q: query.q, status: query.status, page: query.page };
}
