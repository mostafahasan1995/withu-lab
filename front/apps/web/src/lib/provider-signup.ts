import { z } from "zod";

/**
 * Service-provider sign-up form (/register/provider, design B04), the last step of the business
 * flow: the phone already got its code and is signed in (`business/checkCode`) but its business
 * account has no profile yet, so it fills this in and `POST business/register/profile` saves it.
 * Pure: the form, the server action and the tests share it.
 */

/** The form fields, in form order. All are required except `cr`. */
export const SIGNUP_FIELDS = ["fullName", "establishment", "email", "city", "cr"] as const;
export type SignupField = (typeof SIGNUP_FIELDS)[number];

/** Form field -> API field (`users` column in the comment). */
export const API_FIELD = {
  fullName: "username", // users.username
  establishment: "company_name", // users.company_name
  email: "email", // users.email
  city: "city_id", // users.city_id
  cr: "commercial_registration_no", // users.commercial_registration_no
} as const satisfies Record<SignupField, string>;

export type FieldError = "required" | "invalid" | "taken" | "tooLong";
export type SignupError = "fields" | "deactivated" | "rate_limited" | "unavailable";
export type SignupValues = Record<SignupField, string>;

export type SignupState = {
  /** What was typed, so the form shows it again after an error. */
  values?: SignupValues;
  fieldErrors?: Partial<Record<SignupField, FieldError>>;
  error?: SignupError;
  /** Counts the answers: the form is drawn anew with what was typed (a select keeps its choice). */
  seq?: number;
};

const MAX = 255;
const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};

/** The typed values of the sign-up form (trimmed). */
export function valuesOf(form: FormData): SignupValues {
  return Object.fromEntries(SIGNUP_FIELDS.map((f) => [f, text(form, f)])) as SignupValues;
}

const isEmail = (value: string) => z.email().safeParse(value).success;
const isUuid = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

/**
 * The checks the backend makes too, so the form only posts a complete profile: required fields,
 * the email format, at most 255 characters, a city of the list.
 */
export function checkValues(values: SignupValues): Partial<Record<SignupField, FieldError>> {
  const errors: Partial<Record<SignupField, FieldError>> = {};
  for (const field of SIGNUP_FIELDS) {
    const value = values[field];
    if (!value) {
      if (field !== "cr") errors[field] = "required";
    } else if (value.length > MAX && field !== "city") {
      errors[field] = "tooLong";
    }
  }
  if (!errors.email && !isEmail(values.email)) errors.email = "invalid";
  if (!errors.city && !isUuid(values.city)) errors.city = "invalid";
  return errors;
}

/** The `business/register/profile` body (an empty registration number is left out). */
export function profileBody(values: SignupValues): Record<string, string> {
  return {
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
 * The fields of a 422 (`errors: {field: [text]}`). The form already checked what the DTO checks,
 * so what is left is a database rule: the email or the registration number of another account
 * (`unique`) or an unknown city (`exists`).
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
      field === "email" || field === "cr" ? "taken" : field === "city" ? "invalid" : "required";
  }
  return out;
}

/**
 * What a refused save means for the page: `login` (the session is gone, 401: sign in again),
 * `done` (409: the account has a profile already, so it goes on to the dashboard) or an error.
 */
export function saveOutcomeOf(status: number): "login" | "done" | SignupError {
  if (status === 401) return "login";
  if (status === 409) return "done";
  if (status === 403) return "deactivated";
  if (status === 429) return "rate_limited";
  return "unavailable";
}
