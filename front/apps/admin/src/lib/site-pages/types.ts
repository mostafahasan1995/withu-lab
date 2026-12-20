/**
 * The site's fixed pages edited in the admin settings (designs admin-pages terms, privacy and
 * contact-us). Backend withunew-back src/cms/site-pages (`key` = terms | privacy | contact).
 */

/** Messages of the editor (apps/admin/messages, `admin.sitePages`). */
export const SITE_PAGES_NS = "admin.sitePages";

export const SITE_PAGE_KEYS = ["terms", "privacy", "contact"] as const;
export type SitePageKey = (typeof SITE_PAGE_KEYS)[number];

export const isSitePageKey = (value: unknown): value is SitePageKey =>
  typeof value === "string" && (SITE_PAGE_KEYS as readonly string[]).includes(value);

/** Admin route of each page (under /[locale]); the contact page lives at /settings/contact-us. */
export const SITE_PAGE_PATHS: Record<SitePageKey, string> = {
  terms: "/settings/terms",
  privacy: "/settings/privacy",
  contact: "/settings/contact-us",
};

/** A numbered clause of the terms or privacy page. */
export type SiteItem = { id: string; title: string; description: string; position: number };

/** The hero card (every page) and the contact details (contact page). Empty text = not set. */
export type HeroValues = {
  heroTitle: string;
  heroDescription: string;
  heroBadge: string;
  /** Gradient start and end, `#RRGGBB`. */
  colorFrom: string;
  colorTo: string;
};

export type InfoValues = { email: string; phone: string; workingHours: string };

export type PageValues = HeroValues & InfoValues;

export type SitePage = PageValues & { key: SitePageKey; items: SiteItem[] };

export type SitePageResult = { state: "ok"; page: SitePage } | { state: "error" };

/** Fields of the hero / info form, in the design's order. */
export const HERO_FIELDS = ["heroTitle", "heroDescription", "heroBadge"] as const;
export const INFO_FIELDS = ["email", "phone", "workingHours"] as const;
export type PageField = keyof PageValues;

export type ItemValues = { title: string; description: string };
export type ItemField = keyof ItemValues;

export type FieldError = {
  key: "required" | "tooLong" | "email" | "phone" | "color";
  max?: number;
};

/** What a server action answers: the page as stored now, or why nothing was saved. */
export type ActionResult =
  | { ok: true; page: SitePage }
  | {
      ok: false;
      error: "invalid" | "session" | "not_found" | "failed";
      fieldErrors?: Partial<Record<string, FieldError>>;
      /** The backend's own message for a 400 we could not map to a field. */
      message?: string;
    };
