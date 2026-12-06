/**
 * Copy of apps/web src/lib/business/contract-html.ts (the cleaning part): the two apps share no
 * source folder. Used for the lessor's terms on the booking page (./rich-html.ts).
 *
 * The contract text is HTML written in the contract editor (bold, lists, headings, alignment,
 * colour...). It is stored as is by the backend and shown in the editor again, so it always
 * goes through `cleanContractHtml` first: the HTML is rebuilt from an allow list of tags and
 * attributes, everything else is dropped and all text is escaped again. No `style` or event
 * attributes survive, so the page CSP (`style-src` without 'unsafe-inline') holds too.
 * Formatting lives in tags and attributes only: `<p align="center">`, `<font color="…">` (a hex colour),
 * `<mark>`. Pure string code: it runs the same on the server and in the browser.
 */

/** Tags kept (with their content). `b`/`i`/`strike`/`del` are written as strong/em/s. */
const RENAMED: Record<string, string> = { b: "strong", i: "em", strike: "s", del: "s" };
const KEPT = new Set([
  "p",
  "div",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "blockquote",
  "pre",
  "ul",
  "ol",
  "li",
  "strong",
  "em",
  "u",
  "s",
  "sub",
  "sup",
  "code",
  "mark",
  "font",
]);
/** Tags dropped together with everything inside them. */
const DROPPED = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "noscript",
  "template",
  "textarea",
  "select",
  "svg",
  "math",
  "head",
  "title",
  "xmp",
  "noembed",
  "noframes",
  "plaintext",
]);
const VOID = new Set(["br"]);
const ALIGNABLE = new Set(["p", "div", "h1", "h2", "h3", "h4", "blockquote", "pre", "li"]);
const ALIGNS = new Set(["left", "right", "center", "justify"]);
const COLOR = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i;

/** A comment, a doctype/processing instruction, or a start/end tag (quoted values may hold `>`). */
const TOKEN =
  /<!--[\s\S]*?(?:-->|$)|<[!?][^>]*>?|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** Escapes text; character references already in it (`&amp;`, `&#1575;`) are kept. */
export function escapeText(text: string): string {
  return text
    .replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]{1,31}|#\d{1,7}|#x[0-9a-fA-F]{1,6});)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function attributesOf(tag: string, source: string): string {
  let out = "";
  for (const match of source.matchAll(ATTRIBUTE)) {
    const name = (match[1] ?? "").toLowerCase();
    const value = (match[2] ?? match[3] ?? match[4] ?? "").trim();
    if (name === "align" && ALIGNABLE.has(tag) && ALIGNS.has(value.toLowerCase())) {
      out += ` align="${value.toLowerCase()}"`;
    } else if (name === "color" && tag === "font" && COLOR.test(value)) {
      out += ` color="${value.toLowerCase()}"`;
    } else if (name === "dir" && (value === "rtl" || value === "ltr")) {
      out += ` dir="${value}"`;
    }
  }
  return out;
}

/** The contract HTML with only the allowed tags and attributes; every tag is closed. */
export function cleanContractHtml(html: string): string {
  const open: string[] = [];
  let out = "";
  let at = 0;
  /** While inside a dropped tag: its name; text and tags are skipped until it closes. */
  let skipping: string | null = null;

  for (const match of html.matchAll(TOKEN)) {
    const index = match.index;
    if (!skipping) out += escapeText(html.slice(at, index));
    at = index + match[0].length;
    const name = match[2]?.toLowerCase();
    if (!name) continue; // comment, doctype
    const closing = match[1] === "/";

    if (skipping) {
      if (closing && name === skipping) skipping = null;
      continue;
    }
    if (DROPPED.has(name)) {
      if (!closing && !/\/\s*$/.test(match[3] ?? "")) skipping = name;
      continue;
    }
    const tag = RENAMED[name] ?? name;
    if (!KEPT.has(tag)) continue;

    if (VOID.has(tag)) {
      if (!closing) out += `<${tag}>`;
    } else if (!closing) {
      out += `<${tag}${attributesOf(tag, match[3] ?? "")}>`;
      open.push(tag);
    } else if (open.includes(tag)) {
      // Close what is still open inside it, then the tag itself.
      while (open.length) {
        const last = open.pop();
        out += `</${last}>`;
        if (last === tag) break;
      }
    }
  }
  if (!skipping) out += escapeText(html.slice(at));
  while (open.length) out += `</${open.pop()}>`;
  return out;
}

const hasTags = (text: string) => /<[a-zA-Z/!]/.test(text);

/**
 * The HTML to put in the editor: clean HTML as is; a plain text contract (written before the
 * editor, or by the app) becomes paragraphs with its line breaks.
 */
export function contractEditorHtml(content: string): string {
  if (!content.trim()) return "";
  if (hasTags(content)) return cleanContractHtml(content);
  return content
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((part) => `<p>${escapeText(part).replace(/\n/g, "<br>")}</p>`)
    .join("");
}
