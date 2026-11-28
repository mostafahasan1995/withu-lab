import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/** A Prisma client inside a transaction, as handed to `$transaction` callbacks. */
export type Db = Prisma.TransactionClient;

/** Runs `work` in the caller's transaction when there is one, otherwise in a new one. */
export function inTransaction<T>(
  prisma: PrismaService,
  tx: Db | undefined,
  work: (db: Db) => Promise<T>,
): Promise<T> {
  return tx ? work(tx) : prisma.$transaction(work);
}

/** `SELECT ... FOR UPDATE` on an invoice, so two payments or returns cannot both spend the same balance. */
export async function lockInvoice(tx: Db, invoiceId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM accounting_invoices WHERE id = ${invoiceId}::uuid FOR UPDATE`;
}
