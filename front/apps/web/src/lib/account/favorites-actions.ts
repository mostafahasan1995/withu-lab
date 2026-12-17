"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { failureOf, send } from "@/lib/business/bookings-backend";
import { getData } from "@/lib/business/data";
import { isUuid } from "@/lib/business/query";
import { ordinaryClient } from "./data";
import {
  checkListName,
  checkNote,
  FAVORITE_LISTS,
  FAVORITE_UNITS,
  favoriteListsOf,
  RECENT_VIEWS,
  savedIdsOf,
  toFavoriteList,
  type FavoriteActionResult,
  type FavoriteList,
} from "./favorites";

/**
 * Actions of «المفضلة» and of the hearts on the stay cards. Each one calls the backend with the
 * signed-in ordinary user's token, so it only ever reads or changes this user's own lists (routes
 * in ./favorites.ts). Without that session they answer `session` (the heart sends a guest to the
 * sign-in first).
 */

const localeOf = (value: unknown): Locale => (isLocale(value) ? value : defaultLocale);
const validId = (id: unknown): id is string => typeof id === "string" && isUuid(id);

type Failed = Extract<FavoriteActionResult, { ok: false }>;

function failed(status: number, body: unknown): Failed {
  const failure = failureOf(status, body);
  return {
    ok: false,
    error: failure.error,
    ...(failure.message ? { message: failure.message } : {}),
  };
}

/** A list answer of a write, or a failure when the body is not one. */
function listResult(data: unknown): FavoriteActionResult<{ list: FavoriteList }> {
  const list = toFavoriteList(data);
  return list ? { ok: true, list } : { ok: false, error: "unavailable" };
}

/** Ids of the units in the user's lists (the filled hearts); `session` for a guest. */
export async function savedUnitIdsAction(
  locale: string,
): Promise<FavoriteActionResult<{ ids: string[] }>> {
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const result = await getData(client, FAVORITE_UNITS, "");
  return result.ok ? { ok: true, ids: savedIdsOf(result.data) } : failed(result.status, null);
}

/** «إضافة الى»: the user's lists, each saying whether it holds the unit. */
export async function listsForUnitAction(
  locale: string,
  unitId: string,
): Promise<FavoriteActionResult<{ lists: FavoriteList[] }>> {
  if (!validId(unitId)) return { ok: false, error: "invalid" };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const result = await getData(client, FAVORITE_LISTS, `unit_id=${unitId}`);
  return result.ok
    ? { ok: true, lists: favoriteListsOf(result.data) }
    : failed(result.status, null);
}

/** «اضافة قائمة»: a new list; with `unitId` (a heart of a user without lists) the unit goes in. */
export async function createListAction(
  locale: string,
  name: string,
  unitId: string | null,
): Promise<FavoriteActionResult<{ list: FavoriteList }>> {
  const checked = checkListName(String(name ?? ""));
  if (!checked.ok) return { ok: false, error: "invalid", field: checked.error };
  if (unitId !== null && !validId(unitId)) return { ok: false, error: "invalid" };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const sent = await send(client, "POST", FAVORITE_LISTS, {
    name: checked.name,
    ...(unitId ? { unit_id: unitId } : {}),
  });
  return sent.ok ? listResult(sent.data) : failed(sent.status, sent.body);
}

/** «تعديل قائمة». */
export async function renameListAction(
  locale: string,
  id: string,
  name: string,
): Promise<FavoriteActionResult<{ list: FavoriteList }>> {
  if (!validId(id)) return { ok: false, error: "not_found" };
  const checked = checkListName(String(name ?? ""));
  if (!checked.ok) return { ok: false, error: "invalid", field: checked.error };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const sent = await send(client, "PUT", `${FAVORITE_LISTS}/${id}`, { name: checked.name });
  return sent.ok ? listResult(sent.data) : failed(sent.status, sent.body);
}

/** «حذف» confirmed: the list and its rows go, the units stay. */
export async function deleteListAction(locale: string, id: string): Promise<FavoriteActionResult> {
  if (!validId(id)) return { ok: false, error: "not_found" };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const sent = await send(client, "DELETE", `${FAVORITE_LISTS}/${id}`);
  return sent.ok ? { ok: true } : failed(sent.status, sent.body);
}

/** «+» of «إضافة الى». */
export async function addToListAction(
  locale: string,
  listId: string,
  unitId: string,
): Promise<FavoriteActionResult<{ list: FavoriteList }>> {
  if (!validId(listId) || !validId(unitId)) return { ok: false, error: "invalid" };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const sent = await send(client, "POST", `${FAVORITE_LISTS}/${listId}/units`, {
    unit_id: unitId,
  });
  return sent.ok ? listResult(sent.data) : failed(sent.status, sent.body);
}

/** The check of «إضافة الى» and the red heart of a list page: out of this list only. */
export async function removeFromListAction(
  locale: string,
  listId: string,
  unitId: string,
): Promise<FavoriteActionResult<{ list: FavoriteList | null }>> {
  if (!validId(listId) || !validId(unitId)) return { ok: false, error: "invalid" };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const sent = await send(client, "DELETE", `${FAVORITE_LISTS}/${listId}/units/${unitId}`);
  // 404: it was not in the list (another tab took it out), which is what was asked.
  if (!sent.ok && sent.status === 404) return { ok: true, list: null };
  return sent.ok ? { ok: true, list: toFavoriteList(sent.data) } : failed(sent.status, sent.body);
}

/** «ملاحظة على الوحدة»: saves (or, when empty, clears) the note of a unit in a list. */
export async function saveNoteAction(
  locale: string,
  listId: string,
  unitId: string,
  note: string,
): Promise<FavoriteActionResult<{ note: string | null }>> {
  if (!validId(listId) || !validId(unitId)) return { ok: false, error: "invalid" };
  const checked = checkNote(String(note ?? ""));
  if (checked === null) return { ok: false, error: "invalid", field: "tooLong" };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const sent = await send(client, "PUT", `${FAVORITE_LISTS}/${listId}/units/${unitId}`, {
    note: checked,
  });
  return sent.ok ? { ok: true, note: checked || null } : failed(sent.status, sent.body);
}

/**
 * The stay page was shown to a signed-in user: it becomes their newest «شوهدت مؤخراً». Called
 * from the page once it is on the screen (a link prefetch renders the page without showing it).
 * Nothing for a guest.
 */
export async function recordViewAction(locale: string, unitId: string): Promise<void> {
  if (!validId(unitId)) return;
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return;
  await send(client, "POST", RECENT_VIEWS, { unit_id: unitId });
}
