"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { imageProblem, MESSAGE_MAX, type SendState } from "@/lib/account/chat-compose";
import { isUuid } from "./query";
import { businessClient } from "./data";
import { removeBizChat, sendBizMessage } from "./chat-backend";

/**
 * Server actions of the business conversations screen (design A17). Each one calls the backend with
 * the signed-in owner's token, so it only ever touches the owner's own chats. The composer's
 * constants and types are shared with the user side (./lib/account/chat-compose); the message rule
 * is identical.
 */

const localeOf = (value: unknown): Locale => (isLocale(value) ? value : defaultLocale);
const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** "إرسال" of the composer: a text and/or image message. */
export async function sendBizMessageAction(prev: SendState, form: FormData): Promise<SendState> {
  const seq = (prev.seq ?? 0) + 1;
  const locale = localeOf(form.get("locale"));
  const chatId = text(form, "chat_id");
  const message = text(form, "message").trim().slice(0, MESSAGE_MAX);
  const media = form.get("media");
  // An untouched file input is submitted as a 0-byte File (sometimes with a name): only a real
  // pick (with bytes) counts as an attachment, otherwise the message goes as text only.
  const file = media instanceof File && media.size > 0 ? media : null;
  if (!isUuid(chatId)) return { ok: false, error: "session", seq };
  if (!message && !file) return { ok: false, error: "empty", seq };
  if (file) {
    const problem = imageProblem(file);
    if (problem) return { ok: false, error: problem, seq };
  }
  const client = await businessClient(locale);
  if (!client) return { ok: false, error: "session", seq };
  const body = new FormData();
  body.append("chat_id", chatId);
  if (message) body.append("message", message);
  if (file) body.append("media", file, file.name);
  const sent = await sendBizMessage(client, body);
  if (!sent.ok) return { ok: false, error: sent.status === 401 ? "session" : "backend", seq };
  return { ok: true, seq };
}

export type DeleteChatResult = { ok: boolean };

/** "تأكيد" of the delete-conversation modal. */
export async function deleteBizChatAction(
  locale: string,
  chatId: string,
): Promise<DeleteChatResult> {
  if (!isUuid(chatId)) return { ok: false };
  const client = await businessClient(localeOf(locale));
  if (!client) return { ok: false };
  return { ok: await removeBizChat(client, chatId) };
}
