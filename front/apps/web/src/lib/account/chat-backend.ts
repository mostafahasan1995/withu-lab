import "server-only";
import type { Client } from "@/lib/business/data";
import { CHATS } from "./chat";

/**
 * Writes of the conversations screen, with the user's token. `send` posts multipart (`chat_id`,
 * `message` and/or the `media` file) to `ordinaries/chats/send`; `remove` deletes a conversation.
 * The paths are cast, as Swagger has no schema for them.
 */

const TIMEOUT_MS = 15_000;

export type SendResult = { ok: true } | { ok: false; status: number };

/** Send a text and/or image message (`POST ordinaries/chats/send`, multipart). */
export async function sendMessage(client: Client, body: FormData): Promise<SendResult> {
  try {
    const { response } = await client.POST(`${CHATS}/send` as "/api/v1/ordinaries/login", {
      body: body as never,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** Delete a conversation (`DELETE ordinaries/chats/:id`). The concrete path is built here. */
export async function removeChat(client: Client, chatId: string): Promise<boolean> {
  try {
    const path = `${CHATS}/${encodeURIComponent(chatId)}`;
    const { response } = await client.DELETE(path as "/api/v1/business/reservation/{id}", {
      params: { path: { id: "" } } as never,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}
