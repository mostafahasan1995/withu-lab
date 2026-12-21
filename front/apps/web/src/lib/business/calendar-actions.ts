"use server";

import { defaultLocale, isLocale } from "@withu/i18n";
import {
  CALENDAR_API,
  nightsProblem,
  numberOf,
  percentProblem,
  priceProblem,
  UNIT_API,
  windowProblem,
  type ValueError,
} from "./calendar";
import { businessClient } from "./data";
import { sendData } from "./properties-data";
import { isUuid } from "./query";

/**
 * Saves of the calendar page, each with the owner's token (the backend checks the unit is theirs).
 * The page checks the values first; the actions check them again.
 */

export type CalendarSaveResult =
  | { ok: true; changed?: number; skipped?: number }
  | {
      ok: false;
      error: "invalid" | "session" | "not_found" | "rate_limited" | "backend" | "unavailable";
      /** The value's own problem (should not happen: the page checks first). */
      problem?: ValueError;
      /** Backend text (already in the request language). */
      message?: string;
    };

const localeOf = (value: string) => (isLocale(value) ? value : defaultLocale);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Failure = Extract<CalendarSaveResult, { ok: false }>;

function failure(status: number, body: unknown): Failure {
  if (status === 0) return { ok: false, error: "unavailable" };
  if (status === 401 || status === 403) return { ok: false, error: "session" };
  if (status === 404) return { ok: false, error: "not_found" };
  if (status === 429) return { ok: false, error: "rate_limited" };
  if (status === 400 || status === 422) {
    const row = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    const errors =
      typeof row.errors === "object" && row.errors !== null
        ? Object.values(row.errors as Record<string, unknown>).flat()
        : [];
    const text = [...errors, row.message].find((v) => typeof v === "string" && v.trim());
    return { ok: false, error: "backend", ...(text ? { message: String(text) } : {}) };
  }
  return { ok: false, error: "unavailable" };
}

async function send(locale: string, method: "PUT", path: string, body: Record<string, unknown>) {
  const client = await businessClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" } as const;
  const sent = await sendData(client, method, path, body);
  return sent.ok ? ({ ok: true, data: sent.data } as const) : failure(sent.status, sent.body);
}

/** One day or a range: `status` (available / blocked) and / or `price` (booked days are skipped). */
export async function saveCalendarDaysAction(input: {
  locale: string;
  unitId: string;
  from: string;
  to: string;
  status?: "available" | "blocked";
  price?: string;
}): Promise<CalendarSaveResult> {
  const { unitId, from, to, status, price } = input;
  if (!isUuid(unitId) || !DAY.test(from) || !DAY.test(to) || (!status && price === undefined)) {
    return { ok: false, error: "invalid" };
  }
  if (status && status !== "available" && status !== "blocked") {
    return { ok: false, error: "invalid" };
  }
  const problem = price === undefined ? null : priceProblem(price);
  if (problem) return { ok: false, error: "invalid", problem };
  const [a, b] = from <= to ? [from, to] : [to, from];
  const sent = await send(input.locale, "PUT", `${CALENDAR_API}/${unitId}/days`, {
    from: a,
    to: b,
    ...(status ? { status } : {}),
    ...(price === undefined ? {} : { price: numberOf(price) }),
  });
  if (!sent.ok) return sent;
  const data = (sent.data ?? {}) as { changed?: unknown; skipped_booked?: unknown };
  return {
    ok: true,
    changed: Number(data.changed ?? 0),
    skipped: Number(data.skipped_booked ?? 0),
  };
}

/** The base price of the unit ("السعر الأساسي"). */
export async function saveBasePriceAction(input: {
  locale: string;
  unitId: string;
  price: string;
}): Promise<CalendarSaveResult> {
  if (!isUuid(input.unitId)) return { ok: false, error: "invalid" };
  const problem = priceProblem(input.price);
  if (problem) return { ok: false, error: "invalid", problem };
  const sent = await send(input.locale, "PUT", `${CALENDAR_API}/${input.unitId}/base-price`, {
    price: numberOf(input.price),
  });
  return sent.ok ? { ok: true } : sent;
}

/** Minimum / maximum nights (0 = no limit) or the availability window (months ahead). */
export async function saveTimingAction(input: {
  locale: string;
  unitId: string;
  field: "min" | "max" | "window";
  value: string;
  /** The other limit as saved (the maximum when `min` changes, and the other way round). */
  other: number;
}): Promise<CalendarSaveResult> {
  const { unitId, field, value } = input;
  if (!isUuid(unitId)) return { ok: false, error: "invalid" };
  const problem =
    field === "window" ? windowProblem(value) : nightsProblem(field, value, input.other);
  if (problem) return { ok: false, error: "invalid", problem };
  const n = numberOf(value);
  const body =
    field === "min"
      ? { less_time_reservation: n }
      : field === "max"
        ? { more_time_reservation: n }
        : { availability_window: String(n) };
  const sent = await send(input.locale, "PUT", `${UNIT_API}/updateTimingData/${unitId}`, body);
  return sent.ok ? { ok: true } : sent;
}

/**
 * A discount of the unit: a percent turns it on (or changes it), `null` turns it off.
 * `enabled`: the unit has it already (then the percent is changed, not added).
 */
export async function saveDiscountAction(input: {
  locale: string;
  unitId: string;
  discountId: string;
  enabled: boolean;
  percent: string | null;
}): Promise<CalendarSaveResult> {
  const { unitId, discountId, enabled, percent } = input;
  if (!isUuid(unitId) || !isUuid(discountId)) return { ok: false, error: "invalid" };
  const problem = percent === null ? null : percentProblem(percent);
  if (problem) return { ok: false, error: "invalid", problem };
  const body =
    percent === null
      ? { long_price_id: discountId, deleted_price: 1 }
      : enabled
        ? { long_price_id: discountId, updated_price: numberOf(percent) }
        : { long_price_id: discountId, price: numberOf(percent) };
  const sent = await send(input.locale, "PUT", `${UNIT_API}/updateLongPriceUnit/${unitId}`, body);
  return sent.ok ? { ok: true } : sent;
}
