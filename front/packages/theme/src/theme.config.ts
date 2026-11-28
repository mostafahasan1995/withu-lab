/**
 * Identity settings that are not CSS: name, logo, favicon, browser theme colour.
 * Pages read these from here; with tokens.css this is the only file to change for a new identity.
 */

/* Purple tile with the orange "U" of the logo (same paths as src/logo.tsx). */
const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#5a409b"/><g transform="translate(-74.5 1) scale(0.25)" fill="#f8a15b"><path d="M322 14H326Q346 14 346 34V56A16 16 0 0 0 378 56V34Q378 14 398 14H402V62C402 80 384 93 362 93C340 93 322 80 322 62Z"/><path d="M322 88Q322 84 325 85C340 95 350 99 362 99C374 99 384 95 399 85Q402 84 402 88V104Q402 107 399 107H325Q322 107 322 104Z"/></g></svg>`;

export const themeConfig = {
  name: { ar: "ويذ يو", en: "With U" },
  /** Browser UI colour (`<meta name="theme-color">`), per colour scheme. */
  themeColor: { light: "#fcfbfd", dark: "#20172e" },
  favicon: `data:image/svg+xml,${encodeURIComponent(faviconSvg)}`,
} as const;

export type ThemeConfig = typeof themeConfig;
