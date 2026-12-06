"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { failureOf, send, settingsClient, type Failure } from "./backend";
import { imageError, isUuid, type FieldError } from "./banners";
import {
  checkSocial,
  footerHref,
  LOGO_TYPES,
  type FooterNotice,
  type SocialField,
} from "./footer";

/**
 * Server actions of the footer page. All go to POST admin/settings/footer/crud (admin token);
 * `footerId` is the footer the page shows, empty when the site has none yet (the backend then
 * makes it). Each save comes back to the page with a notice.
 */

const CRUD = "/api/v1/admin/settings/footer/crud";

export type FooterFormState<F extends string = never> = {
  error?: Failure | "invalid";
  message?: string;
  fieldErrors?: Partial<Record<F, FieldError>>;
  seq?: number;
};

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const textOf = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const fileOf = (form: FormData, name: string): File | null => {
  const value = form.get(name);
  return value instanceof File && value.size > 0 ? value : null;
};

/** The crud body: the footer id when there is one, plus `fields`. */
function crudBody(form: FormData, fields: Record<string, string | File>): FormData {
  const body = new FormData();
  const id = textOf(form, "footerId");
  if (isUuid(id)) body.set("id", id);
  for (const [name, value] of Object.entries(fields)) {
    if (value instanceof File) body.set(name, value, value.name);
    else body.set(name, value);
  }
  return body;
}

async function save<F extends string>(
  form: FormData,
  prev: FooterFormState<F>,
  fields: Record<string, string | File>,
  notice: FooterNotice,
): Promise<FooterFormState<F>> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const client = await settingsClient(locale);
  if (!client) return { error: "session", seq };
  const sent = await send(client, "POST", CRUD, crudBody(form, fields));
  if (!sent.ok) return { ...failureOf(sent), seq };
  redirect(`/${locale}${footerHref({ notice })}`);
}

/** "حفظ" of the description (`description`). An empty one clears it. */
export async function saveDescriptionAction(
  prev: FooterFormState,
  form: FormData,
): Promise<FooterFormState> {
  return save(form, prev, { introduction: textOf(form, "description").trim() }, "description");
}

/** "تغيير الصورة": the picked `logo` file is uploaded at once. */
export async function saveLogoAction(
  prev: FooterFormState<"logo">,
  form: FormData,
): Promise<FooterFormState<"logo">> {
  const seq = (prev.seq ?? 0) + 1;
  const logo = fileOf(form, "logo");
  const error = logo ? imageError(logo, LOGO_TYPES) : "imageRequired";
  if (!logo || error) return { error: "invalid", fieldErrors: { logo: error ?? undefined }, seq };
  return save(form, prev, { logo }, "logo");
}

/** "تأكيد" of the logo delete dialog. */
export async function deleteLogoAction(
  prev: FooterFormState,
  form: FormData,
): Promise<FooterFormState> {
  return save(form, prev, { remove_logo: "1" }, "logoDeleted");
}

/**
 * "اضافة" / "حفظ التغييرات" of the social link dialog. Fields: name, url, icon (file, optional
 * on edit), keepIcon ("1" while the stored icon stays); hidden: locale, footerId, id (edit).
 */
export async function saveSocialAction(
  prev: FooterFormState<SocialField>,
  form: FormData,
): Promise<FooterFormState<SocialField>> {
  const seq = (prev.seq ?? 0) + 1;
  const id = textOf(form, "id");
  const editing = id !== "";
  if (editing && !isUuid(id)) return { error: "not_found", seq };
  const values = { name: textOf(form, "name"), url: textOf(form, "url") };
  const icon = fileOf(form, "icon");
  // A link always has an icon: on edit the stored one stays unless the form removed it.
  const fieldErrors = checkSocial(values, {
    file: icon,
    hasCurrent: editing && textOf(form, "keepIcon") === "1",
  });
  if (Object.keys(fieldErrors).length) return { error: "invalid", fieldErrors, seq };
  const fields: Record<string, string | File> = {
    "social_media[0][operation]": editing ? "update" : "create",
    "social_media[0][name]": values.name.trim(),
    "social_media[0][url]": values.url.trim(),
  };
  if (editing) fields["social_media[0][id]"] = id;
  if (icon) fields["social_media[0][icon]"] = icon;
  return save(form, prev, fields, editing ? "socialSaved" : "socialAdded");
}

/** "تأكيد" of the social link delete dialog. Hidden: locale, footerId, id. */
export async function deleteSocialAction(
  prev: FooterFormState,
  form: FormData,
): Promise<FooterFormState> {
  const seq = (prev.seq ?? 0) + 1;
  const id = textOf(form, "id");
  if (!isUuid(id)) return { error: "not_found", seq };
  return save(
    form,
    prev,
    { "social_media[0][operation]": "delete", "social_media[0][id]": id },
    "socialDeleted",
  );
}
