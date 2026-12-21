import "server-only";
import type { Locale } from "@withu/i18n";
import { getData, settingsClient } from "./backend";
import { bannersOf, BANNERS_PER_PAGE, type Banner } from "./banners";

export type BannersResult =
  | {
      state: "ok";
      /** Rows shown (the search's matches), in display order. */
      rows: Banner[];
      /** Every banner, for "عرض 3 من أصل 3". */
      total: number;
    }
  | { state: "error" };

const listQuery = (search: string) => {
  const params = new URLSearchParams({ per_page: String(BANNERS_PER_PAGE) });
  if (search) params.set("search", search);
  return params.toString();
};

/** The banners in display order; with a search, the matches and the count of all banners. */
export async function getBanners(locale: Locale, q: string): Promise<BannersResult> {
  const client = await settingsClient(locale);
  if (!client) return { state: "error" };
  const [list, all] = await Promise.all([
    getData(client, "/api/v1/admin/Banner/index", listQuery(q)),
    q ? getData(client, "/api/v1/admin/Banner/index", "per_page=1") : null,
  ]);
  if (!list.ok || (all && !all.ok)) return { state: "error" };
  const { rows, total } = bannersOf(list.data);
  return { state: "ok", rows, total: all?.ok ? bannersOf(all.data).total : total };
}
