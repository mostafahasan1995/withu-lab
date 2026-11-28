import { Tajawal } from "next/font/google";

/*
 * Brand font: Tajawal (from the designer), for Arabic and Latin text. This file is the single
 * switch point for fonts; keep the variable names --font-arabic / --font-latin so tokens.css and
 * the pages keep working. Self-hosted by next/font at build time, no request to Google at runtime.
 * Each loader only downloads its own subset, so Tajawal is not loaded twice. next/font needs
 * literal options, so the weights are repeated.
 */
/** Arabic glyphs. */
export const fontArabic = Tajawal({
  subsets: ["arabic"],
  weight: ["300", "400", "500", "700", "800"],
  variable: "--font-arabic",
  display: "swap",
});

/** Latin glyphs and digits. */
export const fontLatin = Tajawal({
  subsets: ["latin"],
  weight: ["300", "400", "500", "700", "800"],
  variable: "--font-latin",
  display: "swap",
});

/** Put on <html> so the CSS variables used by tokens.css exist. */
export const fontVariables = `${fontArabic.variable} ${fontLatin.variable}`;
