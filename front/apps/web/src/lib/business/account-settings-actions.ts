"use server";

import { endSession } from "@withu/auth";
import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sessionConfig } from "@/lib/auth";
import {
  ADDRESS_FIELDS,
  BRANDING_FIELDS,
  brandingProblem,
  checkAddress,
  checkPersonal,
  isPhoneCode,
  normalizeBusinessPhone,
  PERSONAL_FIELDS,
  securityHref,
  settingsRoutes,
  type AddressFormState,
  type AddressValues,
  type BrandingField,
  type BrandingFormState,
  type BrandingProblem,
  type PersonalFormState,
  type PersonalValues,
  type PhoneChangeState,
} from "./account-settings";
import {
  getAccountProfile,
  sendProfileFiles,
  stopAccount,
  UPDATE_PROFILE,
} from "./account-settings-data";
import { businessClient } from "./data";
import { isRow, str } from "./map";
import { sendData, type Sent } from "./properties-data";

/**
 * Server actions of the account settings pages (they work without JavaScript). Every route
 * acts on the signed-in owner's own account (business token):
 * - phone:      POST business/sendConfirmPhone, then POST business/updatePhone (OTP)
 * - deactivate: DELETE business/stopAccount, then the web session ends
 * - location:   POST business/updateProfileBusiness (JSON national address)
 * - branding:   POST business/updateProfileBusiness (multipart `logo` / `seal`)
 */

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** The backend's message of a 400 / 422, if any (NestJS returns a string or an array of them). */
const messageOf = (sent: Extract<Sent, { ok: false }>) => {
  if (!isRow(sent.body)) return undefined;
  const message = sent.body.message;
  if (Array.isArray(message)) {
    const joined = message.filter((part): part is string => typeof part === "string").join("، ");
    return joined || undefined;
  }
  return str(message) ?? undefined;
};

/** A failed write -> the generic error codes of the forms. */
function failureOf(sent: Extract<Sent, { ok: false }>) {
  if (sent.status === 401 || sent.status === 403) return { error: "session" as const };
  if (sent.status === 429) return { error: "rate_limited" as const };
  if (sent.status === 400 || sent.status === 422) {
    return { error: "backend" as const, message: messageOf(sent) };
  }
  return { error: "unavailable" as const };
}

/**
 * "تحديث" of the login phone. `intent=send`: the new phone (`phone`) gets a code; `intent=verify`:
 * the code (`code`) confirms it and the page comes back with a notice. Hidden: `locale`, and on
 * verify `newPhone` (only shown; the backend keeps the pending phone itself).
 */
export async function phoneChangeAction(
  prev: PhoneChangeState,
  form: FormData,
): Promise<PhoneChangeState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const intent = text(form, "intent");
  const client = await businessClient(locale);
  if (!client) return { ...prev, error: "session", seq };

  if (intent === "verify") {
    const code = text(form, "code").trim();
    if (!isPhoneCode(code)) return { ...prev, error: "code", message: undefined, seq };
    const sent = await sendData(client, "POST", "/api/v1/business/updatePhone", {
      confirmation_code: code,
    });
    if (!sent.ok) {
      // A wrong or expired code is a 400 on `confirmation_code`.
      if (sent.status === 400) return { ...prev, error: "code", message: undefined, seq };
      return { ...prev, ...failureOf(sent), seq };
    }
    redirect(`/${locale}${securityHref({ notice: "phone_updated" })}`);
  }

  const typed = text(form, "phone");
  const phone = normalizeBusinessPhone(typed);
  if (!phone) return { error: "phone", typed, seq };
  const profile = await getAccountProfile(locale);
  if (profile.state !== "ok" || !profile.profile.phone) {
    return { error: "unavailable", typed, seq };
  }
  if (phone === profile.profile.phone) return { error: "same", typed, seq };
  const sent = await sendData(client, "POST", "/api/v1/business/sendConfirmPhone", {
    current_phone: profile.profile.phone,
    new_phone: phone,
    type_message: "sms",
  });
  if (!sent.ok) {
    const failure = failureOf(sent);
    return { ...failure, typed, seq };
  }
  return { step: "code", phone, typed, seq };
}

/**
 * "تعطيل الحساب" confirmed: the backend deactivates the account (its tokens stop working), the
 * web session ends and the login page opens. On a failure the page says so.
 */
export async function deactivateAccountAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const client = await businessClient(locale);
  if (!client) redirect(`/${locale}/login`);
  const result = await stopAccount(client);
  if (!result.ok && result.status !== 401) {
    redirect(`/${locale}${securityHref({ notice: "deactivate_failed" })}`);
  }
  await endSession(sessionConfig());
  redirect(`/${locale}/login`);
}

/** "حفظ" of the national address. */
export async function saveLocationAction(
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
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq };
  const sent = await sendData(client, "POST", UPDATE_PROFILE, checked.body);
  if (!sent.ok) return { ...failureOf(sent), values, seq };
  redirect(`/${locale}${settingsRoutes.location}?notice=saved`);
}

/** "حفظ" of the stamp and logo: the picked files (`seal`, `logo`) are uploaded together. */
export async function saveBrandingAction(
  prev: BrandingFormState,
  form: FormData,
): Promise<BrandingFormState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const picked: [BrandingField, File][] = BRANDING_FIELDS.flatMap((field) => {
    const file = form.get(field);
    return file instanceof File && (file.size > 0 || file.name !== "") ? [[field, file]] : [];
  });
  if (picked.length === 0) return { error: "empty", seq };
  const fieldErrors: Partial<Record<BrandingField, BrandingProblem>> = {};
  for (const [field, file] of picked) {
    const problem = brandingProblem(file);
    if (problem) fieldErrors[field] = problem;
  }
  if (Object.keys(fieldErrors).length > 0) return { error: "invalid", fieldErrors, seq };
  const client = await businessClient(locale);
  if (!client) return { error: "session", seq };
  const body = new FormData();
  for (const [field, file] of picked) body.append(field, file, file.name);
  const sent = await sendProfileFiles(client, body);
  if (!sent.ok) return { ...failureOf(sent), seq };
  redirect(`/${locale}${settingsRoutes.branding}?notice=saved`);
}

/**
 * "حفظ" of the personal info modal (design "معلومات شخصية"): the owner / company fields and, when
 * one was picked, the avatar (`image`). Phone and city are not editable here (phone changes only
 * through the security page's OTP flow).
 *
 * The fields are sent as JSON (like the location form), which the backend accepts; only when an
 * avatar is picked is the request multipart (the image file is a file part).
 */
export async function savePersonalAction(
  prev: PersonalFormState,
  form: FormData,
): Promise<PersonalFormState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const values: PersonalValues = Object.fromEntries(
    PERSONAL_FIELDS.map((field) => [field, text(form, field)]),
  );
  const checked = checkPersonal(values);
  if (!checked.ok) return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq };
  const image = form.get("image");
  const avatar = image instanceof File && (image.size > 0 || image.name !== "") ? image : null;
  if (avatar) {
    const problem = brandingProblem(avatar);
    // Reuse the branding image rule (JPEG / PNG / WebP up to 5 MB); surface it on the whole form.
    if (problem) return { error: "backend", message: problem, values, seq };
  }
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq };
  let sent: Sent;
  if (avatar) {
    const body = new FormData();
    for (const [key, value] of Object.entries(checked.body)) body.append(key, value);
    body.append("image", avatar, avatar.name);
    sent = await sendProfileFiles(client, body);
  } else {
    sent = await sendData(client, "POST", UPDATE_PROFILE, checked.body);
  }
  if (!sent.ok) {
    // TEMP diagnostic: surface the backend's rejection body directly in the form message.
    return {
      ...failureOf(sent),
      message: `DIAG ${sent.status} body=${JSON.stringify(sent.body)} sent=${JSON.stringify(checked.body)}`.slice(0, 500),
      values,
      seq,
    };
  }
  // The view reads the profile on the same route; purge the router cache so the redirect below
  // shows the saved values (a redirect-only server action does not revalidate on its own).
  revalidatePath(`/${locale}${settingsRoutes.personal}`);
  redirect(`/${locale}${settingsRoutes.personal}?notice=saved`);
}
