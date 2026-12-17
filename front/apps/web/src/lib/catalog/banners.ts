import type { Locale } from "@withu/i18n";
import { mediaSrc } from "@/lib/media";

/**
 * The two sliders of the home page (design A06, «البنر 1» big and «البنر 2» small), from the
 * public GET /Banner/active (withunew-back src/cms/banners): active banners in the admin's drag
 * and drop order, each with `num_slider` (1 or 2), `title`, `description`, `name_button`, `link`
 * and `image` (a stored path, shown through the same-origin /media proxy).
 *
 * The title: the words between stars show orange and the stars are hidden
 * («قد يكون *أقرب مما تتخيل.*»); its first line break starts the second line, any other break
 * is a space.
 */

/** A piece of a title line, orange or not. */
export type TitleRun = { text: string; highlight: boolean };

export type BannerButton = { text: string; href: string; external: boolean };

export type HomeBanner = {
  id: string;
  /** One or two lines of runs. */
  title: TitleRun[][];
  /** The title as one plain line (labels). */
  plainTitle: string;
  description: string;
  button: BannerButton | null;
  /** `/media/...` URL of the photo, or null. */
  image: string | null;
};

export type HomeSliders = { big: HomeBanner[]; small: HomeBanner[] };

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The title's lines: at most two, the second from the first line break on. */
function linesOf(title: string): string[] {
  const [first = "", ...rest] = title.replace(/\r\n?/g, "\n").split("\n");
  const lines = [first, rest.join(" ")].map((line) => line.replace(/\s+/g, " ").trim());
  return lines.filter(Boolean);
}

const dropAt = (value: string, index: number) => value.slice(0, index) + value.slice(index + 1);

/**
 * The title as lines of runs. Stars switch the orange on and off and are never shown; an orange
 * part may go on over the line break. A star without its pair is dropped too.
 */
export function titleLines(title: string): TitleRun[][] {
  // An odd number of stars: the last one has no pair and opens nothing.
  const stars = title.split("*").length - 1;
  const paired = stars % 2 ? dropAt(title, title.lastIndexOf("*")) : title;
  let highlight = false;
  const lines = linesOf(paired).map((line) => {
    const runs: TitleRun[] = [];
    line.split("*").forEach((part, index) => {
      if (index > 0) highlight = !highlight;
      if (!part) return;
      const last = runs.at(-1);
      if (last && last.highlight === highlight) last.text += part;
      else runs.push({ text: part, highlight });
    });
    // No spaces at the ends of a line (a star next to a space leaves one).
    const first = runs[0];
    if (first) first.text = first.text.trimStart();
    const last = runs.at(-1);
    if (last) last.text = last.text.trimEnd();
    return runs.filter((run) => run.text);
  });
  return lines.filter((runs) => runs.length);
}

/** The title as one plain line: no stars, the line break a space. */
export const plainTitleOf = (title: string) => title.replace(/\*/g, "").replace(/\s+/g, " ").trim();

/**
 * Where the banner's button goes. Only http(s) links and same-site paths; a link to another
 * site opens in a new tab. Null when the link cannot be followed safely.
 */
export function buttonHref(
  link: string,
  siteOrigin: string,
): { href: string; external: boolean } | null {
  if (link.startsWith("/") && !link.startsWith("//") && !link.startsWith("/\\")) {
    return { href: link, external: false };
  }
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  let site: string | null = null;
  try {
    site = new URL(siteOrigin).origin;
  } catch {
    site = null;
  }
  return { href: url.href, external: url.origin !== site };
}

/**
 * One backend row -> a slide, or null without an id or a title. Arabic shows what the admin
 * typed; another language shows the row's machine translation (`translated_data`) when it has
 * one.
 */
export function toHomeBanner(row: unknown, locale: Locale, siteOrigin: string): HomeBanner | null {
  if (!isRow(row)) return null;
  const id = text(row.id);
  const translated = locale !== "ar" && isRow(row.translated_data) ? row.translated_data : {};
  const title = text(translated.title) || text(row.title);
  const lines = titleLines(title);
  if (!id || !lines.length) return null;
  const buttonText = text(row.name_button);
  const target = buttonText ? buttonHref(text(row.link), siteOrigin) : null;
  return {
    id,
    title: lines,
    plainTitle: plainTitleOf(title),
    description: text(translated.description) || text(row.description),
    button: target ? { text: buttonText, ...target } : null,
    image: mediaSrc(row.image),
  };
}

/** Rows of Banner/active -> the big slider (`num_slider` 1) and the small one (2), in order. */
export function slidersOf(rows: unknown[], locale: Locale, siteOrigin: string): HomeSliders {
  const sliders: HomeSliders = { big: [], small: [] };
  for (const row of rows) {
    if (!isRow(row)) continue;
    const slot = Number(row.num_slider);
    const list = slot === 1 ? sliders.big : slot === 2 ? sliders.small : null;
    const banner = list ? toHomeBanner(row, locale, siteOrigin) : null;
    if (list && banner) list.push(banner);
  }
  return sliders;
}

/** "01", "02", … : a slide's number in the indicator. */
export const slideNumber = (n: number) => String(n).padStart(2, "0");
