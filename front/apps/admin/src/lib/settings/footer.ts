import { settingsRoutes } from "@/components/shell/nav";
import { mediaSrc } from "@/lib/media";
import { imageError, isUuid, type FieldError, type SearchParams } from "./banners";

/**
 * Admin footer page (/settings/footer): description, logo and social links.
 *
 * Backend (withunew-back src/cms/footer, admin token):
 * - GET  admin/settings/footer/index   footers, newest first (the site shows the first); each with
 *                                      `introduction`, `logo`, `social_medias[]` (id, name, url, icon)
 * - POST admin/settings/footer/crud    one form for everything (multipart when it has files):
 *   `id` (optional: the newest footer, or a new one), `introduction`, `logo` (file),
 *   `remove_logo`, `social_media[0][operation|id|name|url|icon]` (create, update, delete).
 * The public `settings/footer/index` reads the same rows.
 */

/** Logo types of the design (PNG / JPG / SVG); social icons may also be WEBP. */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/svg+xml"] as const;
export const ICON_TYPES = ["image/png", "image/jpeg", "image/svg+xml", "image/webp"] as const;

export type SocialLink = {
  id: string;
  /** Name shown next to the icon; links made before names existed show their host. */
  name: string;
  url: string;
  icon: string | null;
};

export type FooterInfo = {
  /** Null while the site has no footer yet: the first save makes it. */
  id: string | null;
  description: string;
  logo: string | null;
  socials: SocialLink[];
};

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v : "");

/** "https://www.facebook.com/withu" -> "facebook.com" (name of a link saved without one). */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function toSocial(row: unknown): SocialLink | null {
  if (!isRow(row) || typeof row.id !== "string" || !row.id) return null;
  const url = text(row.url);
  return {
    id: row.id,
    name: text(row.name).trim() || hostOf(url),
    url,
    icon: mediaSrc(row.icon),
  };
}

/** The footer the site shows (the newest, first of the list); an empty one when none exists. */
export function footerOf(data: unknown): FooterInfo {
  const list = Array.isArray(data) ? data : [];
  const row = list.find(isRow);
  if (!row || typeof row.id !== "string") {
    return { id: null, description: "", logo: null, socials: [] };
  }
  const socials = Array.isArray(row.social_medias) ? row.social_medias : [];
  return {
    id: row.id,
    description: text(row.introduction),
    logo: mediaSrc(row.logo),
    socials: socials.map(toSocial).filter((s): s is SocialLink => s !== null),
  };
}

/* ---------- URL state ---------- */

export type FooterDialog =
  | { kind: "addSocial" }
  | { kind: "editSocial"; id: string }
  | { kind: "deleteSocial"; id: string }
  | { kind: "deleteLogo" }
  | null;

export const FOOTER_NOTICES = [
  "description",
  "logo",
  "logoDeleted",
  "socialAdded",
  "socialSaved",
  "socialDeleted",
] as const;
export type FooterNotice = (typeof FOOTER_NOTICES)[number];

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseFooterQuery(params: SearchParams): {
  dialog: FooterDialog;
  notice: FooterNotice | null;
} {
  const social = first(params.social);
  const del = first(params.deleteSocial);
  const dialog: FooterDialog =
    social === "new"
      ? { kind: "addSocial" }
      : isUuid(social)
        ? { kind: "editSocial", id: social }
        : isUuid(del)
          ? { kind: "deleteSocial", id: del }
          : first(params.deleteLogo) === "1"
            ? { kind: "deleteLogo" }
            : null;
  const notice = first(params.notice);
  return {
    dialog,
    notice: (FOOTER_NOTICES as readonly string[]).includes(notice ?? "")
      ? (notice as FooterNotice)
      : null,
  };
}

export function footerHref(
  extra: {
    social?: "new" | string;
    deleteSocial?: string;
    deleteLogo?: true;
    notice?: FooterNotice;
  } = {},
): string {
  const params = new URLSearchParams();
  if (extra.social) params.set("social", extra.social);
  if (extra.deleteSocial) params.set("deleteSocial", extra.deleteSocial);
  if (extra.deleteLogo) params.set("deleteLogo", "1");
  if (extra.notice) params.set("notice", extra.notice);
  const query = params.toString();
  return query ? `${settingsRoutes.footer}?${query}` : settingsRoutes.footer;
}

/* ---------- social link form ---------- */

export type SocialField = "name" | "url" | "icon";
export type SocialValues = { name: string; url: string };

const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
};

/** Name and url are needed, a new link needs its icon (the backend requires icon and url). */
export function checkSocial(
  values: SocialValues,
  icon: { file: { type: string; size: number } | null; hasCurrent: boolean },
): Partial<Record<SocialField, FieldError>> {
  const errors: Partial<Record<SocialField, FieldError>> = {};
  if (!values.name.trim()) errors.name = "required";
  const url = values.url.trim();
  if (!url) errors.url = "required";
  else if (!isHttpUrl(url)) errors.url = "url";
  if (icon.file) {
    const error = imageError(icon.file, ICON_TYPES);
    if (error) errors.icon = error;
  } else if (!icon.hasCurrent) {
    errors.icon = "imageRequired";
  }
  return errors;
}
