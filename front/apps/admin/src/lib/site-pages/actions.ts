"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { adminClient } from "@/lib/dashboard/data";
import { SITE_PAGE_API, send, type Sent } from "./data";
import { checkItem, checkPage, isUuid, pageFromApi } from "./form";
import {
  isSitePageKey,
  type ActionResult,
  type ItemValues,
  type PageValues,
  type SitePageKey,
} from "./types";

/**
 * Server actions of the site pages editor, called from the browser with plain values (never
 * trusted: every value is checked again here and by the backend). Each answers the page as the
 * backend stored it, so the editor shows exactly what was saved. Admin session only.
 */

const localeOf = (value: unknown): Locale => (isLocale(value) ? value : defaultLocale);

const str = (value: unknown) => (typeof value === "string" ? value : "");

function pageValues(raw: unknown): PageValues {
  const v = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    heroTitle: str(v.heroTitle),
    heroDescription: str(v.heroDescription),
    heroBadge: str(v.heroBadge),
    colorFrom: str(v.colorFrom),
    colorTo: str(v.colorTo),
    email: str(v.email),
    phone: str(v.phone),
    workingHours: str(v.workingHours),
  };
}

function itemValues(raw: unknown): ItemValues {
  const v = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return { title: str(v.title), description: str(v.description) };
}

/** The backend answer as an action result. */
function resultOf(sent: Sent, key: SitePageKey): ActionResult {
  if (sent.ok) {
    const page = pageFromApi(sent.data, key);
    return page ? { ok: true, page } : { ok: false, error: "failed" };
  }
  if (sent.status === 401) return { ok: false, error: "session" };
  if (sent.status === 404) return { ok: false, error: "not_found" };
  if (sent.status === 400 || sent.status === 422) {
    return { ok: false, error: "invalid", message: sent.message ?? undefined };
  }
  return { ok: false, error: "failed" };
}

async function call(
  locale: unknown,
  key: unknown,
  run: (
    client: NonNullable<Awaited<ReturnType<typeof adminClient>>>,
    key: SitePageKey,
  ) => Promise<Sent | ActionResult>,
): Promise<ActionResult> {
  if (!isSitePageKey(key)) return { ok: false, error: "not_found" };
  const client = await adminClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const answer = await run(client, key);
  return "error" in answer || "page" in answer ? answer : resultOf(answer, key);
}

/** "حفظ التغييرات": the hero (and on the contact page the contact details). */
export async function saveSitePageAction(
  locale: string,
  key: string,
  values: PageValues,
): Promise<ActionResult> {
  return call(locale, key, async (client, k) => {
    const checked = checkPage(pageValues(values), k);
    if (!checked.ok) return { ok: false, error: "invalid", fieldErrors: checked.fieldErrors };
    return send(client, "PUT", `${SITE_PAGE_API}/${k}`, checked.body);
  });
}

/** The add / edit dialog: a new clause at the end, or the edited one (`id`). */
export async function saveSiteItemAction(
  locale: string,
  key: string,
  id: string | null,
  values: ItemValues,
): Promise<ActionResult> {
  return call(locale, key, async (client, k) => {
    if (id !== null && !isUuid(str(id))) return { ok: false, error: "not_found" };
    const checked = checkItem(itemValues(values));
    if (!checked.ok) return { ok: false, error: "invalid", fieldErrors: checked.fieldErrors };
    return id === null
      ? send(client, "POST", `${SITE_PAGE_API}/${k}/items`, checked.body)
      : send(client, "PUT", `${SITE_PAGE_API}/${k}/items/${id}`, checked.body);
  });
}

/** The delete dialog's confirm button. */
export async function deleteSiteItemAction(
  locale: string,
  key: string,
  id: string,
): Promise<ActionResult> {
  return call(locale, key, async (client, k) => {
    if (!isUuid(str(id))) return { ok: false, error: "not_found" };
    return send(client, "DELETE", `${SITE_PAGE_API}/${k}/items/${id}`);
  });
}

/** Drag and drop (or the keyboard): every clause id once, in the new order. */
export async function reorderSiteItemsAction(
  locale: string,
  key: string,
  ids: string[],
): Promise<ActionResult> {
  return call(locale, key, async (client, k) => {
    const list = Array.isArray(ids) ? ids.map(str) : [];
    if (list.length === 0 || list.length > 500 || !list.every(isUuid)) {
      return { ok: false, error: "invalid" };
    }
    return send(client, "PUT", `${SITE_PAGE_API}/${k}/items/reorder`, { ids: list });
  });
}
