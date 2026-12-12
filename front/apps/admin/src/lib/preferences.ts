/**
 * Display preferences of the admin app (the الإعدادات drawer): light or dark theme and the
 * accent colour. Kept in two cookies so the server renders <html> with the right class and
 * colour (no flash of the wrong theme on reload); the language is the /ar or /en of the URL.
 * The colours themselves live in packages/theme/admin-themes.css.
 */

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** In the design's order. "brand" (الهوية) is the default purple. */
export const ACCENTS = ["brand", "black", "turquoise", "violet", "pink", "yellow"] as const;
export type Accent = (typeof ACCENTS)[number];

export type Preferences = { theme: Theme; accent: Accent };

export const DEFAULT_PREFERENCES: Preferences = { theme: "light", accent: "brand" };

export const THEME_COOKIE = "withu_admin_theme";
export const ACCENT_COOKIE = "withu_admin_accent";

/** One year: a display choice, nothing secret. */
const MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

const isTheme = (value: unknown): value is Theme =>
  typeof value === "string" && (THEMES as readonly string[]).includes(value);
const isAccent = (value: unknown): value is Accent =>
  typeof value === "string" && (ACCENTS as readonly string[]).includes(value);

type CookieReader = { get(name: string): { value: string } | undefined };

/** Preferences from the request cookies; unknown or missing values fall back to the defaults. */
export function readPreferences(cookies: CookieReader): Preferences {
  const theme = cookies.get(THEME_COOKIE)?.value;
  const accent = cookies.get(ACCENT_COOKIE)?.value;
  return {
    theme: isTheme(theme) ? theme : DEFAULT_PREFERENCES.theme,
    accent: isAccent(accent) ? accent : DEFAULT_PREFERENCES.accent,
  };
}

/** Attributes of <html> for these preferences (no data-accent for the default colour). */
export function htmlAttributesOf({ theme, accent }: Preferences): {
  dark: boolean;
  accent: Accent | undefined;
} {
  return { dark: theme === "dark", accent: accent === "brand" ? undefined : accent };
}

/** `document.cookie` value that stores one preference for a year on the whole admin site. */
export function preferenceCookie(name: string, value: string, secure: boolean): string {
  return `${name}=${value}; Path=/; Max-Age=${MAX_AGE_SECONDS}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/**
 * Applies preferences to the page at once (the <html> class and data-accent) and saves them,
 * so the next server render matches. Browser only.
 */
export function applyPreferences(next: Preferences): void {
  const root = document.documentElement;
  const { dark, accent } = htmlAttributesOf(next);
  root.classList.toggle("dark", dark);
  if (accent) root.dataset.accent = accent;
  else delete root.dataset.accent;
  const secure = window.location.protocol === "https:";
  document.cookie = preferenceCookie(THEME_COOKIE, next.theme, secure);
  document.cookie = preferenceCookie(ACCENT_COOKIE, next.accent, secure);
}
