import { z } from "zod";

/**
 * Service-provider sign-up (/register/provider). A provider is a business account: the phone
 * gets a code from `POST business/login` (as the business sign-in), then
 * `POST business/register` checks the code, saves the profile and answers like a login.
 * Pure: the form, the server action and the tests share it.
 */

/** The form fields, in form order. All are required except `cr`. */
export const SIGNUP_FIELDS = ["fullName", "establishment", "phone", "email", "city", "cr"] as const;
export type SignupField = (typeof SIGNUP_FIELDS)[number];

/** Form field -> `business/register` field (`users` column in the comment). */
export const API_FIELD = {
  fullName: "username", // users.username
  establishment: "company_name", // users.company_name
  phone: "phone", // users.phone (normalised to 9665...)
  email: "email", // users.email
  city: "city_id", // users.city_id
  cr: "commercial_registration_no", // users.commercial_registration_no
} as const satisfies Record<SignupField, string>;

export type FieldError = "required" | "invalid" | "taken" | "tooLong";
export type SignupError =
  "fields" | "invalid_code" | "account_exists" | "deactivated" | "rate_limited" | "unavailable";
export type Channel = "sms" | "whatsapp";
export type SignupValues = Record<SignupField, string> & { channel: Channel };

export type SignupState = {
  step?: "code";
  /** What was typed, so every step can show and post it again. */
  values?: SignupValues;
  fieldErrors?: Partial<Record<SignupField | "code", FieldError>>;
  error?: SignupError;
  /** The phone the backend sent the code to (9665...); shown only. */
  sentTo?: string;
  /** Counts the answers: the form is drawn anew with what was typed (a select keeps its choice). */
  seq?: number;
};

const MAX = 255;
const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};

/** The typed values of a sign-up form (trimmed). */
export function valuesOf(form: FormData): SignupValues {
  const values = Object.fromEntries(SIGNUP_FIELDS.map((f) => [f, text(form, f)])) as Record<
    SignupField,
    string
  >;
  return { ...values, channel: text(form, "channel") === "whatsapp" ? "whatsapp" : "sms" };
}

const isEmail = (value: string) => z.email().safeParse(value).success;
const isUuid = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

/**
 * The checks the backend makes too, so the code is only sent for a complete form: required
 * fields, the email format, at most 255 characters, a city of the list. The phone format is
 * left to the backend (`business/login` normalises Saudi mobiles).
 */
export function checkValues(values: SignupValues): Partial<Record<SignupField, FieldError>> {
  const errors: Partial<Record<SignupField, FieldError>> = {};
  for (const field of SIGNUP_FIELDS) {
    const value = values[field];
    if (!value) {
      if (field !== "cr") errors[field] = "required";
    } else if (value.length > MAX && field !== "city" && field !== "phone") {
      errors[field] = "tooLong";
    }
  }
  if (!errors.email && !isEmail(values.email)) errors.email = "invalid";
  if (!errors.city && !isUuid(values.city)) errors.city = "invalid";
  if (!errors.phone && values.phone.length > 20) errors.phone = "invalid";
  return errors;
}

/** The `business/register` body (an empty registration number is left out). */
export function registerBody(values: SignupValues, code: string): Record<string, string> {
  return {
    phone: values.phone,
    code,
    username: values.fullName,
    company_name: values.establishment,
    email: values.email,
    city_id: values.city,
    ...(values.cr ? { commercial_registration_no: values.cr } : {}),
  };
}

const FIELD_OF_API = Object.fromEntries(
  Object.entries(API_FIELD).map(([field, api]) => [api, field as SignupField]),
) as Record<string, SignupField>;

/**
 * The fields of a 422 from `business/register` (`errors: {field: [text]}`). The form already
 * checked what the DTO checks, so what is left is a database rule: the email or the registration
 * number of another account (`unique`), an unknown city (`exists`) or a phone the backend refuses.
 */
export function fieldErrorsOf(body: unknown): Partial<Record<SignupField, FieldError>> {
  const errors =
    typeof body === "object" && body !== null && "errors" in body ? body.errors : undefined;
  if (typeof errors !== "object" || errors === null) return {};
  const out: Partial<Record<SignupField, FieldError>> = {};
  for (const key of Object.keys(errors)) {
    const field = FIELD_OF_API[key];
    if (!field) continue;
    out[field] =
      field === "email" || field === "cr"
        ? "taken"
        : field === "city" || field === "phone"
          ? "invalid"
          : "required";
  }
  return out;
}

/** The step's error for a failed `business/register` (422 goes back to the fields instead). */
export function registerErrorOf(status: number): SignupError {
  if (status === 401) return "invalid_code";
  if (status === 409) return "account_exists";
  if (status === 403) return "deactivated";
  if (status === 429) return "rate_limited";
  return "unavailable";
}
