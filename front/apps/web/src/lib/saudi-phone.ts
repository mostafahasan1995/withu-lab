/**
 * Saudi mobile numbers of the sign-in forms (owner-approved, QA 2026-12-13): digits only, typed
 * as `05XXXXXXXX`, `5XXXXXXXX`, `9665XXXXXXXX` or `+9665XXXXXXXX`. The backend keeps a phone as
 * `9665XXXXXXXX` (withunew-back `normalizePhone`), the form the mobile app sends too.
 */

/** The most digits a phone may have (`9665` + 8). */
export const PHONE_MAX_DIGITS = 12;

const EASTERN_DIGITS = /[٠-٩۰-۹]/g;

/** What the phone input keeps: Arabic-Indic digits as 0-9, then digits only, at most 12. */
export function phoneDigits(raw: string): string {
  return raw
    .replace(EASTERN_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10))
    .replace(/\D/g, "")
    .slice(0, PHONE_MAX_DIGITS);
}

const SAUDI_MOBILE = /^(?:05|5|9665)(\d{8})$/;

/**
 * The two forms of a Saudi mobile: `local` (`05…`, what `business/login` takes) and
 * `international` (`9665…`, what the backend stores). Null for anything else.
 */
export function saudiMobile(raw: string): { local: string; international: string } | null {
  const match = SAUDI_MOBILE.exec(phoneDigits(raw));
  if (!match) return null;
  return { local: `05${match[1]}`, international: `9665${match[1]}` };
}
