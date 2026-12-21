"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { adminClient } from "@/lib/dashboard/data";
import { isRow, str } from "./map";
import { isUuid } from "./query";

/**
 * Server actions of the bookings list, with the signed-in admin's token
 * (withunew-back src/reservations/admin-reservations.controller.ts):
 * - POST   /admin/reservation/cancellation/:id   cancel now (as accepting a cancellation request)
 * - DELETE /admin/reservation/:id                delete a cancelled booking (soft delete)
 */

const RESERVATIONS = "/api/v1/admin/reservation";
const TIMEOUT_MS = 10_000;

export type ActionError = "session" | "not_found" | "rate_limited" | "unavailable" | "backend";
export type ActionResult = { ok: true } | { ok: false; error: ActionError; message?: string };

const localeOf = (value: unknown): Locale => (isLocale(value) ? value : defaultLocale);

/** A failed backend answer -> what the dialog says (the backend's own text for a refusal). */
function failureOf(status: number, body: unknown): ActionResult {
  if (status === 0) return { ok: false, error: "unavailable" };
  if (status === 401 || status === 403) return { ok: false, error: "session" };
  if (status === 404) return { ok: false, error: "not_found" };
  if (status === 429) return { ok: false, error: "rate_limited" };
  if (status === 400 || status === 422) {
    const message = isRow(body) ? str(body.message) : null;
    return { ok: false, error: "backend", ...(message ? { message } : {}) };
  }
  return { ok: false, error: "unavailable" };
}

async function send(
  locale: string,
  method: "POST" | "DELETE",
  path: string,
): Promise<ActionResult> {
  const client = await adminClient(localeOf(locale));
  if (!client) return failureOf(401, null);
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    // Swagger has no schema for these routes: the paths are cast.
    const { error, response } =
      method === "POST"
        ? await client.POST(path as "/api/v1/admin/login", { body: {} as never, signal })
        : await client.DELETE(path as "/api/v1/business/reservation/{id}", {
            params: { path: { id: "" } } as never,
            signal,
          });
    return response.ok ? { ok: true } : failureOf(response.status, error);
  } catch {
    return failureOf(0, null);
  }
}

/** Cancels a booking now: units freed, invoices returned, the tenant told (by the backend). */
export async function cancelBookingAction(locale: string, id: string): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "not_found" };
  return send(locale, "POST", `${RESERVATIONS}/cancellation/${id}`);
}

/** Deletes a cancelled booking (the backend refuses other statuses and keeps the row). */
export async function deleteBookingAction(locale: string, id: string): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "not_found" };
  return send(locale, "DELETE", `${RESERVATIONS}/${id}`);
}
