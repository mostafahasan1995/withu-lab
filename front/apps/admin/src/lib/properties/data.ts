import "server-only";
import type { Locale } from "@withu/i18n";
import { getData, settingsClient } from "@/lib/settings/backend";
import {
  isUuid,
  PER_PAGE,
  toPendingList,
  toUnitDetails,
  type DetailsResult,
  type ListResult,
} from "./units";

/** Reads of the approvals page with the signed-in admin's token (routes: ./units.ts). */

export async function getPendingUnits(locale: Locale, page: number): Promise<ListResult> {
  const client = await settingsClient(locale);
  if (!client) return { state: "error" };
  const sent = await getData(
    client,
    "/api/v1/admin/unit/notAccepted",
    `page=${page}&per_page=${PER_PAGE}`,
  );
  const list = sent.ok ? toPendingList(sent.data, page) : null;
  return list ? { state: "ok", list } : { state: "error" };
}

export async function getUnitDetails(locale: Locale, id: string): Promise<DetailsResult> {
  if (!isUuid(id)) return { state: "not_found" };
  const client = await settingsClient(locale);
  if (!client) return { state: "error" };
  const sent = await getData(client, `/api/v1/admin/unit/show/${id}`);
  if (!sent.ok) {
    return { state: sent.status === 404 || sent.status === 400 ? "not_found" : "error" };
  }
  const unit = toUnitDetails(sent.data);
  return unit ? { state: "ok", unit } : { state: "not_found" };
}
