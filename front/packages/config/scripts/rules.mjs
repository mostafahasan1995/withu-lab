/**
 * Style rules for apps/ and packages/ui. All colours come from semantic theme tokens
 * (packages/theme) and all spacing is logical, so RTL and LTR work without overrides.
 */

const COLOR_UTILITIES =
  "bg|text|border|border-[xytrblse]|ring|ring-offset|fill|stroke|from|via|to|outline|decoration|divide|placeholder|caret|accent|shadow|inset-shadow";
const RAW_PALETTES =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|brand|black|white";

/** Start of a class name: string start, whitespace, a quote, or a variant like `hover:`. */
const B = String.raw`(?<=^|[\s"'\`{(:!])`;

export const RULES = [
  {
    id: "no-hex-color",
    message:
      "Raw colour value. Use a semantic token class (bg-primary, text-muted-foreground, ...).",
    pattern: new RegExp(
      String.raw`(?<![\w&/])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(`,
    ),
  },
  {
    id: "no-raw-palette",
    message:
      "Raw Tailwind palette colour. Use a semantic token class (bg-primary, border-border, ...).",
    pattern: new RegExp(
      String.raw`${B}-?(?:${COLOR_UTILITIES})-(?:${RAW_PALETTES})(?:-\d{2,3})?(?:\/\d+)?(?![\w-])`,
    ),
  },
  {
    id: "no-physical-direction",
    message:
      "Physical direction class. Use logical ones: ms-/me-/ps-/pe-/start-/end-/border-s/border-e/rounded-s/rounded-e/text-start/text-end.",
    pattern: new RegExp(
      String.raw`${B}-?(?:ml|mr|pl|pr|left|right|scroll-ml|scroll-mr|scroll-pl|scroll-pr)-[\w[.\/-]+|${B}(?:border-[lr]|rounded-[lr]|rounded-[tb][lr])(?:-[\w[.\/-]+)?(?![\w-])|${B}(?:text|float|clear)-(?:left|right)(?![\w-])`,
    ),
  },
];

/** A line ending with this comment is skipped (for the rare real false positive). */
export const IGNORE_COMMENT = "style-lint-ignore";

export function checkSource(source) {
  const problems = [];
  source.split("\n").forEach((line, index) => {
    if (line.includes(IGNORE_COMMENT)) return;
    for (const rule of RULES) {
      const match = rule.pattern.exec(line);
      if (match) {
        problems.push({
          line: index + 1,
          column: match.index + 1,
          rule: rule.id,
          text: match[0],
          message: rule.message,
        });
      }
    }
  });
  return problems;
}
