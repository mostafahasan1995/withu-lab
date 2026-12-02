import { encode } from "uqr";

/**
 * Cells of a QR code for `text` (true: dark), without the quiet border; null when it does not
 * fit. Drawn as SVG by the booking page, so it takes the theme's colours.
 */
export function qrModules(text: string): boolean[][] | null {
  if (!text || text.length > 200) return null;
  try {
    return encode(text, { ecc: "M", border: 0 }).data;
  } catch {
    return null;
  }
}
