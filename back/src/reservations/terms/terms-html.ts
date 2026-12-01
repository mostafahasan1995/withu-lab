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

/** True when the (cleaned) text shows at least one character: `<p></p>` is empty. */
export function hasVisibleText(value: string): boolean {
  const text = value.includes('<')
    ? sanitizeHtml(value, { allowedTags: [], allowedAttributes: {} })
    : value;
  return text.replace(/&nbsp;|&#160;| /g, ' ').trim() !== '';
}
