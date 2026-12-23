import request from 'supertest';
import {
  privateBusinessFields,
  privateTenantFields,
  privateValues,
} from '../infra/private-fields';
import {
  businessIdOf,
  CatalogApp,
  createActor,
  createFixture,
  createOrdinary,
  removeBusiness,
  startCatalogApp,
  TestActor,
} from './catalog-test-app';

type Fixture = Awaited<ReturnType<typeof createFixture>>;

describe('Public unit search and views (e2e)', () => {
  let ctx: CatalogApp;
  let fx: Fixture;
  let owner: TestActor;
  let ownerId: string;
  let tenant: Awaited<ReturnType<typeof createOrdinary>>;
  let a: string; // day unit, 2 guests, Riyadh box
  let b: string; // hour unit, 4 guests, Jeddah
  let waiting: string; // status wait
  let draft: string; // not complete
  let unaccepted: string; // active, but never accepted by an admin
  let reservationId: string;
  const server = () => ctx.app.getHttpServer();
  const search = (query: Record<string, unknown> = {}) =>
    request(server())
      .get('/api/v1/displayActiveUnits')
      .set('lang', 'en')
      .query({ per_page: 100, category_id: fx.categoryId, ...query });
  const idsOf = (res: request.Response) =>
    (res.body.data.data as { id: string }[]).map((unit) => unit.id).sort();

  beforeAll(async () => {
    ctx = await startCatalogApp();
    fx = await createFixture(ctx.prisma);
    owner = await createActor(ctx.app, 'business');
    ownerId = await businessIdOf(ctx.prisma, owner.headers);
    tenant = await createOrdinary(ctx.app);
    const { prisma } = ctx;

    const riyadh = await prisma.property.create({
      data: {
        userId: ownerId,
        name: 'E2E Riyadh',
        isComplete: true,
        location: { create: { lat: '24.7', lng: '46.7', city: 'Riyadh' } },
      },
    });
    const jeddah = await prisma.property.create({
      data: {
        userId: ownerId,
        name: 'E2E Jeddah',
        isComplete: true,
        location: { create: { lat: '21.5', lng: '39.2', city: 'Jeddah' } },
      },
    });
    const base = {
      status: 'active' as const,
      acceptByAdmin: 'accepted' as const,
      isComplete: true,
      reservationType: 'auto' as const,
      unitCategoryId: fx.categoryId,
    };
    a = (
      await prisma.unit.create({
        data: {
          ...base,
          propertyId: riyadh.id,
          title: 'A',
          unitTypeId: fx.unitTypeId,
          numPersonGuest: 2,
          price: { create: { price: 100, type: 'day' } },
          features: { create: { allFeatureId: fx.featureId } },
          mainInfos: {
            create: {
              unitTypeId: fx.unitTypeId,
              unitMainInfoId: fx.mainInfoId,
              count: 3,
            },
          },
        },
      })
    ).id;
    b = (
      await prisma.unit.create({
        data: {
          ...base,
          propertyId: jeddah.id,
          title: 'B',
          numPersonGuest: 4,
          reservationType: 'request',
          price: { create: { price: 50, type: 'hour' } },
        },
      })
    ).id;
    waiting = (
      await prisma.unit.create({
        data: {
          ...base,
          propertyId: riyadh.id,
          status: 'wait',
          acceptByAdmin: null,
          title: 'W',
        },
      })
    ).id;
    draft = (
      await prisma.unit.create({
        data: { ...base, propertyId: riyadh.id, isComplete: false, title: 'D' },
      })
    ).id;
    // Switched on by its owner before the admin decided (the old updateStatus allowed it).
    unaccepted = (
      await prisma.unit.create({
        data: {
          ...base,
          propertyId: riyadh.id,
          acceptByAdmin: null,
          title: 'U',
          description: 'Not reviewed yet',
          features: { create: { allFeatureId: fx.featureId } },
        },
      })
    ).id;
    const reservation = await prisma.reservation.create({
      data: {
        userId: ownerId,
        propertyId: riyadh.id,
        reservedUnits: {
          create: {
            unitId: a,
            from: new Date('2031-05-02T00:00:00+03:00'),
            to: new Date('2031-05-04T00:00:00+03:00'),
          },
        },
      },
    });
    reservationId = reservation.id;
  });

  afterAll(async () => {
    await ctx.prisma.reservation.delete({ where: { id: reservationId } });
    await tenant.remove();
    await removeBusiness(ctx.prisma, ownerId);
    await fx.remove();
    await ctx.close();
  });

  it('lists only active, complete, accepted units with the old paginator and unit shape', async () => {
    const res = await search().expect(200);
    expect(res.body.message).toBe('Data displayed successfully');
    expect(idsOf(res)).toEqual([a, b].sort());
    expect(res.body.data).toMatchObject({
      current_page: 1,
      per_page: 100,
      total: 2,
    });
    expect(res.body.data.data).toHaveLength(2);
    const unit = (res.body.data.data as { id: string }[]).find(
      (u) => u.id === a,
    ) as Record<string, unknown>;
    expect(unit).toMatchObject({
      title: 'A',
      is_complete: 1,
      status: 'active',
      favorite_status: false,
      price: { price: '100', type: 'day' },
      category: { id: fx.categoryId },
      get_main_infofor_unit: [{ id: fx.mainInfoId, count: 3 }],
      latest_deal: null,
      long_time_prices: [],
      images: [],
      offer: [],
    });
    expect(unit).toHaveProperty('discount_price.price_before_discount', 100);
    expect(unit).toHaveProperty('property.location.city', 'Riyadh');
    expect(unit).not.toHaveProperty('created_at');
    expect(unit).toHaveProperty('main-image', null);
  });

  it('filters by guests, reservation type, rent type, price and sorts by update time', async () => {
    expect(idsOf(await search({ num_person_guest: 4 }).expect(200))).toEqual([
      b,
    ]);
    expect(
      idsOf(await search({ reservation_type: 'auto' }).expect(200)),
    ).toEqual([a]);
    expect(idsOf(await search({ type: 'hour' }).expect(200))).toEqual([b]);
    expect(
      idsOf(await search({ min_price: 60, max_price: 120 }).expect(200)),
    ).toEqual([a]);
    expect(idsOf(await search({ min_price: 60 }).expect(200))).toEqual(
      [a, b].sort(),
    );

    const newestFirst = await search().expect(200);
    const oldestFirst = await search({ asc: 1 }).expect(200);
    expect(newestFirst.body.data.data.map((u: { id: string }) => u.id)).toEqual(
      oldestFirst.body.data.data.map((u: { id: string }) => u.id).reverse(),
    );
  });

  it('filters by city and unit type, and finds nothing for bad ids', async () => {
    expect(idsOf(await search({ city: 'jeddah' }).expect(200))).toEqual([b]);
    expect(idsOf(await search({ city: 'Mecca' }).expect(200))).toEqual([]);
    expect(
      idsOf(await search({ unit_type_id: fx.unitTypeId }).expect(200)),
    ).toEqual([a]);
    expect(
      idsOf(await search({ unit_type_id: 'not-a-uuid' }).expect(200)),
    ).toEqual([]);
  });

  it('filters the owner and admin lists the same way', async () => {
    const mine = await request(server())
      .get('/api/v1/business/unit')
      .set(owner.headers)
      .query({ city: 'Riyadh', unit_type_id: fx.unitTypeId })
      .expect(200);
    expect(idsOf(mine)).toEqual([a]);

    const none = await request(server())
      .get('/api/v1/business/unit')
      .set(owner.headers)
      .query({ city: 'Jeddah', unit_type_id: fx.unitTypeId })
      .expect(200);
    expect(idsOf(none)).toEqual([]);
  });

  it('filters by area, features and main info counts', async () => {
    expect(
      idsOf(
        await search({
          lat_min: 24,
          lat_max: 25,
          lng_min: 46,
          lng_max: 47,
        }).expect(200),
      ),
    ).toEqual([a]);
    expect(
      idsOf(await search({ lat_min: 21, lat_max: 22 }).expect(200)),
    ).toEqual([b]);
    expect(
      idsOf(await search({ 'feature_ids[]': fx.featureId }).expect(200)),
    ).toEqual([a]);
    expect(
      idsOf(await search({ 'feature_ids[]': fx.safetyId }).expect(200)),
    ).toEqual([]);
    const enough = await search({
      'main_info_id[]': fx.mainInfoId,
      'main_info_count[]': 3,
    }).expect(200);
    expect(idsOf(enough)).toEqual([a]);
    const tooMany = await search({
      'main_info_id[]': fx.mainInfoId,
      'main_info_count[]': 4,
    }).expect(200);
    expect(idsOf(tooMany)).toEqual([]);
  });

  it('counts, and excludes reserved periods and breaks the booking window rule', async () => {
    const count = await search({ get_count: 1 }).expect(200);
    expect(count.body.data).toEqual({ count: 2 });

    const free = await search({
      startDate: '2031-06-01',
      endDate: '2031-06-03',
    }).expect(200);
    expect(idsOf(free)).toEqual([a, b].sort());
    const reserved = await search({
      startDate: '2031-05-01',
      endDate: '2031-05-03',
    }).expect(200);
    expect(idsOf(reserved)).toEqual([b]);

    await ctx.prisma.unit.update({
      where: { id: b },
      data: { moreTimeReservation: 1 },
    });
    const tooLong = await search({
      startDate: '2031-06-01',
      endDate: '2031-06-05',
    }).expect(200);
    expect(idsOf(tooLong)).toEqual([a]);

    const hourly = await search({
      startDate: '2031-06-01 10:00:00',
      endDate: '2031-06-01 12:00:00',
    }).expect(200);
    expect(idsOf(hourly)).toEqual([b]);
  });

  it('validates the dates like the old request', async () => {
    const order = await search({
      startDate: '2031-06-05',
      endDate: '2031-06-01',
    }).expect(400);
    expect(order.body.message).toBe(
      'The end date must be a date after start date.',
    );
    const format = await search({ startDate: '01/06/2031' }).expect(400);
    expect(format.body.message).toBe('The start date format is invalid.');
    const type = await search({ type: 'week' }).expect(400);
    expect(type.body.message).toBe('The selected type is invalid.');
  });

  it('shows a unit and counts the view once per tenant', async () => {
    const guest = await request(server())
      .get(`/api/v1/showUnitById/${a}`)
      .expect(200);
    expect(guest.body.data).toMatchObject({
      id: a,
      favorite_status: false,
      review_count: 0,
      average_rating: 0,
      views: 0,
      price: { price: '100' },
      get_main_infofor_unit: [{ id: fx.mainInfoId, count: 3 }],
    });
    expect(guest.body.data.property.user.id).toBe(ownerId);
    expect(guest.body.data.features.map((f: { id: string }) => f.id)).toEqual([
      fx.featureId,
    ]);
    expect(guest.body.data.feature).toHaveLength(1);
    expect(guest.body.data.safetyElements).toEqual([]);

    const first = await request(server())
      .get(`/api/v1/showUnitById/${a}`)
      .set(tenant.headers)
      .expect(200);
    expect(first.body.data.views).toBe(1);
    const again = await request(server())
      .get(`/api/v1/showUnitById/${a}`)
      .set(tenant.headers)
      .expect(200);
    expect(again.body.data.views).toBe(1);
    const lists = await ctx.prisma.favorite.findMany({
      where: { userOrdinaryId: tenant.id },
    });
    expect(lists).toMatchObject([
      { groupName: 'recently viewed', status: true },
    ]);
  });

  it('marks favorites for a logged-in tenant', async () => {
    const list = await ctx.prisma.favorite.create({
      data: {
        userOrdinaryId: tenant.id,
        groupName: 'Trips',
        units: { create: { unitId: a } },
      },
    });
    const res = await search().set(tenant.headers).expect(200);
    const flags = Object.fromEntries(
      (res.body.data.data as { id: string; favorite_status: boolean }[]).map(
        (u) => [u.id, u.favorite_status],
      ),
    );
    expect(flags).toEqual({ [a]: true, [b]: false });
    await ctx.prisma.favorite.delete({ where: { id: list.id } });
  });

  it('refuses units that are not public', async () => {
    const wait = await request(server())
      .get(`/api/v1/showUnitById/${draft}`)
      .set('lang', 'en')
      .expect(400);
    expect(wait.body.message).toBe('The unit is not found.');
    const missing = await request(server())
      .get('/api/v1/showUnitById/9d2e313c-0000-4000-8000-000000000000')
      .set('lang', 'en')
      .expect(400);
    expect(missing.body.message).toBe('The selected id is invalid.');
    expect(waiting).toBeDefined();
  });

  it('serves the custom description, translated features and the price distribution', async () => {
    await ctx.prisma.unit.update({
      where: { id: a },
      data: { description: 'Nice flat' },
    });
    const custom = await request(server())
      .get(`/api/v1/getUnitCustom/${a}`)
      .expect(200);
    expect(custom.body.data).toEqual({ description: 'Nice flat' });

    const translated = await request(server())
      .get(`/api/v1/getOneUnitWithRelationsTrans/${a}`)
      .expect(200);
    expect(
      translated.body.data.feature.map((f: { id: string }) => f.id),
    ).toEqual([fx.featureId]);
    await request(server())
      .get(
        '/api/v1/getOneUnitWithRelationsTrans/9d2e313c-0000-4000-8000-000000000000',
      )
      .expect(500);

    const distribution = await request(server())
      .get('/api/v1/public/common/getUnitsDistributionWithFilters')
      .query({ num_points: 4 })
      .expect(200);
    expect(distribution.body.data).toMatchObject({ num_points: '4' });
    expect(distribution.body.data.ranges).toHaveLength(4);
    expect(distribution.body.data.min).toBeLessThanOrEqual(50);
    expect(distribution.body.data.max).toBeGreaterThanOrEqual(100);
  });

  it('keeps units an admin has not accepted out of every public route', async () => {
    const listed = idsOf(await search().expect(200));
    expect(listed).not.toContain(unaccepted);
    expect(listed).not.toContain(waiting);
    expect((await search({ get_count: 1 }).expect(200)).body.data.count).toBe(
      2,
    );

    for (const id of [unaccepted, waiting]) {
      const detail = await request(server())
        .get(`/api/v1/showUnitById/${id}`)
        .set('lang', 'en')
        .expect(400);
      expect(detail.body.message).toBe('The unit is not found.');
    }
    const custom = await request(server())
      .get(`/api/v1/getUnitCustom/${unaccepted}`)
      .expect(200);
    expect(custom.body.data).toEqual({ description: null });
    await request(server())
      .get(`/api/v1/getOneUnitWithRelationsTrans/${unaccepted}`)
      .expect(500);

    const publicList = await request(server())
      .get(`/api/v1/property/${ownerId}`)
      .query({ per_page: 10 })
      .expect(200);
    const publicUnits = (
      publicList.body.data.data as { units: { id: string }[] }[]
    ).flatMap((property) => property.units.map((unit) => unit.id));
    expect(publicUnits.sort()).toEqual([a, b].sort());

    // The owner still sees and opens them.
    const own = await request(server())
      .get('/api/v1/business/property')
      .query({ per_page: 10 })
      .set(owner.headers)
      .expect(200);
    const ownUnits = (
      own.body.data.data as { units: { id: string }[] }[]
    ).flatMap((property) => property.units.map((unit) => unit.id));
    expect(ownUnits).toEqual(expect.arrayContaining([unaccepted, waiting]));
    await request(server())
      .get(`/api/v1/business/unit/show/${unaccepted}`)
      .set(owner.headers)
      .expect(200);
  });

  it('shows the owner and reviewers on the unit page without private data; owner and admin still see the owner', async () => {
    const { prisma } = ctx;
    const ownerSecret = privateBusinessFields();
    const ownerRow = await prisma.user.update({
      where: { id: ownerId },
      data: ownerSecret,
    });
    const reviewerSecret = privateTenantFields();
    const reviewer = await prisma.userOrdinary.create({
      data: { username: 'Public Reviewer', ...reviewerSecret },
    });
    await prisma.businessReview.create({
      data: {
        userId: ownerId,
        userOrdinaryId: reviewer.id,
        rating: '4.0',
        reason: 'Clean',
      },
    });
    await prisma.termsConditionsUser.create({
      data: { userId: ownerId, insurance: true, insuranceValue: 100 },
    });
    const admin = await createActor(ctx.app, 'admin');
    try {
      const res = await request(server())
        .get(`/api/v1/showUnitById/${a}`)
        .expect(200);
      const user = res.body.data.property.user as Record<string, unknown>;
      expect(user).toMatchObject({
        id: ownerId,
        username: 'Infra Test',
        phone: null,
        email: null,
        identity_residence: null,
        identity_type: null,
        tax_number: null,
        commercial_registration_no: null,
        national_address_country: null,
        national_address_neighborhood: null,
        national_address_street: null,
        national_address_postal_code: null,
        national_address_building_num: null,
        national_address_sub_number: null,
      });
      expect(user).toHaveProperty('created_at');
      expect(user).toHaveProperty('terms_conditions_user.insurance', 1);
      // Raw relation rows (with the reviewers' whole accounts) are not sent.
      expect(user).not.toHaveProperty('business_reviews');
      expect(user).not.toHaveProperty('terms_conditions');
      expect(res.body.data.review_count).toBe(1);

      const reviewers = [
        (user.reviews as { user_ordinary: Record<string, unknown> }[])[0]
          .user_ordinary,
        (
          res.body.data.user_reviews as {
            userOrdinary: Record<string, unknown>;
          }[]
        )[0].userOrdinary,
      ];
      for (const shown of reviewers) {
        expect(shown).toMatchObject({
          id: reviewer.id,
          username: 'Public Reviewer',
          full_address: null,
          date_of_birth: null,
          national_address_street: null,
          national_address_postal_code: null,
        });
        for (const key of [
          'email',
          'phone',
          'password',
          'identity_residence',
        ]) {
          expect(shown).not.toHaveProperty(key);
        }
      }

      const text = JSON.stringify(res.body);
      for (const value of [
        ownerRow.phone,
        ...privateValues(ownerSecret),
        ...privateValues(reviewerSecret),
      ]) {
        expect(text).not.toContain(value);
      }

      for (const [path, headers] of [
        [`/api/v1/business/unit/show/${a}`, owner.headers],
        [`/api/v1/admin/unit/show/${a}`, admin.headers],
      ] as const) {
        const full = await request(server()).get(path).set(headers).expect(200);
        expect(full.body.data.property.user).toMatchObject({
          id: ownerId,
          phone: ownerRow.phone,
          email: ownerSecret.email,
          identity_residence: ownerSecret.identityResidence,
          tax_number: ownerSecret.taxNumber,
          commercial_registration_no: ownerSecret.commercialRegistrationNo,
          national_address_street: ownerSecret.nationalAddressStreet,
        });
      }
    } finally {
      await admin.remove();
      await prisma.termsConditionsUser.deleteMany({
        where: { userId: ownerId },
      });
      await prisma.userOrdinary.delete({ where: { id: reviewer.id } });
    }
  });
});
