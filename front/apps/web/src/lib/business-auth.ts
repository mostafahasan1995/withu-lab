/**
 * Business sign-in and service-provider sign-up, one flow (design B03/B04, owner decision
 * 2026-12-16): phone -> a code by WhatsApp or SMS (`POST business/login`, `type_message`) ->
 * the code (`POST business/checkCode`, signs in) -> the business dashboard when the account has a
 * business profile, else the sign-up form (/register/provider) first.
 * Pure: the form, the server action and the tests share it.
 */

export type Channel = "sms" | "whatsapp";

/**
 * How long a code lives. `business/login` does not answer an expiry, so this is the backend's
 * default `OTP_TTL_SECONDS` (180 s, withunew-back src/config/env.validation.ts).
 */
export const CODE_TTL_SECONDS = 180;

/** The code is 4 digits, typed into 4 boxes. */
export const CODE_LENGTH = 4;

/** `business/checkCode` answers the account row: these are the sign-up's fields. */
const PROFILE_KEYS = [
  "username",
  "company_name",
  "email",
  "commercial_registration_no",
  "city_id",
] as const;

/**
 * Whether the account of a `business/checkCode` answer (`data`) has a business profile: any of
 * the sign-up fields set, the backend's own rule (`hasProfile`, business-register.service.ts).
 * An account the first login made has the phone only.
 */
export function hasBusinessProfile(account: unknown): boolean {
  if (typeof account !== "object" || account === null) return false;
  const row = account as Record<string, unknown>;
  return PROFILE_KEYS.some((key) => {
    const value = row[key];
    return typeof value === "string" ? value.trim() !== "" : value != null;
  });
}

/** `9665XXXXXXXX` -> `+966 5XXXXXXXX` (as the code box shows it); anything else as it is. */
export function displayPhone(phone: string): string {
  const match = /^966(\d{9})$/.exec(phone);
  return match ? `+966 ${match[1]}` : phone;
}

/** Seconds -> `mm:ss` (`02:49`). */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** The code typed into the boxes (`code_1` … `code_4`), digits only (Arabic-Indic ones too). */
export function codeOf(form: FormData): string {
  return Array.from({ length: CODE_LENGTH }, (_, i) => {
    const value = form.get(`code_${i + 1}`);
    return typeof value === "string" ? value : "";
  })
    .join("")
    .replace(/[٠-٩۰-۹]/g, (d) => String((d.charCodeAt(0) & 0xf) % 10))
    .replace(/\D/g, "");
}
