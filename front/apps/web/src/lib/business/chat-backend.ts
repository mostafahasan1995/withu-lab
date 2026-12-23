import "server-only";
import type { Client } from "./data";
import { BIZ_CHATS } from "./chat";

/**
 * Writes of the business conversations screen (design A17), with the owner's token. `send` posts
 * multipart (`chat_id`, `message` and/or the `media` file) to `business/chats/send`; `remove`
 * deletes a conversation (`DELETE business/chats/:id`, added for A17). The paths are cast, as
 * Swagger has no schema for them.
 */

const TIMEOUT_MS = 15_000;

export type SendResult = { ok: true } | { ok: false; status: number };

/** Send a text and/or image message (`POST business/chats/send`, multipart). */
export async function sendBizMessage(client: Client, body: FormData): Promise<SendResult> {
  try {
    const { response } = await client.POST(`${BIZ_CHATS}/send` as "/api/v1/business/login", {
      body: body as never,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? { ok: true } : { ok: false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** Delete a conversation (`DELETE business/chats/:id`). The concrete path is built here. */
export async function removeBizChat(client: Client, chatId: string): Promise<boolean> {
  try {
    const path = `${BIZ_CHATS}/${encodeURIComponent(chatId)}`;
    const { response } = await client.DELETE(path as "/api/v1/business/reservation/{id}", {
      params: { path: { id: "" } } as never,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}
