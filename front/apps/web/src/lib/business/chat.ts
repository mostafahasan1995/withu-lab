import "server-only";
import { cache } from "react";
import type { Locale } from "@withu/i18n";
import { mediaSrc } from "@/lib/media";
import { businessClient, getData } from "./data";
import { isRow, num, str } from "./map";

/**
 * The business owner's conversations ("المحادثات", design A17), read with the signed-in owner's
 * token (routes under `business/chats`; each only returns or changes the owner's own chats):
 * - GET    business/chats            the conversations list (newest message first), `search`
 * - GET    business/chats/:id        one conversation with its messages (also marks it read)
 * - POST   business/chats/send       a text / image message (multipart, in ./chat-backend.ts)
 * - DELETE business/chats/:id        delete the conversation (added for A17; ./chat-backend.ts)
 * The shapes mirror the user side (design A09); only the actor, token and routes differ.
 * A failing backend shows the error state, never sample data.
 */

export const BIZ_CHATS = "/api/v1/business/chats";
const BIZ_PROFILE = "/api/v1/business/profile";

export type ChatSummary = {
  id: string;
  name: string | null;
  avatar: string | null;
  /** Last message text, or null when it was an attachment only. */
  preview: string | null;
  hasMedia: boolean;
  /** Laravel timestamp of the last message; formatted on the client. */
  time: string | null;
  unread: number;
};

export type ChatUnitCard = {
  title: string | null;
  image: string | null;
  from: string | null;
  to: string | null;
  total: number | null;
};

export type ChatMessage = {
  id: string;
  text: string | null;
  image: string | null;
  mine: boolean;
  createdAt: string | null;
  read: boolean;
  /** The unit / price card attached to this message, if any. */
  unit: ChatUnitCard | null;
};

export type ChatThread = {
  id: string;
  name: string | null;
  avatar: string | null;
  messages: ChatMessage[];
};

export type ChatsResult = { state: "ok"; chats: ChatSummary[] } | { state: "error" };

export type ThreadResult =
  { state: "ok"; thread: ChatThread } | { state: "not_found" } | { state: "error" };

/** The signed-in owner's own account id (to tell their messages from the guest's). */
const myAccountId = cache(async (locale: Locale): Promise<string | null> => {
  const client = await businessClient(locale);
  if (!client) return null;
  const result = await getData(client, BIZ_PROFILE, "");
  if (!result.ok || !isRow(result.data)) return null;
  const user = isRow(result.data.user) ? result.data.user : null;
  return user ? str(user.id) : null;
});

/** The rows of a list page (the paginator's `data`, or a bare array). */
function rowsOf(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  return isRow(data) && Array.isArray(data.data) ? data.data : [];
}

/** The "other side" of a chat (the guest, from the owner's point of view). */
function counterpart(participants: unknown, myId: string | null) {
  const list = Array.isArray(participants) ? participants.filter(isRow) : [];
  const other = list.find((p) => str(p.id) && str(p.id) !== myId) ?? list[0];
  return {
    name: other ? str(other.username) : null,
    avatar: other ? mediaSrc(other.image) : null,
  };
}

function unitCardOf(query: unknown): ChatUnitCard | null {
  if (!isRow(query)) return null;
  const unit = isRow(query.unit) ? query.unit : null;
  const reservation = isRow(query.reservation_details) ? query.reservation_details : null;
  const price = reservation && isRow(reservation.price_details) ? reservation.price_details : null;
  if (!unit && !price) return null;
  return {
    title: unit ? str(unit.title) : null,
    image: unit ? mediaSrc(unit["main-image"]) : null,
    from: str(query.from),
    to: str(query.to),
    total: price ? num(price.total) : null,
  };
}

function toSummary(row: unknown, myId: string | null): ChatSummary | null {
  if (!isRow(row)) return null;
  const id = str(row.id);
  if (!id) return null;
  const last = isRow(row.last_message) ? row.last_message : {};
  const { name, avatar } = counterpart(row.participants, myId);
  return {
    id,
    name,
    avatar,
    preview: str(last.message),
    hasMedia: str(last.media) !== null,
    time: str(row.latest_message_date),
    unread: num(row.unread_messages_count) ?? 0,
  };
}

function toMessage(row: unknown, myId: string | null): ChatMessage | null {
  if (!isRow(row)) return null;
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    text: str(row.message),
    image: mediaSrc(row.media),
    mine: str(row.chat_participant_table_id) === myId && myId !== null,
    createdAt: str(row.created_at),
    read: row.is_read === true,
    unit: unitCardOf(row.message_query),
  };
}

/** The owner's conversations list. */
export async function getBizChats(locale: Locale, search?: string): Promise<ChatsResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const query = search ? `search=${encodeURIComponent(search)}&per_page=50` : "per_page=50";
  const [result, myId] = await Promise.all([
    getData(client, BIZ_CHATS, query),
    myAccountId(locale),
  ]);
  if (!result.ok) return { state: "error" };
  const chats = rowsOf(result.data).flatMap((row) => {
    const s = toSummary(row, myId);
    return s ? [s] : [];
  });
  return { state: "ok", chats };
}

/** One conversation with its messages; "not found" when it is not the owner's own chat. */
export async function getBizChat(locale: Locale, chatId: string): Promise<ThreadResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const [result, myId] = await Promise.all([
    getData(client, `${BIZ_CHATS}/${encodeURIComponent(chatId)}`, "sort=asc&per_page=200"),
    myAccountId(locale),
  ]);
  if (!result.ok) {
    return result.status === 404 || result.status === 403
      ? { state: "not_found" }
      : { state: "error" };
  }
  if (!isRow(result.data)) return { state: "error" };
  const data = result.data;
  const { name, avatar } = counterpart(data.participants, myId);
  const messages = rowsOf(data.messages).flatMap((row) => {
    const m = toMessage(row, myId);
    return m ? [m] : [];
  });
  return { state: "ok", thread: { id: chatId, name, avatar, messages } };
}
