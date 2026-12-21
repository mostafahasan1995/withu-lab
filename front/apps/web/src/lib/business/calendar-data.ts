import "server-only";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { CALENDAR_API, toCalendarMonth, toCalendarUnits, type CalendarResult } from "./calendar";
import { businessClient, getData } from "./data";

/**
 * The calendar page's data: the owner's units, then the month of the unit asked for (else the
 * first unit). Another owner's (or an unknown) unit is a 404 from the backend -> not found.
 * Cached per request (the page and its metadata read it).
 */
export const getCalendar = cache(
  async (locale: Locale, unit: string | null, month: string | null): Promise<CalendarResult> => {
    const client = await businessClient(locale);
    if (!client) return { state: "error" };
    const listed = await getData(client, `${CALENDAR_API}/units`, "");
    if (!listed.ok) return { state: "error" };
    const units = toCalendarUnits(listed.data);
    const unitId = unit ?? units[0]?.id;
    if (!unitId) return { state: "empty" };
    const shown = await getData(
      client,
      `${CALENDAR_API}/${unitId}`,
      month ? `month=${encodeURIComponent(month)}` : "",
    );
    if (!shown.ok) return { state: shown.status === 404 ? "not_found" : "error" };
    const calendar = toCalendarMonth(shown.data);
    return calendar ? { state: "ok", units, calendar } : { state: "error" };
  },
);
