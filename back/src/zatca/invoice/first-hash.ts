import { createHash } from 'node:crypto';

/** PIH of the first document of a seller: base64 of the hex SHA-256 of "0" (ZATCA's seed). */
export const FIRST_PREVIOUS_HASH = Buffer.from(
  createHash('sha256').update('0').digest('hex'),
).toString('base64');
