import type { NationalAddress } from "@/lib/business/account-settings";
import { isRow, str } from "@/lib/business/map";
import type { SearchParams } from "@/lib/business/query";
import { accountRoutes } from "./routes";

/**
 * The account settings of the ordinary user (design user-dashboard: معلومات شخصية, تسجيل الدخول
 * والامان, معلومات الموقع, اشعارات). Pure: used by the pages, the forms and the server actions.
 * Backend (withunew-back, ordinary token, always the signed-in user's own account):
 * - GET    ordinaries/showProfileUserOrdinary   the profile (+ `last_update_password_at`)
 * - POST   ordinaries/updateProfileUserOrdinary personal info and national address (JSON)
 * - POST   ordinaries/updatePassword            `{ old_password?, new_password }`
 * - POST   ordinaries/sendConfirmPhone          `{ current_phone, new_phone, type_message }`
 * - POST   ordinaries/updatePhoneNumber         `{ confirmation_code }`
 * - DELETE ordinaries/stopAccount               deactivates the account
 */

export type AccountType = "individual" | "company";
export type IdentityType = "identity" | "residence";
export const ACCOUNT_TYPES: readonly AccountType[] = ["individual", "company"];
export const IDENTITY_TYPES: readonly IdentityType[] = ["identity", "residence"];

export type MyProfile = {
  name: string | null;
  type: AccountType | null;
  email: string | null;
  /** As stored (ordinary phones are kept as the user typed them at login). */
  phone: string | null;
  identityType: IdentityType | null;
  identityNumber: string | null;
  /** `YYYY-MM-DD`. */
  birthDate: string | null;
  nationality: string | null;
  /** ISO time of the last password change, or null. */
  passwordUpdatedAt: string | null;
  address: NationalAddress;
};

const oneOf = <T extends string>(values: readonly T[], v: unknown): T | null =>
  typeof v === "string" && (values as readonly string[]).includes(v) ? (v as T) : null;

/** `GET ordinaries/showProfileUserOrdinary` -> the settings' view, or null. */
export function toMyProfile(data: unknown): MyProfile | null {
  if (!isRow(data) || !str(data.id)) return null;
  const day = str(data.date_of_birth);
  return {
    name: str(data.username) ?? str(data.company_name),
    type: oneOf(ACCOUNT_TYPES, data.type),
    email: str(data.email),
    phone: str(data.phone),
    identityType: oneOf(IDENTITY_TYPES, data.identity_type),
    identityNumber: str(data.identity_residence),
    birthDate: day && /^\d{4}-\d{2}-\d{2}/.test(day) ? day.slice(0, 10) : null,
    nationality: str(data.nationality),
    passwordUpdatedAt: str(data.last_update_password_at),
    address: {
      country: str(data.national_address_country),
      neighborhood: str(data.national_address_neighborhood),
      street: str(data.national_address_street),
      buildingNum: str(data.national_address_building_num),
      postalCode: str(data.national_address_postal_code),
      subNumber: str(data.national_address_sub_number),
    },
  };
}

/* ---------- Notices and dialogs ---------- */

export const PROFILE_NOTICES = [
  "saved",
  "password_updated",
  "phone_updated",
  "deactivate_failed",
] as const;
export type ProfileNotice = (typeof PROFILE_NOTICES)[number];

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export const parseProfileNotice = (params: SearchParams): ProfileNotice | null => {
  const value = first(params.notice);
  return (PROFILE_NOTICES as readonly string[]).includes(value) ? (value as ProfileNotice) : null;
};

/** The security page's dialogs. */
export type MySecurityDialog = "password" | "phone" | "deactivate";
export const parseMySecurityDialog = (params: SearchParams): MySecurityDialog | null => {
  const value = first(params.dialog);
  return value === "password" || value === "phone" || value === "deactivate" ? value : null;
};

export const mySecurityHref = (
  extra: { dialog?: MySecurityDialog; notice?: ProfileNotice } = {},
) => {
  const query = new URLSearchParams();
  if (extra.dialog) query.set("dialog", extra.dialog);
  if (extra.notice) query.set("notice", extra.notice);
  const text = query.toString();
  return text ? `${accountRoutes.security}?${text}` : accountRoutes.security;
};

export const personalHref = (extra: { edit?: boolean; notice?: ProfileNotice } = {}) => {
  const query = new URLSearchParams();
  if (extra.edit) query.set("dialog", "edit");
  if (extra.notice) query.set("notice", extra.notice);
  const text = query.toString();
  return text ? `${accountRoutes.personal}?${text}` : accountRoutes.personal;
};

export const parsePersonalDialog = (params: SearchParams): boolean =>
  first(params.dialog) === "edit";

/* ---------- Personal info ---------- */

/** Fields of the edit dialog, in the design's order (phone is shown, changed on the security page). */
export const PROFILE_FIELDS = [
  "name",
  "email",
  "type",
  "identityType",
  "identityNumber",
  "birthDate",
  "nationality",
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];
export type ProfileValues = Partial<Record<ProfileField, string>>;
export type ProfileFieldError = "required" | "email" | "date" | "too_long" | "choice";

export const PROFILE_MAX = 255;

/** Form field -> backend field of `updateProfileUserOrdinary`. */
const BACKEND_FIELDS: Record<ProfileField, string> = {
  name: "username",
  email: "email",
  type: "type",
  identityType: "identity_type",
  identityNumber: "identity_residence",
  birthDate: "date_of_birth",
  nationality: "nationality",
};

export type ProfileFormState = {
  error?: "invalid" | "backend" | "unavailable" | "session" | "rate_limited";
  message?: string;
  fieldErrors?: Partial<Record<ProfileField, ProfileFieldError>>;
  values?: ProfileValues;
  seq?: number;
};

export const profileValues = (p: MyProfile): ProfileValues => ({
  name: p.name ?? "",
  email: p.email ?? "",
  type: p.type ?? "",
  identityType: p.identityType ?? "",
  identityNumber: p.identityNumber ?? "",
  birthDate: p.birthDate ?? "",
  nationality: p.nationality ?? "",
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A real calendar day `YYYY-MM-DD`. */
function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * The full name is needed; the rest is optional. A field left empty keeps the saved value (the
 * backend cannot clear the e-mail, the ID number or the birth date), so only filled fields are
 * sent. Formats: e-mail, a real day, one of the listed choices.
 */
export function checkProfile(
  values: ProfileValues,
):
  | { ok: true; body: Record<string, string> }
  | { ok: false; fieldErrors: Partial<Record<ProfileField, ProfileFieldError>> } {
  const fieldErrors: Partial<Record<ProfileField, ProfileFieldError>> = {};
  const body: Record<string, string> = {};
  for (const field of PROFILE_FIELDS) {
    const value = (values[field] ?? "").trim();
    if (!value) {
      if (field === "name") fieldErrors[field] = "required";
      continue;
    }
    if (value.length > PROFILE_MAX) fieldErrors[field] = "too_long";
    else if (field === "email" && !EMAIL.test(value)) fieldErrors[field] = "email";
    else if (field === "birthDate" && !isDay(value)) fieldErrors[field] = "date";
    else if (field === "type" && !oneOf(ACCOUNT_TYPES, value)) fieldErrors[field] = "choice";
    else if (field === "identityType" && !oneOf(IDENTITY_TYPES, value)) {
      fieldErrors[field] = "choice";
    }
    body[BACKEND_FIELDS[field]] = value;
  }
  return Object.keys(fieldErrors).length > 0 ? { ok: false, fieldErrors } : { ok: true, body };
}

/* ---------- Password ---------- */

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const PASSWORD_FIELDS = ["oldPassword", "newPassword", "confirmPassword"] as const;
export type PasswordField = (typeof PASSWORD_FIELDS)[number];
export type PasswordFieldError = "required" | "short" | "too_long" | "mismatch" | "wrong";

export type PasswordFormState = {
  error?: "invalid" | "backend" | "unavailable" | "session" | "rate_limited";
  message?: string;
  fieldErrors?: Partial<Record<PasswordField, PasswordFieldError>>;
  seq?: number;
};

/**
 * The new password (at least 8 characters, the backend's rule) typed twice. The old one may be
 * left empty by an account that never had a password; the backend checks it otherwise.
 */
export function checkPassword(
  values: Partial<Record<PasswordField, string>>,
):
  | { ok: true; body: { old_password?: string; new_password: string } }
  | { ok: false; fieldErrors: Partial<Record<PasswordField, PasswordFieldError>> } {
  const fieldErrors: Partial<Record<PasswordField, PasswordFieldError>> = {};
  const oldPassword = values.oldPassword ?? "";
  const newPassword = values.newPassword ?? "";
  const confirm = values.confirmPassword ?? "";
  if (!newPassword) fieldErrors.newPassword = "required";
  else if (newPassword.length < PASSWORD_MIN) fieldErrors.newPassword = "short";
  else if (newPassword.length > PASSWORD_MAX) fieldErrors.newPassword = "too_long";
  if (!confirm) fieldErrors.confirmPassword = "required";
  else if (newPassword && confirm !== newPassword) fieldErrors.confirmPassword = "mismatch";
  if (oldPassword.length > PASSWORD_MAX) fieldErrors.oldPassword = "too_long";
  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };
  return {
    ok: true,
    body: oldPassword
      ? { old_password: oldPassword, new_password: newPassword }
      : { new_password: newPassword },
  };
}

/* ---------- Phone change ---------- */

/**
 * The new login phone as the user typed it (spaces and dashes dropped): ordinary accounts log in
 * with the phone exactly as typed, so it is not rewritten. Null when it is not 9 to 15 digits
 * (an optional leading `+`).
 */
export function cleanOrdinaryPhone(value: string): string | null {
  const phone = value.replace(/[\s-]/g, "");
  return /^\+?\d{9,15}$/.test(phone) ? phone : null;
}

/** `20/05/2026` in Riyadh time, or null. */
export function passwordDay(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Riyadh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
  return parts;
}
