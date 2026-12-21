import "server-only";
import { readSession } from "@withu/auth";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { api, sessionConfig } from "@/lib/auth";
import { isUuid } from "@/lib/business/query";
import {
  emptyCalendar,
  toStayCalendar,
  toStayDetails,
  type StayCalendar,
  type StayDetails,
} from "./stay-details";

/**
 * Reads of the public stay page. The unit and its calendar are public; with a signed-in ordinary
 * user's token the unit also says whether it is in their favourites (and the backend counts the
 * view, as the apps do).
 */

const TIMEOUT_MS = 6000;
const signal = () => AbortSignal.timeout(TIMEOUT_MS);
type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);

/** The signed-in ordinary user's token, or null (guests and business accounts). */
export const viewerToken = cache(async (): Promise<string | null> => {
  const session = await readSession(sessionConfig());
  return session?.actor === "ordinary" ? session.accessToken : null;
});

export type StayResult =
  { state: "ok"; stay: StayDetails } | { state: "not_found" } | { state: "error" };

/**
 * GET /showUnitById/:id. A unit that does not exist, is not complete or was not accepted by an
 * admin answers 400: the page shows "not available". Cached per request.
 */
export const getStay = cache(async (locale: Locale, id: string): Promise<StayResult> => {
  if (!isUuid(id)) return { state: "not_found" };
  try {
    const token = await viewerToken();
    const { data, response } = await api(locale, token ?? undefined).GET(
      "/api/v1/showUnitById/{id}",
      { params: { path: { id } }, signal: signal() },
    );
    if (response.status === 400 || response.status === 404) return { state: "not_found" };
    const body: unknown = data;
    const stay =
      response.ok && isRow(body) ? toStayDetails(body.data, locale === "ar" ? "rtl" : "ltr") : null;
    if (!response.ok) return { state: "error" };
    return stay ? { state: "ok", stay } : { state: "not_found" };
  } catch {
    return { state: "error" };
  }
});

/** POST /reservation/getOverlappingDaysWithHours: blocked and booked days (empty on an error). */
export async function getStayCalendar(locale: Locale, id: string): Promise<StayCalendar> {
  try {
    const { data, response } = await api(locale).POST(
      "/api/v1/reservation/getOverlappingDaysWithHours",
      { body: { units_id: [id] }, signal: signal() },
    );
    const body: unknown = data;
    return response.ok && isRow(body) ? toStayCalendar(body.data) : emptyCalendar;
  } catch {
    return emptyCalendar;
  }
}
