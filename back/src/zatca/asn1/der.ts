/** Minimal DER encoder and reader: just what the CSR and the certificate checks need. */

const lengthBytes = (length: number): Buffer => {
  if (length < 0x80) return Buffer.from([length]);
  const bytes: number[] = [];
  for (let rest = length; rest > 0; rest = Math.floor(rest / 256)) {
    bytes.unshift(rest % 256);
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
};

export const tlv = (tag: number, ...content: Buffer[]): Buffer => {
  const body = Buffer.concat(content);
  return Buffer.concat([Buffer.from([tag]), lengthBytes(body.length), body]);
};

export const der = {
  sequence: (...parts: Buffer[]) => tlv(0x30, ...parts),
  set: (...parts: Buffer[]) => tlv(0x31, ...parts),
  octetString: (value: Buffer) => tlv(0x04, value),
  utf8: (value: string) => tlv(0x0c, Buffer.from(value, 'utf8')),
  printable: (value: string) => tlv(0x13, Buffer.from(value, 'ascii')),
  integer: (value: number) => tlv(0x02, Buffer.from([value])),
  /** Positive INTEGER from big-endian bytes. */
  unsigned: (value: Buffer) =>
    tlv(
      0x02,
      value[0] & 0x80 ? Buffer.concat([Buffer.from([0]), value]) : value,
    ),
  ia5: (value: string) => tlv(0x16, Buffer.from(value, 'ascii')),
  /** UTCTime `YYMMDDHHMMSSZ`. */
  utcTime: (date: Date) =>
    tlv(
      0x17,
      Buffer.from(`${date.toISOString().slice(2, 19).replace(/[-:T]/g, '')}Z`),
    ),
  bitString: (value: Buffer) => tlv(0x03, Buffer.from([0]), value),
  /** Context-specific constructed tag `[n]`. */
  context: (n: number, ...parts: Buffer[]) => tlv(0xa0 | n, ...parts),
  oid(dotted: string): Buffer {
    const [first = 0, second = 0, ...rest] = dotted.split('.').map(Number);
    const body = [first * 40 + second];
    for (const arc of rest) {
      const chunk = [arc & 0x7f];
      for (let n = arc >> 7; n > 0; n >>= 7) chunk.unshift((n & 0x7f) | 0x80);
      body.push(...chunk);
    }
    return tlv(0x06, Buffer.from(body));
  },
};

export interface DerNode {
  tag: number;
  /** Content bytes. */
  value: Buffer;
  /** The whole element, header included. */
  raw: Buffer;
}

/** The elements directly inside `buffer` (a concatenation of DER elements). */
export function readChildren(buffer: Buffer): DerNode[] {
  const nodes: DerNode[] = [];
  let offset = 0;
  while (offset < buffer.length) {
    const tag = buffer[offset];
    let length = buffer[offset + 1];
    let header = 2;
    if (length & 0x80) {
      const count = length & 0x7f;
      length = 0;
      for (let i = 0; i < count; i++) {
        length = length * 256 + buffer[offset + 2 + i];
      }
      header += count;
    }
    const end = offset + header + length;
    nodes.push({
      tag,
      value: buffer.subarray(offset + header, end),
      raw: buffer.subarray(offset, end),
    });
    offset = end;
  }
  return nodes;
}
