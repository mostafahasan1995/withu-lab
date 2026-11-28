import { DOMParser, type Element } from '@xmldom/xmldom';
import { createHash } from 'node:crypto';
import { canonicalize } from './c14n';
import { NS } from './namespaces';

export const INVOICE_HASHER = 'ZATCA_INVOICE_HASHER';

export interface InvoiceHasher {
  /** Base64 SHA-256 of the canonical invoice without UBLExtensions, Signature and the QR reference. */
  hash(xml: string): string;
}

const isQrReference = (node: Element) =>
  node.namespaceURI === NS.cac &&
  node.localName === 'AdditionalDocumentReference' &&
  node.getElementsByTagNameNS(NS.cbc, 'ID').item(0)?.textContent === 'QR';

/** What ZATCA hashes: the invoice after the three XPath transforms of the signature, canonicalized. */
export function canonicalInvoice(xml: string): string {
  const root = new DOMParser().parseFromString(xml, 'text/xml').documentElement;
  if (!root) throw new Error('Invoice XML has no root element');
  const children = Array.from(
    { length: root.childNodes.length },
    (_, i) => root.childNodes[i],
  );
  for (const child of children) {
    if (child.nodeType !== 1) continue;
    const node = child as Element;
    const isExtensions =
      node.namespaceURI === NS.ext && node.localName === 'UBLExtensions';
    const isSignature =
      node.namespaceURI === NS.cac && node.localName === 'Signature';
    if (isExtensions || isSignature || isQrReference(node)) {
      root.removeChild(node);
    }
  }
  return canonicalize(root);
}

export class Sha256InvoiceHasher implements InvoiceHasher {
  hash(xml: string): string {
    return createHash('sha256')
      .update(canonicalInvoice(xml), 'utf8')
      .digest('base64');
  }
}
