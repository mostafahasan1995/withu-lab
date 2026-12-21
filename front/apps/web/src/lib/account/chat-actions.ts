"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { isUuid } from "@/lib/business/query";
import { ordinaryClient } from "./data";
import { removeChat, sendMessage } from "./chat-backend";
import { imageProblem, MESSAGE_MAX, type SendState } from "./chat-compose";

/**
 * Server actions of the conversations screen (design A09). Each one calls the backend with the
 * signed-in ordinary user's token, so it only ever touches this user's own chats. The composer's
 * constants and types live in ./chat-compose (a "use server" file may export only async functions).
 */

const localeOf = (value: unknown): Locale => (isLocale(value) ? value : defaultLocale);
const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** "إرسال" of the composer: a text and/or image message. */
export async function sendMyMessageAction(prev: SendState, form: FormData): Promise<SendState> {
  const seq = (prev.seq ?? 0) + 1;
  const locale = localeOf(form.get("locale"));
  const chatId = text(form, "chat_id");
  const message = text(form, "message").trim().slice(0, MESSAGE_MAX);
  const media = form.get("media");
  const file = media instanceof File && (media.size > 0 || media.name !== "") ? media : null;
  if (!isUuid(chatId)) return { ok: false, error: "session", seq };
  if (!message && !file) return { ok: false, error: "empty", seq };
  if (file) {
    const problem = imageProblem(file);
    if (problem) return { ok: false, error: problem, seq };
  }
  const client = await ordinaryClient(locale);
  if (!client) return { ok: false, error: "session", seq };
  const body = new FormData();
  body.append("chat_id", chatId);
  if (message) body.append("message", message);
  if (file) body.append("media", file, file.name);
  const sent = await sendMessage(client, body);
  if (!sent.ok) return { ok: false, error: sent.status === 401 ? "session" : "backend", seq };
  return { ok: true, seq };
}

export type DeleteChatResult = { ok: boolean };

/** "تأكيد" of the delete-conversation modal. */
export async function deleteMyChatAction(
  locale: string,
  chatId: string,
): Promise<DeleteChatResult> {
  if (!isUuid(chatId)) return { ok: false };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false };
  return { ok: await removeChat(client, chatId) };
}
