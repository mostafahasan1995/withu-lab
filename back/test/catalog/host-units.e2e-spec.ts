import request from 'supertest';
import {
  privateBusinessFields,
  privateTenantFields,
  privateValues,
} from '../infra/private-fields';
import {
  CatalogApp,
  createActor,
  createFixture,
  removeBusiness,
  startCatalogApp,
  TestActor,
} from './catalog-test-app';

type Fixture = Awaited<ReturnType<typeof createFixture>>;

/** The public host profile of the web site: GET profile/:id and the host's units of displayActiveUnits. */
describe('Public host profile and its units (e2e)', () => {
  let ctx: CatalogApp;
  let fx: Fixture;
  let host: TestActor;
  let other: TestActor;
  const hostSecret = privateBusinessFields();
  const reviewerSecrets = [privateTenantFields(), privateTenantFields()];
  const reviewerIds: string[] = [];
  let sea: string; // accepted, active: "Sea View Chalet"
  let garden: string; // accepted, active: "Garden Villa"
  let seaside: string; // accepted, active: "seaside apartment"
  let otherUnit: string; // another host's accepted, active unit
  const server = () => ctx.app.getHttpServer();
  const units = (query: Record<string, unknown> = {}) =>
    request(server())
      .get('/api/v1/displayActiveUnits')
      .set('lang', 'en')
      .query({ per_page: 100, ...query });
  const idsOf = (res: request.Response) =>
    (res.body.data.data as { id: string }[]).map((unit) => unit.id).sort();

  beforeAll(async () => {
    ctx = await startCatalogApp();
    fx = await createFixture(ctx.prisma);
    host = await createActor(ctx.app, 'business');
    other = await createActor(ctx.app, 'business');
    const { prisma } = ctx;
    await prisma.user.update({
      where: { id: host.id },
      data: { ...hostSecret, username: 'Host Profile', about: 'Since 2015' },
    });

    const propertyOf = async (userId: string, name: string) =>
      (
        await prisma.property.create({
          data: {
            userId,
            name,
            isComplete: true,
            location: {
              create: {
                lat: '24.7',
                lng: '46.7',
                city: 'Riyadh',
                neighborhood: 'Olaya',
              },
            },
          },
        })
      ).id;
    const hostProperty = await propertyOf(host.id, 'E2E host');
    const otherProperty = await propertyOf(other.id, 'E2E other host');
    const unit = async (data: Record<string, unknown>) =>
      (
        await prisma.unit.create({
          data: {
            status: 'active',
            acceptByAdmin: 'accepted',
            isComplete: true,
            reservationType: 'auto',
            unitCategoryId: fx.categoryId,
            propertyId: hostProperty,
            price: { create: { price: 150, type: 'day' } },
            ...data,
          },
        })
      ).id;
    sea = await unit({ title: 'Sea View Chalet' });
    garden = await unit({ title: 'Garden Villa' });
    seaside = await unit({ title: 'seaside apartment' });
    // Not public: switched on before an admin accepted it, and switched off by the host.
    await unit({ title: 'Sea unaccepted', acceptByAdmin: null });
    await unit({ title: 'Sea inactive', status: 'inactive' });
    otherUnit = await unit({ title: 'Sea other', propertyId: otherProperty });

    // Reviews about the host, the newer one second.
    const reviewers = await Promise.all(
      reviewerSecrets.map((secret, i) =>
        prisma.userOrdinary.create({
          data: { username: `Host Reviewer ${i + 1}`, ...secret },
        }),
      ),
    );
    reviewerIds.push(...reviewers.map((reviewer) => reviewer.id));
    await prisma.businessReview.create({
      data: {
        userId: host.id,
        userOrdinaryId: reviewerIds[0],
        rating: '3.0',
        reason: 'Older review',
        createdAt: new Date('2026-11-01T10:00:00Z'),
      },
    });
    await prisma.businessReview.create({
      data: {
        userId: host.id,
        userOrdinaryId: reviewerIds[1],
        rating: '4.5',
        reason: 'Newer review',
        createdAt: new Date('2026-12-08T10:00:00Z'),
      },
    });
  });

  afterAll(async () => {
    await ctx.prisma.businessReview.deleteMany({ where: { userId: host.id } });
    await ctx.prisma.userOrdinary.deleteMany({
      where: { id: { in: reviewerIds } },
    });
    await removeBusiness(ctx.prisma, host.id);
    await removeBusiness(ctx.prisma, other.id);
    await fx.remove();
    await ctx.close();
  });

  it("lists only the host's accepted, active units with owner_id", async () => {
    const res = await units({ owner_id: host.id }).expect(200);

    expect(idsOf(res)).toEqual([sea, garden, seaside].sort());
    expect(res.body.data.total).toBe(3);
    expect(idsOf(await units({ owner_id: other.id }).expect(200))).toEqual([
      otherUnit,
    ]);
    // Without owner_id the search still lists both hosts (no change for the apps).
    const all = idsOf(await units({ category_id: fx.categoryId }).expect(200));
    expect(all).toEqual([sea, garden, seaside, otherUnit].sort());
  });

  it('searches the title (part of it, case ignored) and pages the result', async () => {
    expect(
      idsOf(await units({ owner_id: host.id, search: 'SEA' }).expect(200)),
    ).toEqual([sea, seaside].sort());
    expect(
      idsOf(await units({ owner_id: host.id, search: ' villa ' }).expect(200)),
    ).toEqual([garden]);
    expect(
      idsOf(await units({ owner_id: host.id, search: 'nothing' }).expect(200)),
    ).toEqual([]);

    const first = await units({ owner_id: host.id, per_page: 2 }).expect(200);
    const second = await units({
      owner_id: host.id,
      per_page: 2,
      page: 2,
    }).expect(200);
    expect(first.body.data).toMatchObject({
      current_page: 1,
      last_page: 2,
      per_page: 2,
      total: 3,
    });
    expect(second.body.data).toMatchObject({ current_page: 2, total: 3 });
    expect([...idsOf(first), ...idsOf(second)].sort()).toEqual(
      [sea, garden, seaside].sort(),
    );
  });

  it('finds nothing for an owner id that is not a UUID', async () => {
    const res = await units({ owner_id: 'not-a-uuid' }).expect(200);
    expect(res.body.data.data).toEqual([]);
  });

  it('the profile: rating and count of the reviews, newest first, the about text', async () => {
    const res = await request(server())
      .get(`/api/v1/profile/${host.id}`)
      .expect(200);

    expect(res.body.data).toMatchObject({
      review_count: 2,
      average_rating: 3.75,
    });
    expect(res.body.data.user).toMatchObject({
      id: host.id,
      username: 'Host Profile',
      about: 'Since 2015',
      response_rate: null,
      response_time: null,
    });
    const reviews = res.body.data.user.reviews as {
      reason: string;
      user_ordinary: Record<string, unknown>;
    }[];
    expect(reviews.map((review) => review.reason)).toEqual([
      'Newer review',
      'Older review',
    ]);
    expect(reviews[0].user_ordinary).toEqual({
      id: reviewerIds[1],
      username: 'Host Reviewer 2',
      company_name: null,
      image: null,
    });
  });

  it('the profile and the units answers carry no private field of the host or the reviewers', async () => {
    const stored = await ctx.prisma.user.findUniqueOrThrow({
      where: { id: host.id },
    });
    const secrets = [
      stored.phone,
      ...privateValues(hostSecret),
      ...reviewerSecrets.flatMap(privateValues),
    ];
    const answers = [
      await request(server()).get(`/api/v1/profile/${host.id}`).expect(200),
      await units({ owner_id: host.id }).expect(200),
      await units({ owner_id: host.id, search: 'sea' }).expect(200),
    ];
    for (const res of answers) {
      const text = JSON.stringify(res.body);
      for (const value of secrets) {
        expect(text).not.toContain(value);
      }
    }
    expect(answers[0].body.data.user).toMatchObject({
      email: null,
      identity_residence: null,
      tax_number: null,
      commercial_registration_no: null,
      national_address_street: null,
    });
    expect(answers[0].body.data.user).not.toHaveProperty('phone');
  });

  it('a deactivated host: the profile is 404 and the units are gone', async () => {
    await ctx.prisma.user.update({
      where: { id: other.id },
      data: { deletedAt: new Date() },
    });
    await request(server())
      .get(`/api/v1/profile/${other.id}`)
      .expect(404)
      .expect((res) => expect(res.body.data).toEqual({ user: null }));
    expect(
      (await units({ owner_id: other.id }).expect(200)).body.data.data,
    ).toEqual([]);
  });
});
