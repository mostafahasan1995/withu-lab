import "server-only";
import type { Locale } from "@withu/i18n";
import { getData, settingsClient } from "@/lib/settings/backend";
import {
  backendQuery,
  isUuid,
  messagesOf,
  toMessage,
  type ContactMessage,
  type MessagesList,
  type MessagesQuery,
} from "./messages";

export const MESSAGES_API = "/api/v1/admin/contact-us/messages";

export type MessagesResult = ({ state: "ok" } & MessagesList) | { state: "error" };
export type MessageResult =
  { state: "ok"; message: ContactMessage } | { state: "not_found" } | { state: "error" };

/** One page of messages (newest first) with the search and the read / unread filter. */
export async function getMessages(
  locale: Locale,
  query: Pick<MessagesQuery, "q" | "status" | "page">,
): Promise<MessagesResult> {
  const client = await settingsClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, MESSAGES_API, backendQuery(query));
  return result.ok ? { state: "ok", ...messagesOf(result.data, query.page) } : { state: "error" };
}

/** One message; reading it marks it read on the backend (the first time). */
export async function openMessage(locale: Locale, id: string): Promise<MessageResult> {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await settingsClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${MESSAGES_API}/${id}`);
  if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
  const message = toMessage(result.data);
  return message ? { state: "ok", message } : { state: "not_found" };
}
