import { LABEL_FONTS } from "./style";

/** Highest Unicode code point the glyph ranges cover. */
const LAST_CODE_POINT = 65535;

/**
 * Parses a glyph request of the map labels (`<fontstack>/<start>-<end>.pbf`): one of the label
 * fonts and a 256-glyph range. Null for anything else, so nothing else reaches upstream.
 */
export function parseGlyphs(fontstack: string, range: string) {
  let font: string;
  try {
    font = decodeURIComponent(fontstack);
  } catch {
    return null;
  }
  const match = /^(\d{1,5})-(\d{1,5})\.pbf$/.exec(range);
  if (!(LABEL_FONTS as readonly string[]).includes(font) || !match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (start % 256 !== 0 || end !== start + 255 || end > LAST_CODE_POINT) return null;
  return { font, start, end };
}
