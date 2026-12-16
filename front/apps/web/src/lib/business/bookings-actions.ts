"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import {
  addBody,
  bookedDaysOf,
  customerOptionsOf,
  draftProblem,
  paidOf,
  parseDraft,
  quoteBody,
  quoteOf,
  type BookedDay,
  type BookingFormData,
  type BookingStep,
  type CustomerOption,
  type Quote,
} from "./booking-form";
import { refundLines, type EditInput, type RefundInput } from "./booking-edit";
import {
  failureOf,
  findCustomers,
  getPaymentOptions,
  RESERVATIONS,
  send,
  type Failure,
} from "./bookings-backend";
import { businessClient, today } from "./data";
import { REFUSAL_REASON_MAX } from "./requests";
import { isRow, str } from "./map";
import { isUuid } from "./query";

/**
 * Server actions of the bookings page (cancel with refund, delete, edit) and of the "add booking" form (quote,
 * customers, save). Each one calls the backend with the signed-in owner's token; the backend
 * only lets the owner touch their own bookings, units and customers. Routes: ./bookings-backend.ts.
 */

const localeOf = (value: unknown): Locale => (isLocale(value) ? value : defaultLocale);

export type ActionResult = { ok: true } | ({ ok: false } & Failure);

const sessionLost: ActionResult = { ok: false, error: "session" };

/**
 * Cancels a booking now (`cancellation/:id/false`) with what is paid back: one refund line (method,
 * amount, bank) or none. The backend refuses more than the received amount and records the
 * refund as the credit note of the booking's invoice.
 */
export async function cancelBookingAction(
  locale: string,
  id: string,
  refund: RefundInput | null = null,
  received = 0,
): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "not_found" };
  const lines = refundLines(refund, Number.isFinite(received) ? received : 0);
  if (!lines) return { ok: false, error: "backend", fields: ["refund"] };
  const client = await businessClient(localeOf(locale));
  if (!client) return sessionLost;
  const sent = await send(client, "POST", `${RESERVATIONS}/cancellation/${id}/false`, {
    payment_methods: lines,
  });
  return sent.ok ? { ok: true } : { ok: false, ...failureOf(sent.status, sent.body) };
}

/**
 * "قبول" of a request (`GET accept/:id`): it waits for the guest's payment from now on (24 hours).
 * The backend refuses (in the page's language) when the arrival time passed, the request no
 * longer waits for the owner, or the dates are held by another booking.
 */
export async function acceptBookingAction(locale: string, id: string): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "not_found" };
  const client = await businessClient(localeOf(locale));
  if (!client) return sessionLost;
  const sent = await send(client, "GET", `${RESERVATIONS}/accept/${id}`);
  return sent.ok ? { ok: true } : { ok: false, ...failureOf(sent.status, sent.body) };
}

/**
 * "رفض" of a request: the cancellation now (`cancellation/:id/false`) with the optional reason; the
 * backend keeps a cancelled request as refused, with the reason, for both sides.
 */
export async function refuseBookingAction(
  locale: string,
  id: string,
  reason: string,
): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "not_found" };
  const text = typeof reason === "string" ? reason.trim().slice(0, REFUSAL_REASON_MAX) : "";
  const client = await businessClient(localeOf(locale));
  if (!client) return sessionLost;
  const sent = await send(client, "POST", `${RESERVATIONS}/cancellation/${id}/false`, {
    ...(text ? { reason: text } : {}),
  });
  return sent.ok ? { ok: true } : { ok: false, ...failureOf(sent.status, sent.body) };
}

export type RefundOptions = Pick<BookingFormData, "methods" | "methodsProblem" | "banks">;

/** Payment methods and banks for the refund of the cancel dialog (read when it opens). */
export async function refundOptionsAction(locale: string): Promise<RefundOptions> {
  const client = await businessClient(localeOf(locale));
  if (!client) return { methods: null, methodsProblem: null, banks: [] };
  return getPaymentOptions(client);
}

/** New dates and/or the note of a booking (`PUT update/:id`); only the changed fields are sent. */
export async function updateBookingAction(
  locale: string,
  id: string,
  input: EditInput,
): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "not_found" };
  const body: Record<string, unknown> = {};
  if (typeof input.from === "string") body.from = input.from.slice(0, 19);
  if (typeof input.to === "string") body.to = input.to.slice(0, 19);
  if (typeof input.note === "string") body.note = input.note.slice(0, 5000);
  if (!Object.keys(body).length) return { ok: true };
  const client = await businessClient(localeOf(locale));
  if (!client) return sessionLost;
  const sent = await send(client, "PUT", `${RESERVATIONS}/update/${id}`, body);
  return sent.ok ? { ok: true } : { ok: false, ...failureOf(sent.status, sent.body) };
}

/** Deletes a cancelled booking (the backend refuses other statuses; it keeps the row with `deleted_at`). */
export async function deleteBookingAction(locale: string, id: string): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "not_found" };
  const client = await businessClient(localeOf(locale));
  if (!client) return sessionLost;
  const sent = await send(client, "DELETE", `${RESERVATIONS}/${id}`);
  return sent.ok ? { ok: true } : { ok: false, ...failureOf(sent.status, sent.body) };
}

export type QuoteResult = { ok: true; quote: Quote } | ({ ok: false } & Failure);

/** The price of the draft (the summary of the form). The snapshot id is not kept. */
export async function quoteBookingAction(locale: string, draftJson: string): Promise<QuoteResult> {
  const lang = localeOf(locale);
  const draft = parseDraft(draftJson);
  if (!draft) return { ok: false, error: "backend" };
  const client = await businessClient(lang);
  if (!client) return { ok: false, error: "session" };
  const sent = await send(
    client,
    "POST",
    `${RESERVATIONS}/CalculateTheReservationPrice`,
    quoteBody(draft),
  );
  if (!sent.ok) return { ok: false, ...failureOf(sent.status, sent.body) };
  const quote = quoteOf(sent.data, lang);
  return quote ? { ok: true, quote } : { ok: false, error: "unavailable" };
}

/**
 * The booked and blocked days (from today) of the picked units, for the period fields: shown
 * there, and a period over one of them cannot go on (`getOverlappingDaysWithHours`).
 */
export async function bookedDaysAction(
  locale: string,
  unitIds: string[],
): Promise<{ ok: true; days: BookedDay[] } | { ok: false }> {
  const ids = Array.isArray(unitIds) ? unitIds.filter((id) => isUuid(id)).slice(0, 50) : [];
  if (!ids.length) return { ok: true, days: [] };
  const client = await businessClient(localeOf(locale));
  if (!client) return { ok: false };
  const sent = await send(client, "POST", `${RESERVATIONS}/getOverlappingDaysWithHours`, {
    units_id: ids,
  });
  return sent.ok ? { ok: true, days: bookedDaysOf(sent.data, today()) } : { ok: false };
}

export type SaveResult =
  { ok: true; id: string | null } | ({ ok: false; step?: BookingStep } & Failure);

/** Backend fields -> the step of the form that holds them. */
function stepOfField(field: string): BookingStep | undefined {
  if (/^(payment_method|totalPaymentsError|payments)/.test(field)) return "payment";
  if (/^(code_coupon|rent_discount|insurance|additional_services|contract|tax_rate)/.test(field))
    return "pricing";
  if (/^(unit_ids|from|to|status|user_ordinary_id|escorts|reservationPrice_id)/.test(field))
    return "booking";
  return undefined;
}

/**
 * Saves the booking: a fresh quote (snapshots are one-use), then `reservation/add` from it. The
 * draft is checked again here; the backend checks the units, the customer and the payments.
 */
export async function createBookingAction(locale: string, draftJson: string): Promise<SaveResult> {
  const lang = localeOf(locale);
  const draft = parseDraft(draftJson);
  if (!draft) return { ok: false, error: "backend" };
  const invalid = draftProblem(draft);
  if (invalid) return { ok: false, error: "backend", step: invalid };
  const client = await businessClient(lang);
  if (!client) return { ok: false, error: "session" };

  const quoted = await send(
    client,
    "POST",
    `${RESERVATIONS}/CalculateTheReservationPrice`,
    quoteBody(draft),
  );
  if (!quoted.ok) {
    const failure = failureOf(quoted.status, quoted.body);
    return { ok: false, ...failure, step: stepOfField(failure.fields?.[0] ?? "") ?? "booking" };
  }
  const priceId = isRow(quoted.data) ? str(quoted.data.reservation_price_id) : null;
  if (!priceId) return { ok: false, error: "unavailable" };
  // The backend refuses payments above the price too; this keeps the message on the right step.
  const final = quoteOf(quoted.data, lang)?.final ?? null;
  if (final !== null && paidOf(draft) > final) {
    return { ok: false, error: "backend", step: "payment", fields: ["totalPaymentsError"] };
  }

  const added = await send(client, "POST", `${RESERVATIONS}/add`, addBody(draft, priceId));
  if (!added.ok) {
    const failure = failureOf(added.status, added.body);
    const step = (failure.fields ?? []).map(stepOfField).find(Boolean);
    return { ok: false, ...failure, ...(step ? { step } : {}) };
  }
  const id = isRow(added.data) ? str(added.data.id) : null;
  return { ok: true, id: id && isUuid(id) ? id : null };
}

/** The owner's customers whose name or phone contains `q`. */
export async function searchCustomersAction(
  locale: string,
  q: string,
): Promise<{ ok: true; customers: CustomerOption[] } | { ok: false }> {
  const client = await businessClient(localeOf(locale));
  if (!client) return { ok: false };
  const customers = await findCustomers(client, typeof q === "string" ? q : "");
  return customers ? { ok: true, customers } : { ok: false };
}

export type NewCustomer = {
  username: string;
  phone: string;
  identityType: "identity" | "residence";
  identity: string;
  nationality: string;
  city: string;
  country: string;
  type: "individual" | "company";
};

export type CustomerResult = { ok: true; customer: CustomerOption } | ({ ok: false } & Failure);

const text = (v: unknown, max = 255) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Adds a customer to the owner's list (POST /business/CustomerList/add). */
export async function addCustomerAction(
  locale: string,
  input: NewCustomer,
): Promise<CustomerResult> {
  const client = await businessClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const body = {
    username: text(input.username),
    phone: text(input.phone, 20),
    identity_type: input.identityType === "residence" ? "residence" : "identity",
    identity_residence: text(input.identity),
    nationality: text(input.nationality),
    city: text(input.city),
    country: text(input.country),
    type: input.type === "company" ? "company" : "individual",
    ...(input.type === "company" ? { company_name: text(input.username) } : {}),
  };
  const sent = await send(client, "POST", "/api/v1/business/CustomerList/add", body);
  if (!sent.ok) return { ok: false, ...failureOf(sent.status, sent.body) };
  const customer = customerOptionsOf(sent.data)[0];
  return customer ? { ok: true, customer } : { ok: false, error: "unavailable" };
}
