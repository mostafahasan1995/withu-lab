import { mediaSrc } from "@/lib/media";
import { isRow, obj, str } from "./map";
import type { SearchParams } from "./query";
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from "./unit-photos";

/**
 * Account settings of the business owner ("اعدادات الحساب", design business-account). Pure:
 * used by the pages, the forms and the server actions. Backend (withunew-back, business token,
 * always the signed-in owner's own account):
 * - GET    business/profile                 `user`: phone, national address, logo, seal
 * - POST   business/sendConfirmPhone        `{ current_phone, new_phone, type_message }`: a
 *          code goes to the NEW phone (business phones are stored as `9665…`)
 * - POST   business/updatePhone             `{ confirmation_code }`: the phone changes
 * - DELETE business/stopAccount             deactivates the account (soft delete; the tokens
 *          stop working and the phone cannot log in again until an admin restores it)
 * - POST   business/updateProfileBusiness   national address fields (JSON), or `logo` /
 *          `seal` image files (multipart)
 */

/** The four pages, in the sidebar's order (agent of the shell adds the entries). */
export const settingsRoutes = {
  security: "/business/settings/security",
  location: "/business/settings/location",
  branding: "/business/settings/branding",
  notifications: "/business/settings/notifications",
} as const;

export type NationalAddress = {
  country: string | null;
  neighborhood: string | null;
  street: string | null;
  buildingNum: string | null;
  postalCode: string | null;
  subNumber: string | null;
};

export type AccountProfile = {
  /** As stored: `9665…`. */
  phone: string | null;
  email: string | null;
  address: NationalAddress;
  /** `/media/…` URLs of the stored images, or null. */
  logo: string | null;
  seal: string | null;
};

/** `GET business/profile` (`{ user }`) -> the settings' view, or null. */
export function toAccountProfile(data: unknown): AccountProfile | null {
  const user = obj(obj(data).user);
  if (!isRow(obj(data).user)) return null;
  return {
    phone: str(user.phone),
    email: str(user.email),
    address: {
      country: str(user.national_address_country),
      neighborhood: str(user.national_address_neighborhood),
      street: str(user.national_address_street),
      buildingNum: str(user.national_address_building_num),
      postalCode: str(user.national_address_postal_code),
      subNumber: str(user.national_address_sub_number),
    },
    logo: mediaSrc(user.logo),
    seal: mediaSrc(user.seal),
  };
}

/* ---------- Notices ---------- */

export const SETTINGS_NOTICES = ["phone_updated", "saved", "deactivate_failed"] as const;
export type SettingsNotice = (typeof SETTINGS_NOTICES)[number];

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export const parseSettingsNotice = (params: SearchParams): SettingsNotice | null => {
  const value = first(params.notice);
  return (SETTINGS_NOTICES as readonly string[]).includes(value) ? (value as SettingsNotice) : null;
};

/** The security page's dialog: change the phone, or deactivate the account. */
export type SecurityDialog = "phone" | "deactivate";
export const parseSecurityDialog = (params: SearchParams): SecurityDialog | null => {
  const value = first(params.dialog);
  return value === "phone" || value === "deactivate" ? value : null;
};

export const securityHref = (extra: { dialog?: SecurityDialog; notice?: SettingsNotice } = {}) => {
  const query = new URLSearchParams();
  if (extra.dialog) query.set("dialog", extra.dialog);
  if (extra.notice) query.set("notice", extra.notice);
  const text = query.toString();
  return text ? `${settingsRoutes.security}?${text}` : settingsRoutes.security;
};

/* ---------- Phone change ---------- */

const SAUDI_MOBILE = /^(?:05|5|9665)(\d{8})$/;

/**
 * The phone as business accounts are stored and log in (`9665` + 8 digits), from what was
 * typed next to the `+966` prefix (`5…`, `05…`, `9665…`; spaces, dashes and a leading `+` / `00`
 * are ignored). Null when it is not a Saudi mobile: business login accepts nothing else.
 */
export function normalizeBusinessPhone(value: string): string | null {
  const digits = value.replace(/[\s-]/g, "").replace(/^(\+|00)/, "");
  const saudi = SAUDI_MOBILE.exec(digits);
  return saudi ? `9665${saudi[1]}` : null;
}

/** The phone with only its last 4 digits shown (`+966 ** *** 3357`), for the notifications page. */
export function maskedPhone(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return null;
  return `+966 ** *** ${digits.slice(-4)}`;
}

/** One OTP code as the backend takes it (`checkCode` sends 4 digits). */
export const isPhoneCode = (value: string) => /^\d{4}$/.test(value.trim());

export type PhoneChangeState = {
  step?: "code";
  /** The new phone (`9665…`) the code went to. */
  phone?: string;
  /** What was typed in the phone field (kept after an error). */
  typed?: string;
  error?: "phone" | "code" | "same" | "backend" | "unavailable" | "session" | "rate_limited";
  message?: string;
  seq?: number;
};

/* ---------- National address ---------- */

/** Form field names (also the input ids, prefixed with `location-`), in the design's order. */
export const ADDRESS_FIELDS = [
  "country",
  "neighborhood",
  "street",
  "buildingNum",
  "postalCode",
  "subNumber",
] as const;
export type AddressField = (typeof ADDRESS_FIELDS)[number];
export type AddressValues = Partial<Record<AddressField, string>>;

/** Form field -> backend field of `updateProfileBusiness`. */
export const ADDRESS_BACKEND_FIELDS: Record<AddressField, string> = {
  country: "national_address_country",
  neighborhood: "national_address_neighborhood",
  street: "national_address_street",
  buildingNum: "national_address_building_num",
  postalCode: "national_address_postal_code",
  subNumber: "national_address_sub_number",
};

export const ADDRESS_MAX = 255;

export type AddressFieldError = "too_long" | "format";

/** Exact digit counts (owner's rule, also checked by the backend): an empty field is allowed. */
export const ADDRESS_DIGITS: Partial<Record<AddressField, number>> = {
  buildingNum: 4,
  postalCode: 5,
};

export type AddressFormState = {
  error?: "invalid" | "backend" | "unavailable" | "session" | "rate_limited";
  message?: string;
  fieldErrors?: Partial<Record<AddressField, AddressFieldError>>;
  values?: AddressValues;
  seq?: number;
};

export const addressValues = (address: NationalAddress): AddressValues =>
  Object.fromEntries(ADDRESS_FIELDS.map((field) => [field, address[field] ?? ""]));

/**
 * Every field is optional; the building number is exactly 4 digits and the postal code exactly
 * 5 when given. Each field is sent, so an emptied field is cleared.
 */
export function checkAddress(
  values: AddressValues,
):
  | { ok: true; body: Record<string, string> }
  | { ok: false; fieldErrors: Partial<Record<AddressField, AddressFieldError>> } {
  const fieldErrors: Partial<Record<AddressField, AddressFieldError>> = {};
  const body: Record<string, string> = {};
  for (const field of ADDRESS_FIELDS) {
    const value = (values[field] ?? "").trim();
    const digits = ADDRESS_DIGITS[field];
    if (value.length > ADDRESS_MAX) fieldErrors[field] = "too_long";
    else if (digits && value && !new RegExp(`^\\d{${digits}}$`).test(value)) {
      fieldErrors[field] = "format";
    }
    body[ADDRESS_BACKEND_FIELDS[field]] = value;
  }
  return Object.keys(fieldErrors).length > 0 ? { ok: false, fieldErrors } : { ok: true, body };
}

/* ---------- Stamp and logo ---------- */

export const BRANDING_FIELDS = ["seal", "logo"] as const;
export type BrandingField = (typeof BRANDING_FIELDS)[number];

/** JPEG, PNG or WebP up to 5 MB, like the unit photos (the media proxy serves only images). */
export const BRANDING_TYPES = PHOTO_TYPES;
export const BRANDING_ACCEPT = PHOTO_TYPES.join(",");
export const BRANDING_MAX_BYTES = PHOTO_MAX_BYTES;

export type BrandingProblem = "file_type" | "file_size";

export function brandingProblem(file: { type: string; size: number }): BrandingProblem | null {
  if (!(BRANDING_TYPES as readonly string[]).includes(file.type)) return "file_type";
  if (file.size > BRANDING_MAX_BYTES) return "file_size";
  return null;
}

export type BrandingFormState = {
  error?: "empty" | "invalid" | "backend" | "unavailable" | "session" | "rate_limited";
  message?: string;
  fieldErrors?: Partial<Record<BrandingField, BrandingProblem>>;
  seq?: number;
};
