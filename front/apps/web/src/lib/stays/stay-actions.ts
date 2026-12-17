"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { api } from "@/lib/auth";
import { failureOf, send, type Failure } from "@/lib/business/bookings-backend";
import { getData } from "@/lib/business/data";
import { isUuid } from "@/lib/business/query";
import { viewerToken } from "./stay-data";
import {
  addDays,
  MESSAGE_MAX,
  REPORT_MAX,
  toStayQuote,
  type RentMode,
  type StayQuote,
} from "./stay-details";

/**
 * Actions of the public stay page. The quote is public (a signed-in user's token makes the price
 * snapshot theirs); saving, reporting and writing to the host need an ordinary user session, and
 * each one only touches that user's own data (the backend reads the user from the token).
 *
 * - POST /reservation/CalculateTheReservationPrice   the quote (`reservation_source: with_u`)
 * - GET  /ordinaries/favorite/index                  the user's lists ("recently viewed" excluded)
 * - POST /ordinaries/favorite/add                    `{unit_id, favorite_id | group_name}` saves;
 *                                                    `{unit_id}` alone removes it from the lists
 * - GET  /ordinaries/ReasonComplaint                 report reasons
 * - POST /ordinaries/complaint/add                   `{unit_id, user_id (host), reason_complaint_id, complaint}`
 * - POST /ordinaries/chats                           `{unit_id, message, reservation_details}`
 */

const localeOf = (value: unknown): Locale => (isLocale(value) ? value : defaultLocale);
const QUOTE = "/api/v1/reservation/CalculateTheReservationPrice";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:00:00$/;

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const count = (v: unknown) =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 99 ? (v as number) : null;

export type QuoteInput = {
  locale: string;
  unitId: string;
  mode: RentMode;
  from: string;
  to: string;
  adults: number;
  children: number;
  services: string[];
};

export type QuoteResult =
  | { ok: true; quote: StayQuote; snapshotId: string | null }
  | ({ ok: false } & (Failure | { error: "invalid" }));

const validPeriod = (mode: unknown, from: unknown, to: unknown) => {
  const pattern = mode === "hour" ? DATE_TIME : DAY;
  return (
    (mode === "day" || mode === "hour") &&
    typeof from === "string" &&
    typeof to === "string" &&
    pattern.test(from) &&
    pattern.test(to) &&
    to > from
  );
};

/** The quote request body, or null when the input is not valid. */
function quoteBody(input: QuoteInput): Record<string, unknown> | null {
  const adults = count(input.adults);
  const children = count(input.children);
  const services = Array.isArray(input.services) ? input.services : [];
  if (
    !isUuid(String(input.unitId)) ||
    !validPeriod(input.mode, input.from, input.to) ||
    adults === null ||
    children === null ||
    services.length > 20 ||
    !services.every((id) => typeof id === "string" && isUuid(id))
  ) {
    return null;
  }
  return {
    reservation_source: "with_u",
    status: input.mode,
    unit_ids: [input.unitId],
    additional_services: services,
    from: input.from,
    to: input.to,
    escorts: adults,
    escorts_child: children,
  };
}

/** The price of the box's choice (nights or hours, required + chosen services, fee, VAT, deposit). */
export async function quoteStayAction(input: QuoteInput): Promise<QuoteResult> {
  const body = quoteBody(input);
  if (!body) return { ok: false, error: "invalid" };
  const token = await viewerToken();
  const sent = await send(api(localeOf(input.locale), token ?? undefined), "POST", QUOTE, body);
  if (!sent.ok) return { ok: false, ...failureOf(sent.status, sent.body) };
  const quote = toStayQuote(sent.data);
  if (!quote) return { ok: false, error: "unavailable" };
  const id = isRow(sent.data) ? sent.data.reservation_price_id : null;
  return { ok: true, quote, snapshotId: typeof id === "string" ? id : null };
}

export type UserActionResult = { ok: true } | ({ ok: false } & (Failure | { error: "invalid" }));

/** The ordinary user's backend client, or null without that session. */
async function userClient(locale: Locale) {
  const token = await viewerToken();
  return token ? api(locale, token) : null;
}

/** "حفظ" / "محفوظ": puts the unit in the user's first own list (a new one if needed), or out of all. */
export async function setFavouriteAction(input: {
  locale: string;
  unitId: string;
  save: boolean;
  listName: string;
}): Promise<UserActionResult & { saved?: boolean }> {
  const locale = localeOf(input.locale);
  if (!isUuid(String(input.unitId))) return { ok: false, error: "invalid" };
  const client = await userClient(locale);
  if (!client) return { ok: false, error: "session" };
  const path = "/api/v1/ordinaries/favorite/add";
  if (!input.save) {
    const sent = await send(client, "POST", path, { unit_id: input.unitId });
    // 404: the unit was in none of the lists, so it is not saved either way.
    if (sent.ok || sent.status === 404) return { ok: true, saved: false };
    return { ok: false, ...failureOf(sent.status, sent.body) };
  }
  const lists = await getData(client, "/api/v1/ordinaries/favorite/index", "");
  if (!lists.ok) return { ok: false, ...failureOf(lists.status, null) };
  const own = (Array.isArray(lists.data) ? lists.data.filter(isRow) : []).find(
    (row) => row.status === false && typeof row.id === "string",
  );
  const name =
    String(input.listName ?? "")
      .trim()
      .slice(0, 255) || "Favourites";
  const sent = await send(
    client,
    "POST",
    path,
    own
      ? { unit_id: input.unitId, favorite_id: own.id }
      : { unit_id: input.unitId, group_name: name },
  );
  return sent.ok ? { ok: true, saved: true } : { ok: false, ...failureOf(sent.status, sent.body) };
}

export type ReasonsResult =
  { ok: true; reasons: { id: string; name: string }[] } | ({ ok: false } & Failure);

/** The report reasons (they need the user's session, as the backend route does). */
export async function reportReasonsAction(locale: string): Promise<ReasonsResult> {
  const client = await userClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const result = await getData(client, "/api/v1/ordinaries/ReasonComplaint", "");
  if (!result.ok) return { ok: false, ...failureOf(result.status, null) };
  const reasons = (Array.isArray(result.data) ? result.data.filter(isRow) : []).flatMap((row) =>
    typeof row.id === "string" && typeof row.name === "string" && row.name.trim()
      ? [{ id: row.id, name: row.name.trim() }]
      : [],
  );
  return { ok: true, reasons };
}

/** "الإبلاغ عن هذا الإعلان": a complaint about the unit, with a reason and an optional text. */
export async function reportStayAction(input: {
  locale: string;
  unitId: string;
  hostId: string;
  reasonId: string;
  text: string;
}): Promise<UserActionResult> {
  const text = String(input.text ?? "").trim();
  if (
    ![input.unitId, input.hostId, input.reasonId].every(
      (id) => typeof id === "string" && isUuid(id),
    ) ||
    text.length > REPORT_MAX
  ) {
    return { ok: false, error: "invalid" };
  }
  const client = await userClient(localeOf(input.locale));
  if (!client) return { ok: false, error: "session" };
  const sent = await send(client, "POST", "/api/v1/ordinaries/complaint/add", {
    unit_id: input.unitId,
    user_id: input.hostId,
    reason_complaint_id: input.reasonId,
    complaint: text || null,
  });
  return sent.ok ? { ok: true } : { ok: false, ...failureOf(sent.status, sent.body) };
}

/**
 * "تواصل مع المضيف": the user's first message about this unit. The chat route needs a price
 * snapshot of the user for the unit: the box's choice when it is complete, else one night from
 * today (one hour from the next full hour for a unit rented by the hour only). Replies reach the
 * user in the WithU app (the web has no chat screen yet).
 */
export async function contactHostAction(input: {
  locale: string;
  unitId: string;
  message: string;
  mode: RentMode;
  from: string | null;
  to: string | null;
}): Promise<UserActionResult> {
  const locale = localeOf(input.locale);
  const message = String(input.message ?? "").trim();
  if (!isUuid(String(input.unitId)) || !message || message.length > MESSAGE_MAX) {
    return { ok: false, error: "invalid" };
  }
  if (input.mode !== "day" && input.mode !== "hour") return { ok: false, error: "invalid" };
  const client = await userClient(locale);
  if (!client) return { ok: false, error: "session" };
  const period =
    input.from && input.to && validPeriod(input.mode, input.from, input.to)
      ? { from: input.from, to: input.to }
      : defaultPeriod(input.mode, new Date());
  const quote = await send(client, "POST", QUOTE, {
    reservation_source: "with_u",
    status: input.mode,
    unit_ids: [input.unitId],
    additional_services: [],
    ...period,
  });
  const snapshot = quote.ok && isRow(quote.data) ? quote.data.reservation_price_id : null;
  if (!quote.ok || typeof snapshot !== "string") {
    return { ok: false, ...failureOf(quote.ok ? 0 : quote.status, quote.ok ? null : quote.body) };
  }
  const sent = await send(client, "POST", "/api/v1/ordinaries/chats", {
    unit_id: input.unitId,
    message,
    reservation_details: snapshot,
  });
  return sent.ok ? { ok: true } : { ok: false, ...failureOf(sent.status, sent.body) };
}

/** One night from today, or the next full hour, in app time (Asia/Riyadh, UTC+3). */
function defaultPeriod(mode: RentMode, now: Date): { from: string; to: string } {
  const local = new Date(now.getTime() + 3 * 3_600_000);
  const today = local.toISOString().slice(0, 10);
  if (mode === "day") return { from: today, to: addDays(today, 1) };
  const next = new Date(local.getTime() + 3_600_000);
  next.setUTCMinutes(0, 0, 0);
  const text = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
  return { from: text(next), to: text(new Date(next.getTime() + 3_600_000)) };
}
