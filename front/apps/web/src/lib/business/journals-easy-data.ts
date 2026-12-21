import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { businessClient, getData, type Client } from "./data";
import {
  EASY_JOURNAL_TYPES,
  JOURNALS_EASY_API,
  JOURNALS_EASY_PER_PAGE,
  easyListQuery,
  toJournalEasyRow,
  type EasyFilters,
  type EasyResult,
  type JournalEasyRow,
} from "./journals-easy";
import { promoPageOf } from "./promos";
import { isUuid } from "./query";

/**
 * The owner's easy journals, read with the signed-in owner's token (routes in ./journals-easy.ts).
 * Writes are the server actions in ./journals-easy-actions.ts. The account options for the two
 * selects are the chart of accounts (reused from the manual entries page).
 */

const MAX_PER_PAGE = 100;

export async function getJournalsEasy(locale: Locale, f: EasyFilters): Promise<EasyResult> {
  const client = await businessClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, JOURNALS_EASY_API, easyListQuery(f));
  const page = result.ok ? promoPageOf(result.data, toJournalEasyRow) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

/**
 * One of the owner's easy journals. The backend has no `GET JournalsEasy/:id`, so the row is
 * looked up in the owner's list (newest first, up to 100 per page).
 */
export const getJournalEasy = cache(
  async (locale: Locale, id: string): Promise<JournalEasyRow | null> => {
    if (!isUuid(id)) return null;
    const client = await businessClient(locale);
    if (!client) return null;
    for (let page = 1; page <= 50; page += 1) {
      const result = await getData(
        client,
        JOURNALS_EASY_API,
        `page=${page}&per_page=${MAX_PER_PAGE}`,
      );
      const list = result.ok ? promoPageOf(result.data, toJournalEasyRow) : null;
      if (!list) return null;
      const row = list.rows.find((candidate) => candidate.id === id);
      if (row) return row;
      if (list.page >= list.lastPage || list.rows.length === 0) return null;
    }
    return null;
  },
);

/**
 * The easy-journal type keys the backend accepts. Falls back to the built-in list when the lookup
 * cannot be read, so the dialog always offers the types.
 */
export const getEasyTypes = cache(async (locale: Locale): Promise<readonly string[]> => {
  const client = await businessClient(locale);
  if (!client) return EASY_JOURNAL_TYPES;
  const result = await getData(
    client,
    "/api/v1/business/ERP/Accounting/COA/JournalEasyTypes",
    "",
  );
  const types =
    result.ok && Array.isArray(result.data)
      ? result.data.filter((t): t is string => typeof t === "string")
      : [];
  // Keep only the types the UI knows how to label, in the UI's order.
  const known = EASY_JOURNAL_TYPES.filter((t) => types.includes(t));
  return known.length ? known : EASY_JOURNAL_TYPES;
});

export const easyPerPage = JOURNALS_EASY_PER_PAGE;
export type { Client };
