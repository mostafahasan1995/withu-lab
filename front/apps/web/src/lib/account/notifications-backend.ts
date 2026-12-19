import "server-only";
import type { Client } from "@/lib/business/data";
import { NOTIFICATIONS } from "./notifications";

/**
 * Writes of the notifications page, with the user's token. `readAll` and `read/:id` are GETs that
 * change state (kept from the old API); `delete` is a POST with `{ values: [...ids] }`. Each returns
 * whether the backend accepted it; the paths are cast, as Swagger has no schema for them.
 */

const TIMEOUT_MS = 8000;

async function callGet(client: Client, path: string): Promise<boolean> {
  try {
    const { response } = await client.GET(path as "/api/v1/ordinaries/notification", {
      params: { query: {} as never },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** Mark one notification read (`GET read/:id`). */
export function readNotification(client: Client, id: string): Promise<boolean> {
  return callGet(client, `${NOTIFICATIONS}/read/${encodeURIComponent(id)}`);
}

/** Mark every notification read (`GET readAll`). */
export function readAllNotifications(client: Client): Promise<boolean> {
  return callGet(client, `${NOTIFICATIONS}/readAll`);
}

/** Delete the given notifications (`POST delete`, body `{ values }`). */
export async function deleteNotifications(client: Client, ids: string[]): Promise<boolean> {
  try {
    const { response } = await client.POST(
      `${NOTIFICATIONS}/delete` as "/api/v1/ordinaries/login",
      {
        body: { values: ids } as never,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}
