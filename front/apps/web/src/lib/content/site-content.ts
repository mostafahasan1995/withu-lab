/**
 * The site's content pages (design A-04): terms and conditions, privacy policy, contact us, and
 * the general pages. Pure helpers shared by the server pages and the browser: the backend rows
 * -> view models, the hero title's highlighted part, the clause text and the dates.
 *
 * Backend (withunew-back src/cms): public `GET settings/site-page/{key}` (key = terms | privacy |
 * contact; the admin edits them in the admin settings) and `GET settings/page/show/{id}`.
 */

export const SITE_PAGE_KEYS = ["terms", "privacy", "contact"] as const;
export type SitePageKey = (typeof SITE_PAGE_KEYS)[number];

/** A numbered clause of the terms or privacy page. */
export type Clause = { id: string; number: number; title: string; description: string };

export type SitePage = {
  key: SitePageKey;
  /** Empty text = not set by the admin (the page shows its default text). */
  heroTitle: string;
  heroDescription: string;
  heroBadge: string;
  /** Hero gradient, `#RRGGBB`, or null when the backend sent something else. */
  colorFrom: string | null;
  colorTo: string | null;
  email: string;
  phone: string;
  workingHours: string;
  /** Latest change of the page or one of its clauses (ISO), null if never saved. */
  updatedAt: string | null;
  clauses: Clause[];
};

/** A general page (`pages` table) as the website shows it. */
export type GeneralPage = {
  id: string;
  name: string;
  title: string;
  subTitle: string;
  active: boolean;
  /** Raw body: HTML or plain text, cleaned before it is shown. */
  body: string;
  metaKeywords: string;
  metaDescription: string;
  updatedAt: string | null;
};

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const color = (v: unknown) => (typeof v === "string" && HEX_COLOR.test(v) ? v : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isSitePageKey = (value: unknown): value is SitePageKey =>
  typeof value === "string" && (SITE_PAGE_KEYS as readonly string[]).includes(value);
export const isUuid = (value: string) => UUID.test(value);

/** The page from the backend `data`; null when it is not the asked page. */
export function sitePageFromApi(data: unknown, key: SitePageKey): SitePage | null {
  if (!isRow(data) || data.key !== key) return null;
  const clauses = (Array.isArray(data.items) ? data.items : [])
    .filter(isRow)
    .filter((row) => typeof row.id === "string" && text(row.title))
    .map((row) => ({
      id: String(row.id),
      position: typeof row.position === "number" ? row.position : 0,
      title: text(row.title),
      description: typeof row.description === "string" ? row.description : "",
    }))
    .sort((a, b) => a.position - b.position)
    .map(({ id, title, description }, index) => ({ id, number: index + 1, title, description }));
  return {
    key,
    heroTitle: text(data.hero_title),
    heroDescription: text(data.hero_description),
    heroBadge: text(data.hero_badge),
    colorFrom: color(data.hero_color_from),
    colorTo: color(data.hero_color_to),
    email: text(data.email),
    phone: text(data.phone),
    workingHours: text(data.working_hours),
    updatedAt: text(data.last_updated_at) || text(data.updated_at) || null,
    clauses,
  };
}

/** The general page from the backend `data` (`settings/page/show/{id}`). */
export function generalPageFromApi(data: unknown): GeneralPage | null {
  if (!isRow(data) || typeof data.id !== "string") return null;
  return {
    id: data.id,
    name: text(data.name),
    title: text(data.title),
    subTitle: text(data.sub_title),
    active: data.status === "active",
    body: typeof data.body === "string" ? data.body : "",
    metaKeywords: text(data.meta_keywords),
    metaDescription: text(data.meta_description),
    updatedAt: text(data.updated_at) || null,
  };
}

/**
 * The hero title in two parts, the second one shown in the highlight colour. The admin saves
 * the title as one text (no way to mark a part), so: the part after «..» when there is one
 * («تجربة واضحة.. وشروط شفافة»), else the last word («نحن هنا لنسمعك»). One word: no highlight.
 */
export function heroTitleParts(title: string): { lead: string; accent: string } {
  const value = title.trim().replace(/\s+/g, " ");
  const dots = /(\.{2,}|…)\s*/.exec(value);
  if (dots && dots.index > 0 && dots.index + dots[0].length < value.length) {
    const cut = dots.index + dots[0].length;
    return { lead: value.slice(0, cut), accent: value.slice(cut) };
  }
  const space = value.lastIndexOf(" ");
  if (space <= 0) return { lead: value, accent: "" };
  return { lead: value.slice(0, space + 1), accent: value.slice(space + 1) };
}

/** A clause body as the admin typed it (plain text): paragraphs, and lists of `-`, `•` or `*` lines. */
export type TextBlock = { type: "paragraph"; text: string } | { type: "list"; items: string[] };

const BULLET = /^\s*[-•*·]\s+/;

export function textBlocks(value: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  let paragraph: string[] = [];
  const endParagraph = () => {
    if (paragraph.length) blocks.push({ type: "paragraph", text: paragraph.join("\n") });
    paragraph = [];
  };
  for (const raw of value.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      endParagraph();
      continue;
    }
    if (BULLET.test(line)) {
      endParagraph();
      const item = line.replace(BULLET, "");
      const last = blocks.at(-1);
      if (last?.type === "list") last.items.push(item);
      else blocks.push({ type: "list", items: [item] });
      continue;
    }
    paragraph.push(line);
  }
  endParagraph();
  return blocks;
}

/** Anchor of a clause (`#clause-3`), the target of the side list. */
export const clauseAnchor = (number: number) => `clause-${number}`;

/** A backend timestamp as the design's day `10/10/2026` (app time, Asia/Riyadh); null if unreadable. */
export function formatDay(value: string | null): string | null {
  const date = value ? new Date(value.replace(/(\.\d{3})\d+Z$/, "$1Z")) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Riyadh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")}`;
}

/** `tel:` link of a phone as saved (`+966 55 123 4567` -> `tel:+966551234567`). */
export function telHref(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "");
  return /^\+?\d{5,}$/.test(digits) ? `tel:${digits}` : null;
}
