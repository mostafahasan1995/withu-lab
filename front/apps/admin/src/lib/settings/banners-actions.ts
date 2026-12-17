"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { failureOf, remove, send, settingsClient, type Failure } from "./backend";
import {
  bannersHref,
  checkBanner,
  isUuid,
  oneLineBreak,
  safeBack,
  type BannerField,
  type BannerValues,
  type FieldError,
} from "./banners";

/**
 * Server actions of the banners page. Every route needs the admin token
 * (withunew-back src/cms/banners): add, update (multipart, with the image file), delete and
 * the drag and drop order. After a save the list comes back with a notice.
 */

export type BannerFormState = {
  error?: Failure | "invalid";
  message?: string;
  fieldErrors?: Partial<Record<BannerField, FieldError>>;
  /** Grows with every answer, so the form can tell a new answer from an old one. */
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

/**
 * "اضافة" / "حفظ التغييرات" of the banner dialog. Fields: slider, title, description,
 * buttonText, link, image (file, optional on edit), keepImage ("1" while the current image
 * stays); hidden: locale, back, id (edit).
 */
export async function saveBannerAction(
  prev: BannerFormState,
  form: FormData,
): Promise<BannerFormState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const id = textOf(form, "id");
  const editing = id !== "";
  if (editing && !isUuid(id)) return { error: "not_found", seq };
  const values: BannerValues = {
    slider: textOf(form, "slider"),
    // Browsers send the title's line break as CRLF; the site reads one "\n" at most.
    title: oneLineBreak(textOf(form, "title")),
    description: textOf(form, "description"),
    buttonText: textOf(form, "buttonText"),
    link: textOf(form, "link"),
  };
  const image = fileOf(form, "image");
  const fieldErrors = checkBanner(values, {
    file: image,
    hasCurrent: editing && textOf(form, "keepImage") === "1",
  });
  if (Object.keys(fieldErrors).length) return { error: "invalid", fieldErrors, seq };

  const client = await settingsClient(locale);
  if (!client) return { error: "session", seq };
  const body = new FormData();
  body.set("num_slider", values.slider);
  body.set("title", values.title.trim());
  body.set("description", values.description.trim());
  body.set("name_button", values.buttonText.trim());
  body.set("link", values.link.trim());
  if (image) body.set("image", image, image.name);
  const sent = editing
    ? await send(client, "PUT", `/api/v1/admin/Banner/update/${id}`, body)
    : await send(client, "POST", "/api/v1/admin/Banner/add", body);
  if (!sent.ok) return { ...failureOf(sent), seq };
  const back = safeBack(textOf(form, "back"));
  const q = new URLSearchParams(back.split("?")[1] ?? "").get("q") ?? "";
  redirect(`/${locale}${bannersHref(q, { notice: editing ? "saved" : "added" })}`);
}

export type DeleteState = { error?: Failure | "invalid"; message?: string; seq?: number };

/** "تأكيد" of the delete dialog. Hidden: locale, back, id. */
export async function deleteBannerAction(prev: DeleteState, form: FormData): Promise<DeleteState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const id = textOf(form, "id");
  if (!isUuid(id)) return { error: "not_found", seq };
  const client = await settingsClient(locale);
  if (!client) return { error: "session", seq };
  const sent = await remove(client, `/api/v1/admin/Banner/delete/${id}`);
  // Already gone (another admin): the list is what the admin wanted anyway.
  if (!sent.ok && sent.status !== 404) return { ...failureOf(sent), seq };
  const back = safeBack(textOf(form, "back"));
  const q = new URLSearchParams(back.split("?")[1] ?? "").get("q") ?? "";
  redirect(`/${locale}${bannersHref(q, { notice: "deleted" })}`);
}

/** Saves the drag and drop order (every banner id, first shown first). */
export async function rankBannersAction(
  locale: Locale,
  ids: string[],
): Promise<{ ok: true } | { ok: false; error: Failure; message?: string }> {
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isUuid)) {
    return { ok: false, error: "backend" };
  }
  const client = await settingsClient(isLocale(locale) ? locale : defaultLocale);
  if (!client) return { ok: false, error: "session" };
  const sent = await send(client, "POST", "/api/v1/admin/Banner/updateRanking", { ids });
  return sent.ok ? { ok: true } : { ok: false, ...failureOf(sent) };
}
