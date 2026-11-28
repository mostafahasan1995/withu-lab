import ar from "../messages/ar.json";
import en from "../messages/en.json";

/** Languages of both apps. Arabic is the default and the fallback. */
export const locales = ["ar", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ar";

const RTL_LOCALES: ReadonlySet<Locale> = new Set(["ar"]);

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

export function directionOf(locale: Locale): "rtl" | "ltr" {
  return RTL_LOCALES.has(locale) ? "rtl" : "ltr";
}

/** next-intl routing options shared by both apps: every URL starts with /ar or /en. */
export const routingOptions = {
  locales,
  defaultLocale,
  localePrefix: "always",
} as const;

/** Messages shared by both apps (namespace `common`, ...). Apps merge their own on top. */
export const sharedMessages: Record<Locale, typeof ar> = { ar, en };

/**
 * The backend (nestjs-i18n with a `lang` header resolver) reads the language from
 * the `lang` request header, not Accept-Language.
 */
export const BACKEND_LANG_HEADER = "lang";
