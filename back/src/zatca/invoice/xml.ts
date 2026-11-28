/** Tiny XML string builder. Output has no whitespace between elements, so it is already canonical. */

export const escapeText = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const escapeAttribute = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export type Attributes = Record<string, string>;

const open = (name: string, attributes?: Attributes): string => {
  const list = Object.entries(attributes ?? {})
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, value]) => ` ${key}="${escapeAttribute(value)}"`)
    .join('');
  return `<${name}${list}>`;
};

/** Element with already-built XML as content. Falsy children are skipped. */
export const el = (
  name: string,
  attributes: Attributes | null,
  ...children: Array<string | false | null | undefined>
): string =>
  `${open(name, attributes ?? undefined)}${children.filter(Boolean).join('')}</${name}>`;

/** Element with a text value. */
export const tx = (
  name: string,
  value: string,
  attributes?: Attributes,
): string => `${open(name, attributes)}${escapeText(value)}</${name}>`;
