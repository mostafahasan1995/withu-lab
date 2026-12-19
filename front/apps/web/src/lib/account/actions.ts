"use server";

import { endSession } from "@withu/auth";
import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { sessionConfig } from "@/lib/auth";
import {
  ADDRESS_FIELDS,
  checkAddress,
  isPhoneCode,
  type AddressFormState,
  type AddressValues,
  type PhoneChangeState,
} from "@/lib/business/account-settings";
import { failureOf, send } from "@/lib/business/bookings-backend";
import { isUuid } from "@/lib/business/query";
import { cancelRefusalOf, REASON_MAX, type CancelResult } from "./bookings";
import { getMyProfile, ordinaryClient, RESERVATIONS, UPDATE_PROFILE } from "./data";
import {
  deleteNotifications,
  readAllNotifications,
  readNotification,
} from "./notifications-backend";
import {
  checkPassword,
  checkProfile,
  cleanOrdinaryPhone,
  mySecurityHref,
  personalHref,
  PASSWORD_FIELDS,
  PROFILE_FIELDS,
  type PasswordFormState,
  type ProfileFormState,
  type ProfileValues,
} from "./profile";
import { accountRoutes } from "./routes";

/**
 * Server actions of the user dashboard. Each one calls the backend with the signed-in ordinary
 * user's token, so it only ever changes this user's own data (routes in ./bookings.ts and
 * ./profile.ts). The forms work without JavaScript.
 */

const localeOf = (value: unknown): Locale => (isLocale(value) ? value : defaultLocale);

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** A failed write -> the generic error codes of the forms. */
function formFailure(status: number, body: unknown) {
  const failure = failureOf(status, body);
  if (failure.error === "not_found") return { error: "unavailable" as const };
  return { error: failure.error, message: failure.message };
}

/* ---------- Bookings ---------- */

/**
 * "الغاء" of a booking: cancelled now (`cancellation/:id/false`), or, for a confirmed WithU
 * booking, a cancellation request with the user's reason (`cancellation/:id/true`). The backend
 * applies its rules (start day, the lessor's terms, reception bookings) and refuses with a reason.
 */
export async function cancelMyBookingAction(
  locale: string,
  id: string,
  reason: string | null,
): Promise<CancelResult> {
  if (!isUuid(id)) return { ok: false, error: "not_found" };
  const request = reason !== null;
  const why = (reason ?? "").trim().slice(0, REASON_MAX);
  if (request && !why) return { ok: false, error: "reason" };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false, error: "session" };
  const sent = await send(
    client,
    "POST",
    `${RESERVATIONS}/cancellation/${id}/${request ? "true" : "false"}`,
    request ? { reason: why } : {},
  );
  if (sent.ok) return { ok: true, mode: request ? "request" : "now" };
  const failure = failureOf(sent.status, sent.body);
  const refusal = cancelRefusalOf(failure.message);
  return { ok: false, error: failure.error, message: failure.message, ...(refusal && { refusal }) };
}

/* ---------- Personal info ---------- */

/** "حفظ" of the personal info dialog. */
export async function saveProfileAction(
  prev: ProfileFormState,
  form: FormData,
): Promise<ProfileFormState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const values: ProfileValues = Object.fromEntries(
    PROFILE_FIELDS.map((field) => [field, text(form, field)]),
  );
  const checked = checkProfile(values);
  if (!checked.ok) return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq };
  const client = await ordinaryClient(locale);
  if (!client) return { error: "session", values, seq };
  const sent = await send(client, "POST", UPDATE_PROFILE, checked.body);
  // A taken e-mail or ID number: the backend's message (it names the field).
  if (!sent.ok) return { ...formFailure(sent.status, sent.body), values, seq };
  redirect(`/${locale}${personalHref({ notice: "saved" })}`);
}

/* ---------- Password ---------- */

/** "حفظ" of the password dialog. */
export async function changePasswordAction(
  prev: PasswordFormState,
  form: FormData,
): Promise<PasswordFormState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const checked = checkPassword(
    Object.fromEntries(PASSWORD_FIELDS.map((field) => [field, text(form, field)])),
  );
  if (!checked.ok) return { error: "invalid", fieldErrors: checked.fieldErrors, seq };
  const client = await ordinaryClient(locale);
  if (!client) return { error: "session", seq };
  const sent = await send(client, "POST", "/api/v1/ordinaries/updatePassword", checked.body);
  if (!sent.ok) {
    // The form already checked the new password: a 400 is a wrong (or missing) old password.
    if (sent.status === 400)
      return { error: "invalid", fieldErrors: { oldPassword: "wrong" }, seq };
    return { ...formFailure(sent.status, sent.body), seq };
  }
  redirect(`/${locale}${mySecurityHref({ notice: "password_updated" })}`);
}

/* ---------- Phone ---------- */

/**
 * "تحديث" of the login phone. `intent=send`: the new phone (`phone`) gets a code; `intent=verify`:
 * the code (`code`) confirms it and the page comes back with a notice.
 */
export async function myPhoneChangeAction(
  prev: PhoneChangeState,
  form: FormData,
): Promise<PhoneChangeState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const client = await ordinaryClient(locale);
  if (!client) return { ...prev, error: "session", seq };

  if (text(form, "intent") === "verify") {
    const code = text(form, "code").trim();
    if (!isPhoneCode(code)) return { ...prev, error: "code", message: undefined, seq };
    const sent = await send(client, "POST", "/api/v1/ordinaries/updatePhoneNumber", {
      confirmation_code: code,
    });
    if (!sent.ok) {
      if (sent.status === 400) return { ...prev, error: "code", message: undefined, seq };
      return { ...prev, ...formFailure(sent.status, sent.body), seq };
    }
    redirect(`/${locale}${mySecurityHref({ notice: "phone_updated" })}`);
  }

  const typed = text(form, "phone");
  const phone = cleanOrdinaryPhone(typed);
  if (!phone) return { error: "phone", typed, seq };
  const profile = await getMyProfile(locale);
  if (profile.state !== "ok" || !profile.profile.phone) {
    return { error: "unavailable", typed, seq };
  }
  if (phone === profile.profile.phone) return { error: "same", typed, seq };
  const sent = await send(client, "POST", "/api/v1/ordinaries/sendConfirmPhone", {
    current_phone: profile.profile.phone,
    new_phone: phone,
    type_message: "sms",
  });
  if (!sent.ok) return { ...formFailure(sent.status, sent.body), typed, seq };
  return { step: "code", phone, typed, seq };
}

/**
 * "تعطيل الحساب" confirmed: the backend deactivates the account (its tokens stop working), the
 * web session ends and the login page opens. On a failure the page says so.
 */
export async function deactivateMyAccountAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const client = await ordinaryClient(locale);
  if (!client) redirect(`/${locale}/login`);
  const sent = await send(client, "DELETE", "/api/v1/ordinaries/stopAccount");
  if (!sent.ok && sent.status !== 401) {
    redirect(`/${locale}${mySecurityHref({ notice: "deactivate_failed" })}`);
  }
  await endSession(sessionConfig());
  redirect(`/${locale}/login`);
}

/* ---------- National address ---------- */

/** "حفظ" of the national address (same checks as the business page). */
export async function saveMyLocationAction(
  prev: AddressFormState,
  form: FormData,
): Promise<AddressFormState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const values: AddressValues = Object.fromEntries(
    ADDRESS_FIELDS.map((field) => [field, text(form, field)]),
  );
  const checked = checkAddress(values);
  if (!checked.ok) return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq };
  const client = await ordinaryClient(locale);
  if (!client) return { error: "session", values, seq };
  const sent = await send(client, "POST", UPDATE_PROFILE, checked.body);
  if (!sent.ok) return { ...formFailure(sent.status, sent.body), values, seq };
  redirect(`/${locale}${accountRoutes.location}?notice=saved`);
}

/* ---------- Notifications ---------- */

export type NotifyResult = { ok: boolean };

/** Click a notification row -> mark it read (`GET read/:id`). */
export async function markNotificationReadAction(
  locale: string,
  id: string,
): Promise<NotifyResult> {
  if (!isUuid(id)) return { ok: false };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false };
  return { ok: await readNotification(client, id) };
}

/** "تعليم الكل كمقروء" -> mark every notification read (`GET readAll`). */
export async function markAllNotificationsReadAction(locale: string): Promise<NotifyResult> {
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false };
  return { ok: await readAllNotifications(client) };
}

/** "حذف المحدد" -> delete the selected notifications (`POST delete`, `{ values }`). */
export async function deleteNotificationsAction(
  locale: string,
  ids: string[],
): Promise<NotifyResult> {
  const valid = Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && isUuid(id)) : [];
  if (!valid.length) return { ok: false };
  const client = await ordinaryClient(localeOf(locale));
  if (!client) return { ok: false };
  return { ok: await deleteNotifications(client, valid) };
}
