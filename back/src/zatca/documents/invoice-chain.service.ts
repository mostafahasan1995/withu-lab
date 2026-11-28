import { Injectable } from '@nestjs/common';
import type { Prisma, ZatcaSetting } from '../../generated/prisma/client';
import { FIRST_PREVIOUS_HASH } from '../invoice/first-hash';

export interface ChainLink {
  /** Invoice counter value of the new document. */
  icv: number;
  /** Hash of the previous document of the seller (the seed for the first one). */
  previousHash: string;
  setting: ZatcaSetting;
}

/**
 * The ICV counter and the previous-hash chain of one seller.
 * The seller's `zatca_settings` row is locked for the whole transaction, so two documents of
 * the same seller never share an ICV or a previous hash. A rolled-back document leaves no gap.
 */
@Injectable()
export class InvoiceChainService {
  /**
   * Locks the chain, lets `build` create the document from the next link and returns its hash,
   * then moves the chain forward. Call it as late as possible in the transaction.
   */
  async append<T extends { invoiceHash: string }>(
    tx: Prisma.TransactionClient,
    userId: string,
    build: (link: ChainLink) => Promise<T>,
  ): Promise<T> {
    await tx.$queryRaw`SELECT id FROM zatca_settings WHERE user_id = ${userId}::uuid FOR UPDATE`;
    const setting = await tx.zatcaSetting.findUniqueOrThrow({
      where: { userId },
    });
    const icv = setting.lastIcv + 1;
    const result = await build({
      icv,
      previousHash: setting.lastInvoiceHash ?? FIRST_PREVIOUS_HASH,
      setting,
    });
    await tx.zatcaSetting.update({
      where: { userId },
      data: { lastIcv: icv, lastInvoiceHash: result.invoiceHash },
    });
    return result;
  }
}
