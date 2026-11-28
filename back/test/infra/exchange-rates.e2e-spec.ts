import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ExchangeRateUpdater } from '../../src/infra/exchange-rates/exchange-rate-updater';
import { FakeExchangeRateProvider } from '../../src/infra/exchange-rates/exchange-rate-provider';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp } from '../create-test-app';
import { createActor } from './actor-headers';

let ADMIN: Record<string, string>;
let removeActor: () => Promise<void>;
const URL = '/api/v1/admin/ExchangeRateService';
const PUBLIC_URL = '/api/v1/public/ExchangeRateService';

describe('Exchange rates (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    const actor = await createActor(app, 'admin');
    ADMIN = { ...actor.headers, lang: 'en' };
    removeActor = actor.remove;
    prisma = app.get(PrismaService);
    await prisma.exchangeRate.deleteMany();
  });

  afterAll(async () => {
    await removeActor();
    await prisma.exchangeRate.deleteMany();
    await app.close();
  });

  const server = () => app.getHttpServer();
  const create = (body: Record<string, unknown>) =>
    request(server()).post(URL).set(ADMIN).send(body);

  it('protects the admin routes', async () => {
    await request(server()).get(URL).expect(401);
    await request(server()).post(URL).expect(401);
    await request(server()).get(PUBLIC_URL).expect(200);
  });

  it('creates a manual rate and formats it with 4 decimals', async () => {
    const res = await create({
      base_currency: 'SAR',
      target_currency: 'USD',
      rate: '0.26670000',
      auto_update: 1,
    }).expect(200);

    expect(res.body.message).toBe('successfully');
    expect(res.body.data).toMatchObject({
      base_currency: 'SAR',
      target_currency: 'USD',
      rate: '0.2667',
      auto_update: true,
      rate_updated_at: null,
    });
  });

  it('validates the fields (400)', async () => {
    const res = await create({
      base_currency: 'SA',
      target_currency: 'USD',
      rate: -1,
    }).expect(400);

    expect(res.body.message).toBe(
      [
        'The base currency must be 3 characters.',
        'The rate must be at least 0.',
      ].join(' \n '),
    );

    const missing = await create({}).expect(400);
    expect(missing.body.message).toBe(
      [
        'The base currency field is required.',
        'The target currency field is required.',
        'The rate field is required.',
      ].join(' \n '),
    );
  });

  it('refuses a duplicate pair and an equal base and target (400)', async () => {
    const dup = await create({
      base_currency: 'SAR',
      target_currency: 'USD',
      rate: 1,
    }).expect(400);
    expect(dup.body.message).toBe(
      [
        'The base_currency and target_currency combination already exists.',
        'The target_currency and base_currency combination already exists.',
      ].join(' \n '),
    );

    const same = await create({
      base_currency: 'SAR',
      target_currency: 'SAR',
      rate: 1,
    }).expect(400);
    expect(same.body.message).toBe(
      'The target currency and base currency must be different.',
    );
  });

  it('lists with filters, search, order and columns', async () => {
    await create({ base_currency: 'SAR', target_currency: 'EUR', rate: 0.245 });
    await create({ base_currency: 'SAR', target_currency: 'GBP', rate: 0.21 });

    const all = await request(server()).get(PUBLIC_URL).expect(200);
    expect(all.body.data.total).toBe(3);

    const filtered = await request(server())
      .get(PUBLIC_URL)
      .query(
        // PHP-style arrays, as the old clients send them
        'filters[0][]=rate&filters[0][]=%3E&filters[0][]=0.22&columns[]=target_currency&columns[]=rate&orderBy=rate&orderDirection=asc&per_page=0',
      )
      .expect(200);
    expect(filtered.body.data).toEqual([
      { target_currency: 'EUR', rate: '0.245' },
      { target_currency: 'USD', rate: '0.2667' },
    ]);

    const searched = await request(server())
      .get(URL)
      .set(ADMIN)
      .query(
        'searchInfo[search]=gb&searchInfo[search_on_columns][]=target_currency&per_page=0',
      )
      .expect(200);
    expect(searched.body.data).toHaveLength(1);
    expect(searched.body.data[0].target_currency).toBe('GBP');
  });

  it('answers 500 for an unknown column and 400 for a bad option', async () => {
    const res = await request(server())
      .get(PUBLIC_URL)
      .query({ orderBy: 'password' })
      .expect(500);
    expect(res.body.message).toBe('Some problem please try again');

    const bad = await request(server())
      .get(PUBLIC_URL)
      .query({ orderDirection: 'up' })
      .expect(400);
    expect(bad.body.success).toBe(false);
  });

  it('shows, updates and deletes a rate', async () => {
    const created = await create({
      base_currency: 'SAR',
      target_currency: 'JPY',
      rate: 40.5,
    });
    const id = created.body.data.id as string;

    const shown = await request(server())
      .get(`${PUBLIC_URL}/${id}`)
      .expect(200);
    expect(shown.body.data.rate).toBe('40.5');

    const updated = await request(server())
      .put(`${URL}/${id}`)
      .set(ADMIN)
      .send({ base_currency: 'SAR', target_currency: 'JPY', rate: 41 })
      .expect(200);
    expect(updated.body.data.rate).toBe('41');

    const deleted = await request(server())
      .delete(`${URL}/${id}`)
      .set(ADMIN)
      .expect(200);
    expect(deleted.body).toEqual({
      success: true,
      message: 'successfully',
      data: null,
    });
    const gone = await request(server())
      .get(`${URL}/${id}`)
      .set(ADMIN)
      .expect(200);
    expect(gone.body.data).toBeNull();
  });

  it('allows keeping the same pair on update but not taking another pair', async () => {
    const other = await prisma.exchangeRate.findFirstOrThrow({
      where: { targetCurrency: 'GBP' },
    });
    await request(server())
      .put(`${URL}/${other.id}`)
      .set(ADMIN)
      .send({ base_currency: 'SAR', target_currency: 'USD', rate: 1 })
      .expect(400);
    await request(server())
      .put(`${URL}/${other.id}`)
      .set(ADMIN)
      .send({ base_currency: 'SAR', target_currency: 'GBP', rate: 0.3 })
      .expect(200);
  });

  it('answers 404 when updating or deleting an unknown rate', async () => {
    const unknown = '9d2e313c-0000-4000-8000-000000000000';
    await request(server())
      .put(`${URL}/${unknown}`)
      .set(ADMIN)
      .send({ base_currency: 'SAR', target_currency: 'CAD', rate: 1 })
      .expect(404);
    await request(server()).delete(`${URL}/${unknown}`).set(ADMIN).expect(404);
  });

  it('refreshes the rates from the provider (scheduled job)', async () => {
    const updater = new ExchangeRateUpdater(
      prisma,
      new FakeExchangeRateProvider({ USD: 0.27, CHF: 0.23 }),
    );

    await expect(updater.refresh('SAR')).resolves.toBe(2);

    const usd = await prisma.exchangeRate.findFirstOrThrow({
      where: { baseCurrency: 'SAR', targetCurrency: 'USD' },
    });
    const chf = await prisma.exchangeRate.findFirstOrThrow({
      where: { baseCurrency: 'SAR', targetCurrency: 'CHF' },
    });
    expect(usd.rate.toString()).toBe('0.27');
    expect(usd.autoUpdate).toBe(true);
    expect(usd.rateUpdatedAt).toBeInstanceOf(Date);
    expect(chf.rate.toString()).toBe('0.23');
  });
});
