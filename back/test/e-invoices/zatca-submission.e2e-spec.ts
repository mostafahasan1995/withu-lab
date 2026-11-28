import request from 'supertest';
import { FIRST_PREVIOUS_HASH } from '../../src/zatca/invoice/first-hash';
import { Sha256InvoiceHasher } from '../../src/zatca/invoice/invoice-hasher';
import { ZatcaSubmissionService } from '../../src/zatca/submission/zatca-submission.service';
import {
  createEInvoiceFixture,
  invoiceBody,
  onboard,
  type EInvoiceFixture,
} from './e-invoice-fixture';

const INVOICES = '/api/v1/business/ERP/electronicInvoices';
const NOTES = '/api/v1/business/ERP/creditorInvoices';

describe('ZATCA documents and submission', () => {
  let f: EInvoiceFixture;
  let submission: ZatcaSubmissionService;

  const create = async (extra: Record<string, unknown> = {}) =>
    (
      await request(f.server())
        .post(INVOICES)
        .set(f.business.headers)
        .send(invoiceBody(f, extra))
        .expect(201)
    ).body.data.id as string;
  const documentOf = (invoiceId: string) =>
    f.prisma.zatcaDocument.findFirstOrThrow({
      where: { electronicInvoiceId: invoiceId },
    });

  beforeAll(async () => {
    f = await createEInvoiceFixture();
    submission = f.app.get(ZatcaSubmissionService);
    const { production } = await onboard(f);
    expect(production.status).toBe(200);
    f.fake.reset();
  });
  beforeEach(() => f.fake.reset());
  afterAll(() => f.dispose());

  it('signs a simplified invoice at creation and reports it from the queue', async () => {
    const id = await create();
    const document = await documentOf(id);
    expect(document).toMatchObject({
      status: 'pending',
      submissionType: 'reporting',
      icv: 1,
      previousInvoiceHash: FIRST_PREVIOUS_HASH,
    });
    const xml = document.signedXml ?? '';
    expect(xml).toContain('<cbc:InvoiceTypeCode name="0200000">388<');
    expect(xml).toContain('<cbc:TaxInclusiveAmount currencyID="SAR">230.00<');
    expect(xml).toContain('<ds:SignatureValue>');
    expect(xml).toContain(document.qrCode ?? 'missing');
    expect(new Sha256InvoiceHasher().hash(xml)).toBe(document.invoiceHash);

    expect(f.queue.jobs).toHaveLength(1);
    expect(f.fake.calls).toHaveLength(0);
    await f.queue.drain();

    const [call] = f.fake.callsOf('reportInvoice');
    expect(call.args[1]).toMatchObject({
      invoiceHash: document.invoiceHash,
      uuid: document.documentUuid,
    });
    const sent = call.args[1] as { invoice: string };
    expect(Buffer.from(sent.invoice, 'base64').toString()).toBe(xml);
    const done = await documentOf(id);
    expect(done.status).toBe('reported');
    expect(done.submittedAt).not.toBeNull();
    expect(done.responsePayload).toMatchObject({
      httpStatus: 200,
      reportingStatus: 'REPORTED',
    });
  });

  it('clears a standard invoice and keeps the XML ZATCA returned', async () => {
    const id = await create({
      invoice_type: 'tax',
      client_tax_number: '311111111100003',
      client_name: 'Customer Co',
      client_phone: '0551234567',
    });
    const document = await documentOf(id);
    expect(document.submissionType).toBe('clearance');
    expect(document.signedXml).toContain(
      '<cbc:InvoiceTypeCode name="0100000">388<',
    );
    expect(document.signedXml).toContain('<cbc:CompanyID>311111111100003<');
    await f.queue.drain();
    expect(f.fake.callsOf('clearInvoice')).toHaveLength(1);
    expect(f.fake.callsOf('reportInvoice')).toHaveLength(0);
    const done = await documentOf(id);
    expect(done.status).toBe('cleared');
    expect(
      (done.responsePayload as { clearedInvoiceXml?: string })
        .clearedInvoiceXml,
    ).toBe(done.signedXml);
  });

  it('chains the documents: ICV +1 and the previous hash of the last one', async () => {
    const first = await documentOf(await create());
    const second = await documentOf(await create());
    expect(second.icv).toBe((first.icv ?? 0) + 1);
    expect(second.previousInvoiceHash).toBe(first.invoiceHash);
    expect(second.signedXml).toContain(first.invoiceHash ?? 'missing');
    const setting = await f.prisma.zatcaSetting.findUniqueOrThrow({
      where: { userId: f.business.id },
    });
    expect(setting.lastInvoiceHash).toBe(second.invoiceHash);
    f.queue.jobs.length = 0;
  });

  it('marks a technical failure, throws for the queue retry, and succeeds on the retry', async () => {
    const id = await create();
    f.fake.script('reportInvoice', { status: 503, body: { message: 'down' } });
    await expect(f.queue.drain()).rejects.toThrow('ZATCA answered 503');
    const failed = await documentOf(id);
    expect(failed.status).toBe('failed');
    expect(failed.responsePayload).toMatchObject({ httpStatus: 503 });

    await submission.submit(failed.id);
    expect((await documentOf(id)).status).toBe('reported');
    expect(f.fake.callsOf('reportInvoice')).toHaveLength(2);
  });

  it('records a network error as failed and rethrows it', async () => {
    const id = await create();
    f.fake.script('reportInvoice', new Error('socket hang up'));
    await expect(f.queue.drain()).rejects.toThrow('socket hang up');
    const failed = await documentOf(id);
    expect(failed.status).toBe('failed');
    expect(failed.responsePayload).toEqual({ error: 'socket hang up' });
  });

  it('does not retry a document ZATCA rejected, and never sends a finished one twice', async () => {
    const id = await create();
    f.fake.script('reportInvoice', {
      status: 400,
      body: {
        validationResults: {
          status: 'ERROR',
          errorMessages: [
            { code: 'BR-KSA-12', message: 'Seller address is missing' },
          ],
        },
      },
    });
    await f.queue.drain();
    const rejected = await documentOf(id);
    expect(rejected.status).toBe('rejected');
    expect(JSON.stringify(rejected.responsePayload)).toContain('BR-KSA-12');

    await submission.submit(rejected.id);
    expect(f.fake.callsOf('reportInvoice')).toHaveLength(1);

    const okId = await create();
    await f.queue.drain();
    await submission.submit((await documentOf(okId)).id);
    expect(f.fake.callsOf('reportInvoice')).toHaveLength(2);
  });

  it('stores warnings of an accepted document', async () => {
    const id = await create();
    f.fake.script('reportInvoice', {
      status: 202,
      body: {
        reportingStatus: 'REPORTED',
        validationResults: {
          status: 'WARNING',
          warningMessages: [{ code: 'KSA-W1', message: 'Check the buyer' }],
        },
      },
    });
    await f.queue.drain();
    const done = await documentOf(id);
    expect(done.status).toBe('reported');
    expect(JSON.stringify(done.responsePayload)).toContain('KSA-W1');
  });

  it('signs a credit note that points at its invoice and sends it', async () => {
    const invoiceId = await create();
    await f.queue.drain();
    const note = await request(f.server())
      .post(NOTES)
      .set(f.business.headers)
      .send({
        electronic_invoice_id: invoiceId,
        to: f.tenantId,
        items: [
          {
            product_id: f.productId,
            price: 100,
            quantity: 1,
            unit: 'night',
            item_name: 'Room night',
            tax_id: f.taxId,
            category_name: 'Rooms',
          },
        ],
        payment_method: [{ id: f.methods.Cash, amount: 115 }],
      })
      .expect(201);
    const document = await f.prisma.zatcaDocument.findFirstOrThrow({
      where: { creditorEInvoiceId: note.body.data.id },
    });
    const xml = document.signedXml ?? '';
    expect(xml).toContain('<cbc:InvoiceTypeCode name="0200000">381<');
    expect(xml).toContain('<cac:BillingReference>');
    expect(document.status).toBe('pending');
    await f.queue.drain();
    expect(
      (
        await f.prisma.zatcaDocument.findUniqueOrThrow({
          where: { id: document.id },
        })
      ).status,
    ).toBe('reported');
  });
});
