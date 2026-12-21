import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBizChat, getBizChats } from "./chat";

/** Fake backend: `path?query` -> the envelope's `data`, or an HTTP status for an error. */
const backend = vi.hoisted(() => {
  const state = { routes: {} as Record<string, unknown>, calls: [] as string[] };
  const client = {
    GET: async (path: string, init: { querySerializer: () => string }) => {
      const query = init.querySerializer();
      const key = query ? `${path}?${query}` : path;
      state.calls.push(key);
      const hit = state.routes[key];
      if (hit === undefined || typeof hit === "number") {
        const status = typeof hit === "number" ? hit : 500;
        return { data: { success: false }, response: { ok: false, status } };
      }
      return { data: { success: true, message: "ok", data: hit }, response: { ok: true } };
    },
  };
  return { state, client, session: { current: null as null | { actor: string } } };
});

vi.mock("@withu/auth", () => ({
  readSession: async () =>
    backend.session.current && { ...backend.session.current, accessToken: "t" },
}));
vi.mock("@/lib/auth", () => ({ api: () => backend.client, sessionConfig: () => ({}) }));
// mediaSrc just prefixes the same-origin proxy; keep the raw path for the assertions.
vi.mock("@/lib/media", () => ({ mediaSrc: (v: unknown) => (typeof v === "string" ? v : null) }));

const CHATS = "/api/v1/business/chats";
const PROFILE = "/api/v1/business/profile";
const ME = "0b6c1c9e-0000-4000-8000-0000000000aa";
const GUEST = "0b6c1c9e-0000-4000-8000-0000000000bb";
const CHAT = "0b6c1c9e-0000-4000-8000-0000000000c1";

beforeEach(() => {
  backend.state.routes = {};
  backend.state.calls = [];
  backend.session.current = { actor: "business" };
  backend.state.routes[PROFILE] = { user: { id: ME, username: "Owner Co" } };
});

describe("without a business session", () => {
  it("never calls the backend and shows the error state", async () => {
    backend.session.current = { actor: "ordinary" };
    expect(await getBizChats("ar")).toEqual({ state: "error" });
    expect(await getBizChat("ar", CHAT)).toEqual({ state: "error" });
    expect(backend.state.calls).toEqual([]);
  });
});

describe("getBizChats", () => {
  it("maps rows: counterpart (the guest), preview, time and unread", async () => {
    backend.state.routes[`${CHATS}?per_page=50`] = [
      {
        id: CHAT,
        latest_message_date: "2026-12-20 10:42:00",
        unread_messages_count: 3,
        last_message: { message: "أهلاً بك", media: null },
        participants: [
          { id: ME, username: "Owner Co", image: null },
          { id: GUEST, username: "محمد أحمد", image: "a.png" },
        ],
      },
    ];
    const res = await getBizChats("ar");
    expect(res).toEqual({
      state: "ok",
      chats: [
        {
          id: CHAT,
          name: "محمد أحمد",
          avatar: "a.png",
          preview: "أهلاً بك",
          hasMedia: false,
          time: "2026-12-20 10:42:00",
          unread: 3,
        },
      ],
    });
  });

  it("marks an attachment-only last message and forwards the search query", async () => {
    backend.state.routes[`${CHATS}?search=%D9%85&per_page=50`] = [
      {
        id: CHAT,
        last_message: { message: null, media: "img.png" },
        participants: [{ id: GUEST, username: "Guest" }],
      },
    ];
    const res = await getBizChats("ar", "م");
    expect(res.state).toBe("ok");
    if (res.state !== "ok") return;
    expect(res.chats[0]).toMatchObject({ preview: null, hasMedia: true });
  });

  it("shows the error state when the list fails", async () => {
    backend.state.routes[`${CHATS}?per_page=50`] = 500;
    expect(await getBizChats("ar")).toEqual({ state: "error" });
  });
});

describe("getBizChat", () => {
  it("maps messages: mine vs the guest, read state and the unit card", async () => {
    backend.state.routes[`${CHATS}/${CHAT}?sort=asc&per_page=200`] = {
      id: CHAT,
      participants: [
        { id: ME, username: "Owner Co" },
        { id: GUEST, username: "محمد أحمد", image: "a.png" },
      ],
      messages: [
        {
          id: "m1",
          message: "أهلاً بك",
          media: null,
          chat_participant_table_id: GUEST,
          created_at: "2026-12-20 10:42:00",
          is_read: true,
          message_query: {
            from: "2026-12-12",
            to: "2026-12-15",
            unit: { title: "شاليه النخيل الفاخر", "main-image": "unit.png" },
            reservation_details: { price_details: { total: 1583 } },
          },
        },
        {
          id: "m2",
          message: "ممتاز",
          media: null,
          chat_participant_table_id: ME,
          created_at: "2026-12-20 10:43:00",
          is_read: false,
          message_query: null,
        },
      ],
    };
    const res = await getBizChat("ar", CHAT);
    expect(res.state).toBe("ok");
    if (res.state !== "ok") return;
    expect(res.thread.name).toBe("محمد أحمد");
    expect(res.thread.messages).toHaveLength(2);
    const [incoming, outgoing] = res.thread.messages;
    expect(incoming).toMatchObject({ text: "أهلاً بك", mine: false, read: true });
    expect(incoming?.unit).toEqual({
      title: "شاليه النخيل الفاخر",
      image: "unit.png",
      from: "2026-12-12",
      to: "2026-12-15",
      total: 1583,
    });
    expect(outgoing).toMatchObject({ text: "ممتاز", mine: true, read: false, unit: null });
  });

  it("is not_found for a chat of others (403) or a missing one (404)", async () => {
    backend.state.routes[`${CHATS}/${CHAT}?sort=asc&per_page=200`] = 403;
    expect(await getBizChat("ar", CHAT)).toEqual({ state: "not_found" });
    backend.state.routes[`${CHATS}/${CHAT}?sort=asc&per_page=200`] = 404;
    expect(await getBizChat("ar", CHAT)).toEqual({ state: "not_found" });
  });

  it("is the error state on a server failure", async () => {
    backend.state.routes[`${CHATS}/${CHAT}?sort=asc&per_page=200`] = 500;
    expect(await getBizChat("ar", CHAT)).toEqual({ state: "error" });
  });
});
