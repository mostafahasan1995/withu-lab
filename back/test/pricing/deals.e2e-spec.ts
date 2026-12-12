import request from 'supertest';
import {
  CatalogApp,
  createActor,
  startCatalogApp,
  TestActor,
} from '../catalog/catalog-test-app';
import { createPricingWorld, PricingWorld } from './pricing-fixture';

type Body = Record<string, ReturnType<typeof JSON.parse>>;

describe('Deals (e2e)', () => {
  let ctx: CatalogApp;
  let world: PricingWorld;
  let stranger: TestActor;
  let STRANGER: Record<string, string>;
  let dealId: string;
  const server = () => ctx.app.getHttpServer();
  const api = (path: string) => `/api/v1/${path}`;

  beforeAll(async () => {
    ctx = await startCatalogApp();
    world = await createPricingWorld(ctx.app);
    stranger = await createActor(ctx.app, 'business');
    STRANGER = { ...stranger.headers, lang: 'en' };
  });

  afterAll(async () => {
    await world.remove();
    await stranger.remove();
    await ctx.close();
  });

  it('adds a deal (201) that ends at noon', async () => {
    const res = await request(server())
      .post(api('business/deal/add'))
      .set(world.OWNER)
      .send({ unit_id: world.dayUnitId, price: 60 })
      .expect(201);
    expect(res.body.message).toBe('Data created successfully');
    expect(res.body.data).toMatchObject({
      price: '60',
      unit_id: world.dayUnitId,
      user_id: world.ownerId,
    });
    expect(res.body.data.expire_at).toMatch(/ 12:00:00$/);
    dealId = res.body.data.id as string;
  });

  it('refuses a second running deal, a price that is not lower, and a foreign unit', async () => {
    const twice = await request(server())
      .post(api('business/deal/add'))
      .set(world.OWNER)
      .send({ unit_id: world.dayUnitId, price: 50 })
      .expect(400);
    expect(twice.body.message).toBe(
      'you have already added a deal to this unit and the deal has not expired yet.',
    );
    const high = await request(server())
      .post(api('business/deal/add'))
      .set(world.OWNER)
      .send({ unit_id: world.serviceUnitId, price: 100 })
      .expect(400);
    expect(high.body.message).toBe(
      'The deal price must be less than the unit price.',
    );
    const foreign = await request(server())
      .post(api('business/deal/add'))
      .set(STRANGER)
      .send({ unit_id: world.dayUnitId, price: 10 })
      .expect(400);
    expect(foreign.body.message).toBe(
      'cant execute this operation unit not your',
    );
    await request(server()).post(api('business/deal/add')).expect(401);
  });

  it('lists the deals with the unit and its price, always 8 per page', async () => {
    const res = await request(server())
      .get(api('business/deal?per_page=1'))
      .set(world.OWNER)
      .expect(200);
    expect(res.body.data).toMatchObject({ per_page: 8, total: 1 });
    expect(res.body.data.data[0]).toMatchObject({
      id: dealId,
      deal_price: '60',
      unit_name: 'Pricing day unit',
      unit_price: { price: '100', type: 'day' },
    });
  });

  it('lists the units a deal can be added to, with the search filter', async () => {
    const res = await request(server())
      .get(api('business/deal/units?search=service'))
      .set(world.OWNER)
      .expect(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.data[0]).toMatchObject({
      id: world.serviceUnitId,
      latest_deal: null,
      price: { type: 'day' },
    });
    const all = await request(server())
      .get(api('business/deal/units'))
      .set(world.OWNER)
      .expect(200);
    const withDeal = (all.body.data.data as Body[]).find(
      (u) => u.id === world.dayUnitId,
    );
    expect(withDeal?.latest_deal).toMatchObject({ id: dealId });
    expect((all.body.data.data as Body[]).map((u) => u.id)).not.toContain(
      world.hourUnitId,
    );
  });

  it('filters the units by the running deal (status), its number, and sorts them', async () => {
    const units = async (query: string) =>
      (
        (
          await request(server())
            .get(api(`business/deal/units${query}`))
            .set(world.OWNER)
            .expect(200)
        ).body.data.data as Body[]
      ).map((u) => u.id as string);
    expect(await units('?status=active')).toEqual([world.dayUnitId]);
    expect(await units('?status=inactive')).toEqual([world.serviceUnitId]);
    const deal = await ctx.prisma.deal.findUniqueOrThrow({
      where: { id: dealId },
    });
    // Numbers are matched as text (part of the number), like the bookings search.
    expect(await units(`?search=%23${deal.uniqueId ?? ''}`)).toContain(
      world.dayUnitId,
    );
    const unit = await ctx.prisma.unit.findUniqueOrThrow({
      where: { id: world.serviceUnitId },
    });
    expect(await units(`?search=${unit.uniqueId ?? ''}`)).toContain(
      world.serviceUnitId,
    );
    expect(await units('?search=no-such-unit')).toEqual([]);
    // The service unit was created after the day unit.
    expect(await units('')).toEqual([world.serviceUnitId, world.dayUnitId]);
    expect(await units('?sort=oldest')).toEqual([
      world.dayUnitId,
      world.serviceUnitId,
    ]);
    const first = await request(server())
      .get(api('business/deal/units?status=active'))
      .set(world.OWNER)
      .expect(200);
    expect(first.body.data.data[0]).toMatchObject({
      unique_id: expect.any(String),
      latest_deal: { id: dealId, unique_id: deal.uniqueId, status: 'active' },
    });
  });

  it('updates a deal by path id and refuses a missing or foreign id', async () => {
    const res = await request(server())
      .post(api(`business/deal/update/${dealId}`))
      .set(world.OWNER)
      .send({ price: 70, status: 'inactive' })
      .expect(200);
    expect(res.body.message).toBe('Update data successfully');
    expect(res.body.data).toMatchObject({ price: '70', status: 'inactive' });
    const foreign = await request(server())
      .post(api(`business/deal/update/${dealId}`))
      .set(STRANGER)
      .send({ price: 10 })
      .expect(400);
    expect(foreign.body.message).toBe(
      'The attribute does not belong to the authenticated user',
    );
    const missing = await request(server())
      .post(api('business/deal/update'))
      .set(world.OWNER)
      .send({ price: 10 })
      .expect(400);
    expect(missing.body.message).toContain('id');
    const high = await request(server())
      .post(api(`business/deal/update/${dealId}`))
      .set(world.OWNER)
      .send({ price: 100 })
      .expect(400);
    expect(high.body.message).toBe(
      'The deal price must be less than the unit price.',
    );
  });

  it('deletes a deal softly and answers data null', async () => {
    await request(server())
      .delete(api(`business/deal/${dealId}`))
      .set(STRANGER)
      .expect(400);
    const res = await request(server())
      .delete(api(`business/deal/${dealId}`))
      .set(world.OWNER)
      .expect(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Delete data successfully',
      data: null,
    });
    const row = await ctx.prisma.deal.findUniqueOrThrow({
      where: { id: dealId },
    });
    expect(row.deletedAt).not.toBeNull();
    await request(server())
      .delete(api(`business/deal/${dealId}`))
      .set(world.OWNER)
      .expect(400);
  });
});
