import type { Element, Node } from '@xmldom/xmldom';

const ELEMENT = 1;
const TEXT = 3;
const CDATA = 4;

const text = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r/g, '&#xD;');

const attributeValue = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;')
    .replace(/\t/g, '&#x9;')
    .replace(/\n/g, '&#xA;')
    .replace(/\r/g, '&#xD;');

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Inclusive Canonical XML (c14n 1.0 without comments) of an element. The invoices of this module
 * carry no xml:* attributes, so this equals the c14n 1.1 form ZATCA declares for the hash.
 */
export function canonicalize(
  element: Element,
  rendered: ReadonlyMap<string, string> = new Map(),
): string {
  const namespaces: Array<[string, string]> = [];
  const attributes: Array<{ uri: string; local: string; text: string }> = [];
  for (let i = 0; i < element.attributes.length; i++) {
    const attribute = element.attributes.item(i);
    if (!attribute) continue;
    if (attribute.name === 'xmlns') {
      namespaces.push(['', attribute.value]);
    } else if (attribute.name.startsWith('xmlns:')) {
      namespaces.push([attribute.name.slice(6), attribute.value]);
    } else {
      attributes.push({
        uri: attribute.namespaceURI ?? '',
        local: attribute.localName ?? attribute.name,
        text: ` ${attribute.name}="${attributeValue(attribute.value)}"`,
      });
    }
  }
  const next = new Map(rendered);
  const declarations = namespaces
    .filter(([prefix, uri]) => rendered.get(prefix) !== uri)
    .sort(([a], [b]) => compare(a, b))
    .map(([prefix, uri]) => {
      next.set(prefix, uri);
      return ` ${prefix ? `xmlns:${prefix}` : 'xmlns'}="${attributeValue(uri)}"`;
    })
    .join('');
  const sorted = attributes
    .sort((a, b) => compare(a.uri, b.uri) || compare(a.local, b.local))
    .map((attribute) => attribute.text)
    .join('');

  let body = '';
  for (
    let child: Node | null = element.firstChild;
    child;
    child = child.nextSibling
  ) {
    if (child.nodeType === ELEMENT) {
      body += canonicalize(child as Element, next);
    } else if (child.nodeType === TEXT || child.nodeType === CDATA) {
      body += text(child.nodeValue ?? '');
    }
  }
  return `<${element.tagName}${declarations}${sorted}>${body}</${element.tagName}>`;
}
