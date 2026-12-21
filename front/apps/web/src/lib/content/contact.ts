/**
 * The contact form (design A-04 «تواصل معنا»): its fields, the same checks as the backend
 * (withunew-back src/cms/contact-messages/contact-message.dto.ts) and what the action answers.
 * Pure code: the browser checks before sending, the server action checks again.
 */

export const CONTACT_FIELDS = ["name", "email", "phone", "message"] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];
export type ContactValues = Record<ContactField, string>;

/** Backend limits. */
export const CONTACT_LIMITS = { name: 255, email: 255, message: 5000 } as const;

export type ContactRule = "required" | "invalid" | "tooLong";
export type ContactErrors = Partial<Record<ContactField, ContactRule>>;

export type ContactState = {
  /** What the fields show: the user's text after a failure, empty after a send. */
  values?: ContactValues;
  fieldErrors?: ContactErrors;
  /** The backend's own (translated) text of a field it refused. */
  apiErrors?: Partial<Record<ContactField, string>>;
  /** `sent`: stored; otherwise why nothing was sent. */
  result?: "sent" | "fields" | "rate_limited" | "unavailable";
  /** Changes on every answer, so the form takes the new values. */
  seq?: number;
};

export const EMPTY_CONTACT: ContactValues = { name: "", email: "", phone: "", message: "" };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** A Saudi mobile: `05` / `5` / `9665` + 8 digits, spaces, dashes, brackets and a leading `+` aside. */
const PHONE = /^(?:05|5|9665)\d{8}$/;
const phoneDigits = (value: string) => value.replace(/[\s()-]/g, "").replace(/^\+/, "");

export function contactValuesOf(form: FormData): ContactValues {
  const read = (field: ContactField) => {
    const value = form.get(field);
    return typeof value === "string" ? value : "";
  };
  return {
    name: read("name"),
    email: read("email"),
    phone: read("phone"),
    message: read("message"),
  };
}

/** Name and message are required; the e-mail and the phone are checked when given. */
export function checkContact(values: ContactValues): ContactErrors {
  const errors: ContactErrors = {};
  const name = values.name.trim();
  const email = values.email.trim();
  const phone = values.phone.trim();
  const message = values.message.trim();
  if (!name) errors.name = "required";
  else if (name.length > CONTACT_LIMITS.name) errors.name = "tooLong";
  if (email && (!EMAIL.test(email) || email.length > CONTACT_LIMITS.email))
    errors.email = "invalid";
  if (phone && !PHONE.test(phoneDigits(phone))) errors.phone = "invalid";
  if (!message) errors.message = "required";
  else if (message.length > CONTACT_LIMITS.message) errors.message = "tooLong";
  return errors;
}

/**
 * The JSON body of `POST contact-us/messages`; empty optional fields are left out. A form sends
 * the message's line breaks as CRLF: they are stored as plain `\n`.
 */
export function contactBody(values: ContactValues): Record<string, string> {
  const body: Record<string, string> = {
    name: values.name.trim(),
    message: values.message.replace(/\r\n?/g, "\n").trim(),
  };
  if (values.email.trim()) body.email = values.email.trim();
  if (values.phone.trim()) body.phone = values.phone.trim();
  return body;
}

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);

/** The first message of each field of a 422 body (`{ errors: { field: [text] } }`). */
export function apiErrorsOf(body: unknown): Partial<Record<ContactField, string>> {
  const errors = isRow(body) && isRow(body.errors) ? body.errors : {};
  const out: Partial<Record<ContactField, string>> = {};
  for (const field of CONTACT_FIELDS) {
    const list = errors[field];
    const first = Array.isArray(list) ? list.find((v) => typeof v === "string") : undefined;
    if (typeof first === "string" && first.trim()) out[field] = first;
  }
  return out;
}
