import request from 'supertest';
import {
  SECRET_CIPHER,
  type SecretCipher,
} from '../../src/zatca/crypto/secret-cipher';
import { FIRST_PREVIOUS_HASH } from '../../src/zatca/invoice/first-hash';
import {
  createEInvoiceFixture,
  type EInvoiceFixture,
} from './e-invoice-fixture';

const BASE = '/api/v1/business/ERP/zatca';

describe('ZATCA onboarding', () => {
  let f: EInvoiceFixture;
  const status = (headers = f.business.headers) =>
    request(f.server()).get(`${BASE}/settings`).set(headers);
  const compliance = (body: object, headers = f.business.headers) =>
    request(f.server()).post(`${BASE}/compliance-csid`).set(headers).send(body);
  const production = (headers = f.business.headers) =>
    request(f.server()).post(`${BASE}/production-csid`).set(headers).send({});

  beforeAll(async () => {
    f = await createEInvoiceFixture();
  });
  beforeEach(() => f.fake.reset());
  afterAll(() => f.dispose());

  it('starts not onboarded and needs a business token', async () => {
    const res = await status().expect(200);
    expect(res.body.data).toMatchObject({
      onboarding_status: 'not_started',
      environment: 'sandbox',
      has_compliance_csid: false,
      has_production_csid: false,
      last_icv: 0,
    });
    await request(f.server()).get(`${BASE}/settings`).expect(401);
  });

  it('validates the one-time password and the business tax number', async () => {
    const missing = await compliance({}).expect(400);
    expect(missing.body.message).toBe('The otp field is required.');
    const format = await compliance({ otp: '12' }).expect(400);
    expect(format.body.message).toBe('The otp format is invalid.');
    const types = await compliance({
      otp: '123456',
      invoice_types: '1111',
    }).expect(400);
    expect(types.body.message).toBe('The selected invoice types is invalid.');
    // The second business has no tax number.
    const noTax = await compliance({ otp: '123456' }, f.other.headers).expect(
      400,
    );
    expect(noTax.body.message).toContain('15 digits');
    expect(f.fake.calls).toHaveLength(0);
  });

  it('shows the ZATCA error when the compliance CSID is refused', async () => {
    f.fake.script('requestComplianceCsid', {
      status: 400,
      body: { message: 'Invalid OTP' },
    });
    const res = await compliance({ otp: '654321' }).expect(400);
    expect(res.body.message).toBe('Invalid OTP');
    expect(
      await f.prisma.zatcaSetting.count({ where: { userId: f.business.id } }),
    ).toBe(0);
  });

  it('answers 503 when the gateway cannot be reached', async () => {
    f.fake.script('requestComplianceCsid', new Error('connect ECONNREFUSED'));
    const res = await compliance({ otp: '654321' }).expect(503);
    expect(res.body.message).toBe(
      'The ZATCA gateway could not be reached. Please try again.',
    );
  });

  it('issues the compliance CSID with the OTP of the request and stores secrets encrypted', async () => {
    const res = await compliance({
      otp: '123456',
      common_name: 'EGS-LOBBY',
    }).expect(200);
    expect(res.body.message).toBe('Compliance CSID issued successfully.');
    expect(res.body.data).toMatchObject({
      onboarding_status: 'compliance',
      common_name: 'EGS-LOBBY',
      invoice_types: '1100',
      has_compliance_csid: true,
      has_production_csid: false,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/PRIVATE|private_key|secret/i);

    const [call] = f.fake.callsOf('requestComplianceCsid');
    const [csr, otp] = call.args as [string, string];
    expect(otp).toBe('123456');
    expect(csr).toContain('BEGIN CERTIFICATE REQUEST');

    const row = await f.prisma.zatcaSetting.findUniqueOrThrow({
      where: { userId: f.business.id },
    });
    for (const stored of [
      row.privateKey,
      row.complianceCertificate,
      row.complianceSecret,
    ]) {
      expect(stored).toMatch(/^v1:/);
    }
    expect(row.privateKey).not.toContain('PRIVATE KEY');
    expect(row.complianceSecret).not.toContain('compliance-secret');
    expect(row.complianceRequestId).toBe('1234567890123');
    const cipher = f.app.get<SecretCipher>(SECRET_CIPHER);
    expect(cipher.decrypt(row.privateKey ?? '')).toContain(
      'BEGIN EC PRIVATE KEY',
    );
    expect(cipher.decrypt(row.complianceSecret ?? '')).toBe(
      'compliance-secret',
    );
  });

  it('needs the compliance CSID before the production CSID', async () => {
    const res = await production(f.other.headers).expect(400);
    expect(res.body.message).toBe('Request the compliance CSID first.');
  });

  it('does not issue the production CSID when a compliance check fails', async () => {
    f.fake.script(
      'checkCompliance',
      { status: 200, body: { validationResults: { status: 'PASS' } } },
      {
        status: 400,
        body: {
          validationResults: {
            status: 'ERROR',
            errorMessages: [{ message: 'Invalid signature' }],
          },
        },
      },
    );
    const res = await production().expect(400);
    expect(res.body.message).toContain('Invalid signature');
    expect(f.fake.callsOf('requestProductionCsid')).toHaveLength(0);
    expect((await status().expect(200)).body.data.onboarding_status).toBe(
      'compliance',
    );
  });

  it('checks a signed sample of every document kind, then issues the production CSID', async () => {
    const res = await production().expect(200);
    expect(res.body.message).toBe('Production CSID issued successfully.');
    expect(res.body.data).toMatchObject({
      onboarding_status: 'active',
      has_production_csid: true,
      last_icv: 0,
    });
    expect(
      new Date(res.body.data.certificate_expires_at).getTime(),
    ).toBeGreaterThan(Date.now());

    // 1100 = standard and simplified, each with invoice, credit note and debit note.
    const checks = f.fake.callsOf('checkCompliance');
    expect(checks).toHaveLength(6);
    const [, first] = checks[0].args as [
      unknown,
      { invoice: string; invoiceHash: string },
    ];
    const xml = Buffer.from(first.invoice, 'base64').toString();
    expect(xml).toContain('<ext:UBLExtensions>');
    expect(xml).toContain(FIRST_PREVIOUS_HASH);
    const [, second] = checks[1].args as [unknown, { invoice: string }];
    expect(Buffer.from(second.invoice, 'base64').toString()).toContain(
      first.invoiceHash,
    );
    expect(f.fake.callsOf('requestProductionCsid')[0].args[1]).toBe(
      '1234567890123',
    );

    const row = await f.prisma.zatcaSetting.findUniqueOrThrow({
      where: { userId: f.business.id },
    });
    expect(row.productionCertificate).toMatch(/^v1:/);
    expect(row.productionSecret).not.toContain('production-secret');
  });

  it('refuses to onboard twice', async () => {
    const again = await compliance({ otp: '123456' }).expect(400);
    expect(again.body.message).toBe(
      'This business is already onboarded to ZATCA.',
    );
    const prod = await production().expect(400);
    expect(prod.body.message).toBe(
      'This business is already onboarded to ZATCA.',
    );
  });
});
