import { contractEditorHtml } from "./contract-html";

/**
 * HTML of the lessor's terms and of a booking's contract, ready to show on the booking page.
 * The backend stores sanitized HTML (terms: `text-align-*` classes; contracts: `align`), or plain
 * text from older clients. It is cleaned again here with the contracts allow list
 * (./contract-html.ts: allowed tags and attributes only, all text escaped, no `style`), after the
 * terms' alignment classes became `align` attributes; plain text becomes paragraphs.
 */

const ALIGN_CLASS = /<(p|div|h[1-4]|li|blockquote|pre)\b([^>]*?)\sclass\s*=\s*"([^"]*)"/gi;

export function displayHtml(value: string | null, dir: "rtl" | "ltr"): string | null {
  if (!value || !value.trim()) return null;
  const aligned = value.replace(
    ALIGN_CLASS,
    (_whole, tag: string, before: string, classes: string) => {
      const align = /\btext-align-(center|justify|end)\b/.exec(classes)?.[1];
      const physical = align === "end" ? (dir === "rtl" ? "left" : "right") : (align ?? null);
      return `<${tag}${before}${physical ? ` align="${physical}"` : ""}`;
    },
  );
  const html = contractEditorHtml(aligned);
  return html.trim() ? html : null;
}
