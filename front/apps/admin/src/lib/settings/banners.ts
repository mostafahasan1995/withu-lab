import { settingsRoutes } from "@/components/shell/nav";
import { mediaSrc } from "@/lib/media";

/**
 * Admin banners page (/settings/banners): rows, URL state and the form rules.
 *
 * Backend (withunew-back src/cms/banners, admin token):
 * - GET    admin/Banner/index?per_page=100&search=   rows in display order (`sort`), title search
 * - POST   admin/Banner/add                          multipart: title, description, name_button,
 *                                                    link, num_slider (1 | 2), image (file)
 * - PUT    admin/Banner/update/:id                   multipart, same fields, image optional
 * - DELETE admin/Banner/delete/:id
 * - POST   admin/Banner/updateRanking { ids }        drag and drop order; public Banner/active
 *                                                    follows it
 */

/** "رقم البنر": the slider a banner shows in (backend `num_slider`, 1 or 2). */
export const BANNER_SLIDERS = [1, 2] as const;

/** Image rules of the design: JPG, PNG or WEBP of up to 10 MB (the backend's limit too). */
export const BANNER_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Backend limits of the text fields (UpdateBannerDto). */
export const TITLE_MAX = 255;
export const DESCRIPTION_MAX = 1000;

/** Rows asked at once: every banner (the drag and drop needs the whole list). */
export const BANNERS_PER_PAGE = 100;

export type Banner = {
  id: string;
  title: string;
  description: string;
  buttonText: string;
  link: string;
  /** `/media/...` URL of the image, or null when the stored path cannot be shown. */
  image: string | null;
  slider: number;
};

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v : "");

/** One backend row -> the page's banner, or null without an id. */
export function toBanner(row: unknown): Banner | null {
  if (!isRow(row) || typeof row.id !== "string" || !row.id) return null;
  const slider = Number(row.num_slider);
  return {
    id: row.id,
    title: text(row.title),
    description: text(row.description),
    buttonText: text(row.name_button),
    link: text(row.link),
    image: mediaSrc(row.image),
    slider: Number.isInteger(slider) ? slider : 1,
  };
}

/** Rows of a Laravel page (`{ data: [...], total }`) or of a plain list. */
export function bannersOf(data: unknown): { rows: Banner[]; total: number } {
  const list = Array.isArray(data)
    ? data
    : isRow(data) && Array.isArray(data.data)
      ? data.data
      : [];
  const rows = list.map(toBanner).filter((b): b is Banner => b !== null);
  const total = isRow(data) && typeof data.total === "number" ? data.total : rows.length;
  return { rows, total };
}

/**
 * The title as the site shows it. The words between stars show orange on the site and the stars
 * are hidden; the title may break into two lines. Here (list rows, labels) it is one plain line.
 */
export const plainTitle = (title: string) => title.replace(/\*/g, "").replace(/\s+/g, " ").trim();

/** The title field keeps one line break at most: any further break becomes a space. */
export function oneLineBreak(value: string): string {
  const [first = "", ...rest] = value.replace(/\r\n?/g, "\n").split("\n");
  return rest.length ? `${first}\n${rest.join(" ")}` : first;
}

/** "01", "02", … : the place of a row in the display order. */
export const orderLabel = (index: number) => String(index + 1).padStart(2, "0");

/** Moves `id` to `to` (0-based); the same array when nothing changes. */
export function moveId(ids: readonly string[], id: string, to: number): readonly string[] {
  const from = ids.indexOf(id);
  const target = Math.max(0, Math.min(ids.length - 1, to));
  if (from === -1 || from === target) return ids;
  const next = ids.filter((other) => other !== id);
  next.splice(target, 0, id);
  return next;
}

export const sameOrder = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/* ---------- URL state ---------- */

export type SearchParams = Record<string, string | string[] | undefined>;

export type BannerDialog =
  { kind: "add" } | { kind: "edit"; id: string } | { kind: "delete"; id: string } | null;

export const BANNER_NOTICES = ["added", "saved", "deleted"] as const;
export type BannerNotice = (typeof BANNER_NOTICES)[number];

export type BannersQuery = { q: string; dialog: BannerDialog; notice: BannerNotice | null };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export function parseBannersQuery(params: SearchParams): BannersQuery {
  const q = (first(params.q) ?? "").trim().slice(0, 100);
  const edit = first(params.edit);
  const del = first(params.delete);
  const dialog: BannerDialog =
    first(params.add) === "1"
      ? { kind: "add" }
      : isUuid(edit)
        ? { kind: "edit", id: edit }
        : isUuid(del)
          ? { kind: "delete", id: del }
          : null;
  const notice = first(params.notice);
  return {
    q,
    dialog,
    notice: (BANNER_NOTICES as readonly string[]).includes(notice ?? "")
      ? (notice as BannerNotice)
      : null,
  };
}

/** The banners page with the search kept, plus a dialog or a notice. */
export function bannersHref(
  q: string,
  extra: { add?: true; edit?: string; delete?: string; notice?: BannerNotice } = {},
): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (extra.add) params.set("add", "1");
  if (extra.edit) params.set("edit", extra.edit);
  if (extra.delete) params.set("delete", extra.delete);
  if (extra.notice) params.set("notice", extra.notice);
  const query = params.toString();
  return query ? `${settingsRoutes.banners}?${query}` : settingsRoutes.banners;
}

/** Same-site path to come back to after a save (anything else: the plain list). */
export function safeBack(value: unknown): string {
  return typeof value === "string" &&
    (value === settingsRoutes.banners || value.startsWith(`${settingsRoutes.banners}?`))
    ? value
    : settingsRoutes.banners;
}

/* ---------- form ---------- */

export type BannerField = "slider" | "title" | "description" | "buttonText" | "link" | "image";
export type BannerValues = Record<Exclude<BannerField, "image">, string>;

export type FieldError =
  "required" | "tooLong" | "url" | "slider" | "imageType" | "imageSize" | "imageRequired";

/** What the form knows about the image: a new file, the current one, or none. */
export type ImageState = { file: { type: string; size: number } | null; hasCurrent: boolean };

const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
};

/** A picked image file against the design's rules; null when it may be sent. */
export function imageError(
  file: { type: string; size: number },
  types: readonly string[] = BANNER_IMAGE_TYPES,
): FieldError | null {
  if (!types.includes(file.type)) return "imageType";
  if (file.size > MAX_IMAGE_BYTES) return "imageSize";
  return null;
}

/** The checks of the backend (AddBannerDto / UpdateBannerDto) before sending. */
export function checkBanner(
  values: BannerValues,
  image: ImageState,
): Partial<Record<BannerField, FieldError>> {
  const errors: Partial<Record<BannerField, FieldError>> = {};
  const slider = Number(values.slider);
  if (!(BANNER_SLIDERS as readonly number[]).includes(slider)) errors.slider = "slider";
  const title = values.title.trim();
  if (!title) errors.title = "required";
  else if (title.length > TITLE_MAX) errors.title = "tooLong";
  const description = values.description.trim();
  if (!description) errors.description = "required";
  else if (description.length > DESCRIPTION_MAX) errors.description = "tooLong";
  if (!values.buttonText.trim()) errors.buttonText = "required";
  const link = values.link.trim();
  if (!link) errors.link = "required";
  else if (!isHttpUrl(link)) errors.link = "url";
  if (image.file) {
    const error = imageError(image.file);
    if (error) errors.image = error;
  } else if (!image.hasCurrent) {
    errors.image = "imageRequired";
  }
  return errors;
}

export const emptyBannerValues = (): BannerValues => ({
  slider: "1",
  title: "",
  description: "",
  buttonText: "",
  link: "",
});

export const bannerValues = (banner: Banner): BannerValues => ({
  slider: String(banner.slider),
  title: banner.title,
  description: banner.description,
  buttonText: banner.buttonText,
  link: banner.link,
});
