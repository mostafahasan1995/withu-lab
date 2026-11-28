import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { InvoiceChainService } from '../../src/zatca/documents/invoice-chain.service';
import { FIRST_PREVIOUS_HASH } from '../../src/zatca/invoice/first-hash';
import {
  createEInvoiceFixture,
  invoiceBody,
  onboard,
  type EInvoiceFixture,
} from './e-invoice-fixture';

describe('ZATCA invoice chain', () => {
  let f: EInvoiceFixture;
  let chain: InvoiceChainService;

  beforeAll(async () => {
    f = await createEInvoiceFixture();
    chain = f.app.get(InvoiceChainService);
  });
  afterAll(() => f.dispose());

  const links = async (userId: string) =>
    (
      await f.prisma.zatcaDocument.findMany({
        where: { userId },
        orderBy: { icv: 'asc' },
      })
    ).map((document) => ({
      icv: document.icv,
      previous: document.previousInvoiceHash,
      hash: document.invoiceHash,
    }));

  it('gives parallel transactions unique counters and a gapless hash chain', async () => {
    await f.prisma.zatcaSetting.create({
      data: {
        userId: f.other.id,
        status: 'active',
        egsSerialNumber: 'x',
        commonName: 'x',
        organizationUnitName: 'x',
      },
    });
    const total = 10;
    await Promise.all(
      Array.from({ length: total }, () =>
        f.prisma.$transaction((tx) =>
          chain.append(tx, f.other.id, async ({ icv, previousHash }) => {
            // Slow the writer down so the transactions really overlap.
            await new Promise((resolve) => setTimeout(resolve, 15));
            const invoiceHash = `hash-${icv}`;
            await tx.zatcaDocument.create({
              data: {
                userId: f.other.id,
                documentUuid: randomUUID(),
                submissionType: 'reporting',
                icv,
                invoiceHash,
                previousInvoiceHash: previousHash,
                signedXml: '<x/>',
                qrCode: 'qr',
              },
            });
            return { invoiceHash };
          }),
        ),
      ),
    );
    const all = await links(f.other.id);
    expect(all.map((link) => link.icv)).toEqual(
      Array.from({ length: total }, (_, i) => i + 1),
    );
    all.forEach((link, index) => {
      expect(link.previous).toBe(
        index === 0 ? FIRST_PREVIOUS_HASH : `hash-${index}`,
      );
    });
    const setting = await f.prisma.zatcaSetting.findUniqueOrThrow({
      where: { userId: f.other.id },
    });
    expect(setting).toMatchObject({
      lastIcv: total,
      lastInvoiceHash: `hash-${total}`,
    });
  });

  it('leaves no gap when a transaction rolls back', async () => {
    await expect(
      f.prisma.$transaction(async (tx) => {
        await chain.append(tx, f.other.id, async () => ({
          invoiceHash: 'lost',
        }));
        throw new Error('invoice failed');
      }),
    ).rejects.toThrow('invoice failed');
    const setting = await f.prisma.zatcaSetting.findUniqueOrThrow({
      where: { userId: f.other.id },
    });
    expect(setting.lastIcv).toBe(10);
    expect(setting.lastInvoiceHash).toBe('hash-10');
  });

  it('keeps the chain right when invoices are created in parallel through the API', async () => {
    const { production } = await onboard(f);
    expect(production.status).toBe(200);
    const count = 6;
    const responses = await Promise.all(
      Array.from({ length: count }, () =>
        request(f.server())
          .post('/api/v1/business/ERP/electronicInvoices')
          .set(f.business.headers)
          .send(invoiceBody(f)),
      ),
    );
    expect(responses.map((response) => response.status)).toEqual(
      Array(count).fill(201),
    );

    const all = await links(f.business.id);
    expect(all.map((link) => link.icv)).toEqual(
      Array.from({ length: count }, (_, i) => i + 1),
    );
    all.forEach((link, index) => {
      expect(link.previous).toBe(
        index === 0 ? FIRST_PREVIOUS_HASH : all[index - 1].hash,
      );
    });
    expect(new Set(all.map((link) => link.hash)).size).toBe(count);
  });
});
