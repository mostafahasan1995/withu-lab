import sanitizeHtml from 'sanitize-html';

/** Text alignment of a block, kept as a class (the web CSP blocks `style=""`). */
export const ALIGN_CLASSES = [
  'text-align-start',
  'text-align-center',
  'text-align-end',
  'text-align-justify',
];

const BLOCKS = ['p', 'h2', 'h3', 'h4', 'li', 'blockquote'];

/**
 * What the dashboard's rich text editor writes: blocks, lists and simple marks. No links,
 * images, styles or event handlers; anything else keeps only its text.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    ...BLOCKS,
    'br',
    'ul',
    'ol',
    'pre',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'strike',
    'del',
    'code',
    'sub',
    'sup',
    'mark',
  ],
  allowedAttributes: Object.fromEntries(BLOCKS.map((tag) => [tag, ['class']])),
  allowedClasses: Object.fromEntries(BLOCKS.map((tag) => [tag, ALIGN_CLASSES])),
  disallowedTagsMode: 'discard',
  nonTextTags: ['style', 'script', 'textarea', 'option', 'noscript', 'title'],
};

/**
 * Terms texts (`conditions`, `cancellation_policy`) are HTML from the web dashboard or plain
 * text from older clients. Text without `<` cannot hold markup and is kept as it is (so `&`
 * stays `&` for clients that show plain text); anything else is sanitized.
 */
export function cleanTermsText(value: string): string {
  return value.includes('<') ? sanitizeHtml(value, OPTIONS).trim() : value;
}

/** Most visible characters of each terms text (the web editor's counter). */
export const TERMS_TEXT_MAX = 2500;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

/**
 * Visible text of a terms text, counted like the web editor (Tiptap CharacterCount,
 * `textSize`) and the web form (withunew-front src/lib/business/terms.ts `textOf`): tags do
 * not count, a `<br>` counts as one character, entities count as the character they stand
 * for, and blocks add nothing between them. Text without `<` is plain text and counts as is.
 * The length is in UTF-16 code units (JavaScript `length`), as in the browser.
 */
export function visibleText(value: string): string {
  if (!value.includes('<')) return value;
  return value
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
      const lower = code.toLowerCase();
      if (lower.startsWith('#x')) {
        return String.fromCodePoint(parseInt(lower.slice(2), 16));
      }
      if (lower.startsWith('#')) {
        return String.fromCodePoint(parseInt(lower.slice(1), 10));
      }
      return ENTITIES[lower] ?? entity;
    });
}

/** True when the (cleaned) text shows at least one character: `<p></p>` is empty. */
export function hasVisibleText(value: string): boolean {
  const text = value.includes('<')
    ? sanitizeHtml(value, { allowedTags: [], allowedAttributes: {} })
    : value;
  return text.replace(/&nbsp;|&#160;| /g, ' ').trim() !== '';
}
