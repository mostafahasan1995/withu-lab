import { describe, expect, it, vi } from "vitest";
import {
  backendQuery,
  displayPhone,
  filtersOfHref,
  messagesHref,
  messagesOf,
  parseMessagesQuery,
  receivedAt,
  safeBack,
  toMessage,
  type ContactMessage,
} from "@/lib/contact-messages/messages";
import { countOf, render } from "@/test/render";
import { MessageDialog } from "./message-dialog";
import { MessagesFilters } from "./messages-filters";
import { MessagesEmpty, MessagesTable } from "./messages-table";

vi.mock("@/i18n/navigation", () => import("@/test/navigation-mock"));

const A = "6f1c1a52-0d7e-4d0b-9d8f-2b7f0f0c1a11";
const B = "8a2b3c4d-1e2f-4a5b-8c6d-7e8f9a0b1c2d";

const row = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  name: "سارة أحمد",
  email: "sara@example.com",
  phone: "966551234567",
  message: "أحتاج مساعدة\nفي الحجز",
  read_at: null,
  is_read: false,
  created_at: "2026-12-14T09:30:00.000000Z",
  ...over,
});

describe("contact messages: rows and URL state", () => {
  it("reads a backend row; the phone shows as +966", () => {
    expect(toMessage(row(A))).toEqual({
      id: A,
      name: "سارة أحمد",
      email: "sara@example.com",
      phone: "966551234567",
      message: "أحتاج مساعدة\nفي الحجز",
      read: false,
      createdAt: "2026-12-14T09:30:00.000000Z",
    });
    expect(toMessage({ ...row(A), is_read: true })?.read).toBe(true);
    expect(toMessage({ id: "x" })).toBeNull();
    expect(displayPhone("966551234567")).toBe("+966 551234567");
    expect(displayPhone(null)).toBeNull();
    expect(displayPhone("0551234567")).toBe("0551234567");
  });

  it("reads the backend page", () => {
    const list = messagesOf(
      { current_page: 2, last_page: 3, per_page: 10, total: 21, data: [row(A), { id: "bad" }] },
      2,
    );
    expect(list).toMatchObject({ total: 21, page: 2, lastPage: 3, perPage: 10 });
    expect(list.rows.map((m) => m.id)).toEqual([A]);
    expect(messagesOf(null, 1)).toEqual({ rows: [], total: 0, page: 1, lastPage: 1, perPage: 10 });
  });

  it("shows the time in Riyadh", () => {
    expect(receivedAt("2026-12-14T21:30:00.000000Z")).toEqual({ day: "15/12/2026", time: "00:30" });
    expect(receivedAt(null)).toBeNull();
  });

  it("parses and builds the page URL; invalid values are dropped", () => {
    expect(
      parseMessagesQuery({
        q: " sara ",
        status: "unread",
        page: "2",
        message: A,
        notice: "deleted",
      }),
    ).toEqual({
      q: "sara",
      status: "unread",
      page: 2,
      dialog: { kind: "view", id: A },
      notice: "deleted",
    });
    expect(parseMessagesQuery({ status: "x", page: "-1", delete: "nope", notice: "x" })).toEqual({
      q: "",
      status: null,
      page: 1,
      dialog: null,
      notice: null,
    });
    expect(parseMessagesQuery({ delete: B }).dialog).toEqual({ kind: "delete", id: B });
    const filters = { q: "sara", status: "read" as const, page: 3 };
    expect(messagesHref(filters, { message: A })).toBe(
      `/settings/contact-messages?q=sara&status=read&page=3&message=${A}`,
    );
    expect(messagesHref({ q: "", status: null, page: 1 })).toBe("/settings/contact-messages");
    expect(filtersOfHref(messagesHref(filters))).toEqual(filters);
    expect(backendQuery(filters)).toBe("page=3&per_page=10&search=sara&status=read");
    expect(safeBack("/settings/contact-messages?page=2")).toBe("/settings/contact-messages?page=2");
    expect(safeBack("https://evil.example")).toBe("/settings/contact-messages");
  });
});

const message = (id: string, read: boolean, name = "سارة أحمد"): ContactMessage => ({
  id,
  name,
  email: read ? null : "sara@example.com",
  phone: "966551234567",
  message: "مرحبا",
  read,
  createdAt: "2026-12-14T09:30:00.000000Z",
});

describe("contact messages: table", () => {
  const filters = { q: "", status: null, page: 1 };

  it("lists name, e-mail, phone, date and read state; links open and delete", () => {
    const html = render(
      <MessagesTable
        list={{
          rows: [message(A, false), message(B, true, "Omar")],
          total: 2,
          page: 1,
          lastPage: 1,
          perPage: 10,
        }}
        filters={filters}
      />,
    );
    expect(html).toContain("1–2 من 2");
    for (const head of ["الاسم", "البريد الإلكتروني", "رقم الجوال", "التاريخ", "الحالة"]) {
      expect(html).toContain(head);
    }
    expect(html).toContain("sara@example.com");
    expect(html).toContain("+966 551234567");
    expect(html).toContain("14/12/2026");
    expect(html).toContain("12:30");
    expect(html).toContain(`href="/settings/contact-messages?message=${A}"`);
    expect(html).toContain(`href="/settings/contact-messages?delete=${B}"`);
    expect(countOf(html, 'data-read="unread"')).toBeGreaterThanOrEqual(2);
    expect(html).toContain("غير مقروءة");
    expect(html).toContain("مقروءة");
    // One page only: no pagination.
    expect(html).not.toContain("صفحات الرسائل");
  });

  it("pages keep the filters", () => {
    const html = render(
      <MessagesTable
        list={{ rows: [message(A, false)], total: 25, page: 2, lastPage: 3, perPage: 10 }}
        filters={{ q: "sara", status: "unread", page: 2 }}
      />,
    );
    expect(html).toContain("صفحات الرسائل");
    expect(html).toContain('href="/settings/contact-messages?q=sara&amp;status=unread&amp;page=3"');
  });

  it("tabs and search; empty states; English", () => {
    const tabs = render(<MessagesFilters query={{ q: "x", status: "unread" }} />);
    expect(tabs).toMatch(
      /data-status-tab="unread"[^>]*aria-current="page"|aria-current="page"[^>]*data-status-tab="unread"/,
    );
    expect(tabs).toContain('name="status" value="unread"');
    expect(render(<MessagesEmpty filtered={false} clearHref="/x" />)).toContain(
      "لا توجد رسائل بعد",
    );
    expect(render(<MessagesEmpty filtered clearHref="/x" />)).toContain("مسح البحث والفلتر");
    expect(render(<MessagesFilters query={{ q: "", status: null }} />, "en")).toContain("Unread");
  });
});

describe("contact messages: dialog", () => {
  it("shows the whole message with its sender, and the delete link", () => {
    const html = render(
      <MessageDialog
        result={{ state: "ok", message: { ...message(A, true), message: "سطر\nسطر ثانٍ" } }}
        closeHref="/settings/contact-messages"
        deleteHref={`/settings/contact-messages?delete=${A}`}
      />,
    );
    expect(html).toContain("رسالة من سارة أحمد");
    expect(html).toContain("وصلت في 14/12/2026 12:30");
    expect(html).toContain("سطر\nسطر ثانٍ");
    expect(html).toContain(`href="/settings/contact-messages?delete=${A}"`);
    expect(html).toContain('data-dialog="message"');
  });

  it("a deleted message says so", () => {
    const html = render(
      <MessageDialog result={{ state: "not_found" }} closeHref="/x" deleteHref="/y" />,
    );
    expect(html).toContain("الرسالة غير موجودة");
  });
});
