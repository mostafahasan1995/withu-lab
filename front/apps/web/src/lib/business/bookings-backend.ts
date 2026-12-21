import "server-only";
import type { Locale } from "@withu/i18n";
import { businessClient, getData, type Client } from "./data";
import {
  contractOptionsOf,
  customerOptionsOf,
  paymentOptionsOf,
  unitOptionsOf,
  type BookingFormData,
  type CustomerOption,
} from "./booking-form";
import { isRow, str } from "./map";

/**
 * Backend calls of the bookings page and of the "add booking" form, with the owner's token
 * (withunew-back; every route only reads or changes the signed-in owner's own data):
 * - GET    /business/reservation/getPropertiesAndUnitsForBusiness   bookable units
 * - GET    /business/reservation/payment-methods                    methods + the owner's banks
 * - GET    /business/contract                                       contract templates
 * - GET    /business/CustomerList/search?type=1&q=                  the owner's customers
 * - POST   /business/CustomerList/add                               a new customer
 * - POST   /business/reservation/CalculateTheReservationPrice       quote (one-use snapshot id)
 * - POST   /business/reservation/add                                the booking
 * - GET    /business/reservation/accept/:id                         accept a request (a GET that changes state)
 * - POST   /business/reservation/cancellation/:id/false             cancel now (+ refund lines); refuse a request (+ reason)
 * - PUT    /business/reservation/update/:id                         new dates and/or note
 * - DELETE /business/reservation/:id                                delete a cancelled booking
 */

export const RESERVATIONS = "/api/v1/business/reservation";
const TIMEOUT_MS = 10_000;

export type Sent = { ok: true; data: unknown } | { ok: false; status: number; body: unknown };

/**
 * POST / PUT a JSON body, DELETE, or a GET that changes state (`accept/:id`); the envelope's
 * `data`, or the status and error body (0: no answer).
 */
export async function send(
  client: Client,
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  body?: Record<string, unknown>,
): Promise<Sent> {
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    // Swagger has no request or response schema for these routes: the paths are cast.
    const { data, error, response } =
      method === "GET"
        ? await client.GET(path as typeof RESERVATIONS, {
            params: { query: {} as never },
            signal,
          })
        : method === "POST"
          ? await client.POST(path as "/api/v1/business/reservation/add", {
              body: (body ?? {}) as never,
              signal,
            })
          : method === "PUT"
            ? await client.PUT(
                path as "/api/v1/business/CustomerList/updateCustomerInfo/{user_ordinary_id}",
                {
                  params: { path: { user_ordinary_id: "" } } as never,
                  body: (body ?? {}) as never,
                  signal,
                },
              )
            : await client.DELETE(path as "/api/v1/business/reservation/{id}", {
                params: { path: { id: "" } } as never,
                signal,
              });
    const ok: unknown = data;
    if (response.ok) return { ok: true, data: isRow(ok) ? ok.data : null };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

export type Failure = {
  error: "session" | "not_found" | "rate_limited" | "unavailable" | "backend";
  /** Backend texts (in the request language), joined. */
  message?: string;
  /** Backend field keys with problems (`unit_ids`, `payment_method.0.amount`, …). */
  fields?: string[];
};

/** A failed backend answer -> what the page says. */
export function failureOf(status: number, body: unknown): Failure {
  if (status === 0) return { error: "unavailable" };
  if (status === 401 || status === 403) return { error: "session" };
  if (status === 404) return { error: "not_found" };
  if (status === 429) return { error: "rate_limited" };
  if (status === 400 || status === 422) {
    const errors = isRow(body) && isRow(body.errors) ? body.errors : {};
    const texts = Object.values(errors).flatMap((v) => {
      const first = Array.isArray(v) ? str(v[0]) : str(v);
      return first ? [first] : [];
    });
    const message = isRow(body) ? str(body.message) : null;
    // The field texts; the summary `message` only when there are none (it repeats the first).
    const all = (texts.length ? [...new Set(texts)] : message ? [message] : []).join(" ");
    return {
      error: "backend",
      ...(all ? { message: all } : {}),
      ...(Object.keys(errors).length ? { fields: Object.keys(errors) } : {}),
    };
  }
  return { error: "unavailable" };
}

const methodsProblemOf = (status: number, body: unknown): string | null =>
  status === 400 || status === 422 ? (failureOf(status, body).message ?? null) : null;

/** Everything the "add booking" form needs; null when the units cannot be read. */
export async function getBookingFormData(locale: Locale): Promise<BookingFormData | null> {
  const client = await businessClient(locale);
  if (!client) return null;
  const [units, payments, contracts] = await Promise.all([
    getData(client, `${RESERVATIONS}/getPropertiesAndUnitsForBusiness`, ""),
    getPaymentOptions(client),
    getData(client, "/api/v1/business/contract", ""),
  ]);
  if (!units.ok) return null;
  return {
    units: unitOptionsOf(units.data, locale),
    contracts: contracts.ok ? contractOptionsOf(contracts.data) : [],
    ...payments,
  };
}

/** Payment methods and banks; the backend refuses (400) until banks are linked to accounts. */
export async function getPaymentOptions(
  client: Client,
): Promise<Pick<BookingFormData, "methods" | "methodsProblem" | "banks">> {
  try {
    const { data, error, response } = await client.GET(`${RESERVATIONS}/payment-methods`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = data;
    if (response.ok && isRow(body)) return { ...paymentOptionsOf(body.data), methodsProblem: null };
    return { methods: null, banks: [], methodsProblem: methodsProblemOf(response.status, error) };
  } catch {
    return { methods: null, banks: [], methodsProblem: null };
  }
}

/** The owner's customers whose name or phone contains `q` (first 20). */
export async function findCustomers(client: Client, q: string): Promise<CustomerOption[] | null> {
  const query = new URLSearchParams({ type: "1", per_page: "20", page: "1" });
  if (q.trim()) query.set("q", q.trim().slice(0, 100));
  const result = await getData(client, "/api/v1/business/CustomerList/search", query.toString());
  return result.ok ? customerOptionsOf(result.data) : null;
}
