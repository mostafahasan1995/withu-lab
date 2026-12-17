import { isRow, num, str } from "@/lib/business/map";
import type { StaySummary } from "@/lib/catalog/types";
import { mediaSrc } from "@/lib/media";
import { accountRoutes } from "./routes";

/**
 * «المفضلة» (design A08): the signed-in user's saved lists, the units in each with a note, and
 * the units they opened lately. Pure: used by the pages, the server actions and their tests.
 * Backend (withunew-back, ordinary token, only the caller's own lists; another user's list -> 404):
 * - GET    ordinaries/favorite-lists?unit_id=        lists (+ `has_unit` for that unit)
 * - POST   ordinaries/favorite-lists                 `{ name, unit_id? }` (422 name taken / too long)
 * - GET    ordinaries/favorite-lists/:id             the list with `units` (stay cards + `note`)
 * - PUT    ordinaries/favorite-lists/:id             `{ name }`
 * - DELETE ordinaries/favorite-lists/:id             the list only, never the units
 * - POST   ordinaries/favorite-lists/:id/units       `{ unit_id }`
 * - PUT    ordinaries/favorite-lists/:id/units/:unit `{ note }` (empty clears it)
 * - DELETE ordinaries/favorite-lists/:id/units/:unit
 * - GET    ordinaries/favorite-units                 `{ unit_ids }` (the filled hearts)
 * - GET    ordinaries/recent-views                   stay cards, newest first (20 at most)
 * - POST   ordinaries/recent-views                   `{ unit_id }`: the stay page was shown
 * A unit that is no longer listed publicly stays in its lists but is not shown or counted.
 */

export const FAVORITE_LISTS = "/api/v1/ordinaries/favorite-lists";
export const FAVORITE_UNITS = "/api/v1/ordinaries/favorite-units";
export const RECENT_VIEWS = "/api/v1/ordinaries/recent-views";

/** Owner decisions: a list name has 1 to 50 characters, a note up to 200 (empty = none). */
export const LIST_NAME_MAX = 50;
export const NOTE_MAX = 200;

export type FavoriteList = {
  id: string;
  name: string;
  unitsCount: number;
  /** Same-origin photo of the list's newest unit, or null. */
  cover: string | null;
  /** Only when the lists were read for one unit (the heart's «إضافة الى»). */
  hasUnit?: boolean;
};

/** A unit of a list: its stay card and the user's note (null = none). */
export type FavoriteUnit = StaySummary & { note: string | null };

export type ListNameError = "required" | "tooLong";

/** The name as it is sent (trimmed), or why it cannot be. */
export function checkListName(
  value: string,
): { ok: true; name: string } | { ok: false; error: ListNameError } {
  const name = value.trim();
  if (!name) return { ok: false, error: "required" };
  if (name.length > LIST_NAME_MAX) return { ok: false, error: "tooLong" };
  return { ok: true, name };
}

/** The note as it is sent (trimmed; "" clears it), or null when it is too long. */
export function checkNote(value: string): string | null {
  const note = value.trim();
  return note.length > NOTE_MAX ? null : note;
}

/** One list of the backend, or null when the row is not one. */
export function toFavoriteList(row: unknown): FavoriteList | null {
  if (!isRow(row)) return null;
  const id = str(row.id);
  const name = str(row.name);
  if (!id || !name) return null;
  return {
    id,
    name,
    unitsCount: Math.max(0, num(row.units_count) ?? 0),
    cover: mediaSrc(row.cover_image),
    ...(typeof row.has_unit === "boolean" ? { hasUnit: row.has_unit } : {}),
  };
}

export function favoriteListsOf(data: unknown): FavoriteList[] {
  return (Array.isArray(data) ? data : [])
    .map(toFavoriteList)
    .filter((list): list is FavoriteList => list !== null);
}

/** Rows of stay cards (`units` of a list, or the recent views) through the stays grid mapper. */
export function unitRowsOf(data: unknown): Record<string, unknown>[] {
  const rows = isRow(data) ? data.units : data;
  return Array.isArray(rows) ? rows.filter(isRow) : [];
}

/** `note` of a list unit: trimmed, null when empty. */
export const noteOf = (row: Record<string, unknown>): string | null =>
  str(row.note)?.trim() ?? null;

/** `unit_ids` of GET favorite-units. */
export function savedIdsOf(data: unknown): string[] {
  const ids = isRow(data) && Array.isArray(data.unit_ids) ? data.unit_ids : [];
  return ids.filter((id): id is string => typeof id === "string");
}

/* ---------- pages ---------- */

export const favoriteListHref = (id: string) =>
  `${accountRoutes.favorites}/${encodeURIComponent(id)}`;
export const recentViewsHref = `${accountRoutes.favorites}/recent`;

export type FavoritesResult =
  | { state: "ok"; lists: FavoriteList[]; recent: { count: number; cover: string | null } }
  | { state: "error" };

export type FavoriteListResult =
  | { state: "ok"; list: FavoriteList; units: FavoriteUnit[] }
  | { state: "not_found" }
  | { state: "error" };

export type RecentViewsResult = { state: "ok"; units: StaySummary[] } | { state: "error" };

/* ---------- actions ---------- */

export type FavoriteFailure =
  "session" | "not_found" | "unavailable" | "rate_limited" | "invalid" | "backend";

export type FavoriteActionResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: FavoriteFailure; message?: string; field?: ListNameError };
