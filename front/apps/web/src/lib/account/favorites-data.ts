import "server-only";
import type { Locale } from "@withu/i18n";
import { getData } from "@/lib/business/data";
import { isUuid } from "@/lib/business/query";
import { toStay } from "@/lib/catalog/home-data";
import type { StaySummary } from "@/lib/catalog/types";
import { ordinaryClient } from "./data";
import {
  FAVORITE_LISTS,
  favoriteListsOf,
  noteOf,
  RECENT_VIEWS,
  toFavoriteList,
  unitRowsOf,
  type FavoriteListResult,
  type FavoritesResult,
  type FavoriteUnit,
  type RecentViewsResult,
} from "./favorites";

/**
 * Reads of «المفضلة» with the signed-in ordinary user's token (routes in ./favorites.ts): the
 * backend only returns this user's own lists and views. The units come as the stays grid's
 * cards. A failing backend shows the error state, never sample data.
 */

const cardsOf = (data: unknown, locale: Locale): StaySummary[] =>
  unitRowsOf(data).flatMap((row) => toStay(row, locale) ?? []);

/** «المفضلة»: the lists and the «شوهدت مؤخراً» row (count and the newest unit's photo). */
export async function getMyFavorites(locale: Locale): Promise<FavoritesResult> {
  const client = await ordinaryClient(locale);
  if (!client) return { state: "error" };
  const [lists, recent] = await Promise.all([
    getData(client, FAVORITE_LISTS, ""),
    getData(client, RECENT_VIEWS, ""),
  ]);
  if (!lists.ok || !recent.ok) return { state: "error" };
  const viewed = cardsOf(recent.data, locale);
  return {
    state: "ok",
    lists: favoriteListsOf(lists.data),
    recent: { count: viewed.length, cover: viewed[0]?.image ?? null },
  };
}

/** One of the user's lists with its units; another user's list (or none) is "not found". */
export async function getMyFavoriteList(locale: Locale, id: string): Promise<FavoriteListResult> {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await ordinaryClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, `${FAVORITE_LISTS}/${id}`, "");
  if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
  const list = toFavoriteList(result.data);
  if (!list) return { state: "not_found" };
  const units: FavoriteUnit[] = unitRowsOf(result.data).flatMap((row) => {
    const stay = toStay(row, locale);
    return stay ? [{ ...stay, note: noteOf(row) }] : [];
  });
  return { state: "ok", list, units };
}

/** «شوهدت مؤخراً»: the units the user opened lately, newest first. */
export async function getMyRecentViews(locale: Locale): Promise<RecentViewsResult> {
  const client = await ordinaryClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, RECENT_VIEWS, "");
  return result.ok ? { state: "ok", units: cardsOf(result.data, locale) } : { state: "error" };
}
