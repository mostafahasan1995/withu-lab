import request from 'supertest';
import {
  businessIdOf,
  CatalogApp,
  createActor,
  createFixture,
  pngFile,
  removeBusiness,
  startCatalogApp,
  TestActor,
} from './catalog-test-app';

type Fixture = Awaited<ReturnType<typeof createFixture>>;

describe('Unit management routes (e2e)', () => {
  let ctx: CatalogApp;
  let fx: Fixture;
  let admin: TestActor;
  let owner: TestActor;
  let stranger: TestActor;
  let ownerId: string;
  let strangerId: string;
  let OWNER: Record<string, string>;
  let STRANGER: Record<string, string>;
  let ADMIN: Record<string, string>;
  let propertyId: string;
  let unitId: string;
  const server = () => ctx.app.getHttpServer();
  const business = (path: string) => `/api/v1/business/unit/${path}`;

  beforeAll(async () => {
    ctx = await startCatalogApp();
    fx = await createFixture(ctx.prisma);
    admin = await createActor(ctx.app, 'admin');
    owner = await createActor(ctx.app, 'business');
    stranger = await createActor(ctx.app, 'business');
    ownerId = await businessIdOf(ctx.prisma, owner.headers);
    strangerId = await businessIdOf(ctx.prisma, stranger.headers);
    OWNER = { ...owner.headers, lang: 'en' };
    STRANGER = { ...stranger.headers, lang: 'en' };
    ADMIN = { ...admin.headers, lang: 'en' };

    const property = await ctx.prisma.property.create({
      data: { userId: ownerId, name: 'E2E mgmt', isComplete: true },
    });
    propertyId = property.id;
    const unit = await ctx.prisma.unit.create({
      data: {
        propertyId,
        title: 'E2E unit',
        status: 'active',
        isComplete: true,
        reservationType: 'auto',
        unitCategoryId: fx.categoryId,
        price: { create: { price: 100, type: 'day' } },
      },
    });
    unitId = unit.id;
  });

  afterAll(async () => {
    await removeBusiness(ctx.prisma, ownerId);
    await removeBusiness(ctx.prisma, strangerId);
    await admin.remove();
    await fx.remove();
    await ctx.close();
  });

  it('updates the unit columns, for the owner and the admin, not for others', async () => {
    const res = await request(server())
      .put(business(`update/${unitId}`))
      .set(OWNER)
      .send({
        title: 'Renamed',
        num_person_guest: 3,
        deposit: 50,
        type_hosting_id: fx.typeHostingId,
        access_time: '14:00',
        status: 'inactive',
        views: 99,
      })
      .expect(200);
    expect(res.body.message).toBe('Update data successfully');
    expect(res.body.data).toMatchObject({
      title: 'Renamed',
      num_person_guest: 3,
      deposit: '50',
      access_time: '14:00:00',
      status: 'active',
      views: 0,
    });

    const refused = await request(server())
      .put(business(`update/${unitId}`))
      .set(STRANGER)
      .send({ title: 'Stolen' })
      .expect(400);
    expect(refused.body.message).toBe(
      'cant execute this operation unit not your',
    );
    await request(server())
      .put(`/api/v1/admin/unit/update/${unitId}`)
      .set(ADMIN)
      .send({ title: 'By admin' })
      .expect(200);
    const invalid = await request(server())
      .put(business(`update/${unitId}`))
      .set(OWNER)
      .send({ reservation_type: 'other' })
      .expect(400);
    expect(invalid.body.message).toBe(
      'The selected reservation type is invalid.',
    );
  });

  it('changes category, type with main info and features', async () => {
    const category = await request(server())
      .put(business(`updateCategory/${unitId}`))
      .set(OWNER)
      .send({ unit_category_id: fx.categoryId })
      .expect(200);
    expect(category.body.data.unit_category_id).toBe(fx.categoryId);

    const type = await request(server())
      .put(business(`updateTypewithMainInfo/${unitId}`))
      .set(OWNER)
      .send({
        unit_type_id: fx.unitTypeId,
        mainInfo: [{ id: fx.mainInfoId, count: 2 }],
        num_person_guest: 5,
      })
      .expect(200);
    expect(type.body.data.mainInfo).toMatchObject({
      unit_main_info_id: fx.mainInfoId,
      count: 2,
    });
    expect(type.body.data.unit.num_person_guest).toBe(5);

    // Nothing changed means an empty array, which the old API answered with 404.
    await request(server())
      .put(business(`updateTypewithMainInfo/${unitId}`))
      .set(OWNER)
      .send({ unit_type_id: fx.unitTypeId })
      .expect(404);
    expect(
      await ctx.prisma.unitMainInfoPivot.count({ where: { unitId } }),
    ).toBe(0);

    const features = await request(server())
      .put(business(`updateFeatures/${unitId}`))
      .set(OWNER)
      .send({ features: [fx.featureId] })
      .expect(200);
    expect(features.body.data).toHaveLength(1);
    await request(server())
      .put(business(`updateFeatures/${unitId}`))
      .set(OWNER)
      .send({ features: [] })
      .expect(404);
    await request(server())
      .put(business(`updateFeatures/${unitId}`))
      .set(OWNER)
      .send({})
      .expect(404);
    const unknown = await request(server())
      .put(business(`updateFeatures/${unitId}`))
      .set(OWNER)
      .send({ features: ['9d2e313c-0000-4000-8000-000000000000'] })
      .expect(400);
    expect(unknown.body.message).toBe('The selected features.0 is invalid.');
  });

  it('replaces exceptions, services and main items', async () => {
    const rules = await request(server())
      .put(business(`updateExceptions/${unitId}`))
      .set(OWNER)
      .send({ exceptions: [fx.exceptionId] })
      .expect(200);
    expect(rules.body.data[0].exception_id).toBe(fx.exceptionId);
    await request(server())
      .put(business(`updateExceptions/${unitId}`))
      .set(OWNER)
      .send({})
      .expect(404);
    expect(
      await ctx.prisma.exceptionUnitPivot.count({ where: { unitId } }),
    ).toBe(0);

    for (const name of ['Cleaning', 'Breakfast']) {
      const services = await request(server())
        .put(business(`updateServices/${unitId}`))
        .set(OWNER)
        .send({ services: [{ name, ide: 1, price: 30, required: true }] })
        .expect(200);
      expect(services.body.data).toHaveLength(1);
      expect(services.body.data[0]).toMatchObject({
        name,
        price: 30,
        required: 1,
        user_id: ownerId,
      });
    }

    const items = await request(server())
      .put(business(`updateMainItems/${unitId}`))
      .set(OWNER)
      .send({ mainItems: [fx.mainDescriptionId] })
      .expect(200);
    expect(items.body.data.unit_main_description_id).toBe(fx.mainDescriptionId);
    const cleared = await request(server())
      .put(business(`updateMainItems/${unitId}`))
      .set(OWNER)
      .send({})
      .expect(200);
    expect(cleared.body.data.id).toBe(unitId);
  });

  it('manages images and video of the unit', async () => {
    const image = pngFile('a.png');
    const res = await request(server())
      .put(business(`updateImages/${unitId}`))
      .set(OWNER)
      .attach('main-image', image.buffer, image.options)
      .attach('newImages[]', image.buffer, image.options)
      .attach('newImages[]', image.buffer, {
        filename: 'b.png',
        contentType: 'image/png',
      })
      .attach('new_video', Buffer.from('video'), {
        filename: 'clip.mp4',
        contentType: 'video/mp4',
      })
      .expect(200);
    expect(res.body.data['main-image']).toMatch(
      /^images\/PropertySection\/Unit\//,
    );
    const images = await ctx.prisma.image.findMany({
      where: { imageableId: unitId },
    });
    expect(images).toHaveLength(2);
    expect(
      images.every((row) =>
        row.video?.startsWith('images/PropertySection/Unit/videos/'),
      ),
    ).toBe(true);

    await request(server())
      .put(business(`updateImages/${unitId}`))
      .set(OWNER)
      .send({ deleted_images: [images[0].id] })
      .expect(200);
    expect(
      await ctx.prisma.image.count({ where: { imageableId: unitId } }),
    ).toBe(1);

    const media = await request(server())
      .post(business(`addMedia/${unitId}`))
      .set(OWNER)
      .send({
        video: 'temp/video.mp4',
        'main-image': 'temp/main.webp',
        images: ['temp/one.webp'],
      })
      .expect(200);
    expect(media.body).toEqual({ success: true, message: 'ok', data: true });
    expect(
      await ctx.prisma.image.count({ where: { imageableId: unitId } }),
    ).toBe(2);
    await request(server())
      .post(business(`addMedia/${unitId}`))
      .set(STRANGER)
      .send({})
      .expect(400);
  });

  it('changes status, reservation status, timing and long-stay prices', async () => {
    const status = await request(server())
      .put(business(`updateStatus/${unitId}`))
      .set(OWNER)
      .send({ status: 'inactive' })
      .expect(200);
    expect(status.body.data).toBe(true);
    await request(server())
      .put(business(`updateStatus/${unitId}`))
      .set(OWNER)
      .send({ status: 'wait' })
      .expect(400);

    const reservation = await request(server())
      .put(business(`updateReservationStatus/${unitId}`))
      .set(OWNER)
      .send({ reservation_status: 'maintenance' })
      .expect(200);
    expect(reservation.body.data.reservation_status).toBe('maintenance');
    await ctx.prisma.unit.update({
      where: { id: unitId },
      data: { reservationStatus: 'busy' },
    });
    const busy = await request(server())
      .put(business(`updateReservationStatus/${unitId}`))
      .set(OWNER)
      .send({ reservation_status: 'available' })
      .expect(500);
    expect(busy.body.message).toBe('Some problem please try again');
    await ctx.prisma.unit.update({
      where: { id: unitId },
      data: { reservationStatus: 'available' },
    });

    const timing = await request(server())
      .put(business(`updateTimingData/${unitId}`))
      .set(OWNER)
      .send({
        availability_window: '6',
        less_time_reservation: 1,
        more_time_reservation: 10,
      })
      .expect(200);
    expect(timing.body.data).toMatchObject({
      availability_window: '6',
      less_time_reservation: 1,
      more_time_reservation: 10,
    });

    const longPrice = (body: object) =>
      request(server())
        .put(business(`updateLongPriceUnit/${unitId}`))
        .set(OWNER)
        .send({ long_price_id: fx.longPriceId, ...body });
    expect(
      (await longPrice({ price: 15 }).expect(200)).body.data,
    ).toMatchObject({ price: '15', unit_id: unitId });
    expect((await longPrice({ price: 20 }).expect(200)).body.data).toBeNull();
    expect((await longPrice({ updated_price: 25 }).expect(200)).body.data).toBe(
      1,
    );
    const invalid = await longPrice({ price: 101 }).expect(400);
    expect(invalid.body.message).toBe('The price must be between 1 and 100.');
    expect(
      (await longPrice({ deleted_price: true }).expect(200)).body.data,
    ).toBe(1);
    expect(
      await ctx.prisma.longPriceUnitPivot.count({ where: { unitId } }),
    ).toBe(0);
  });

  it('lets the owner turn a unit on only after an admin accepted it', async () => {
    const setStatus = (status: string, headers = OWNER) =>
      request(server())
        .put(business(`updateStatus/${unitId}`))
        .set(headers)
        .send({ status });
    const statusInDb = async () =>
      (await ctx.prisma.unit.findUniqueOrThrow({ where: { id: unitId } }))
        .status;
    // Never reviewed (a unit the old route let its owner switch on), now off.
    await ctx.prisma.unit.update({
      where: { id: unitId },
      data: { status: 'inactive', acceptByAdmin: null },
    });

    const refused = await setStatus('active').expect(422);
    expect(refused.body).toEqual({
      success: false,
      message:
        'The unit can be activated only after the administration approves it.',
    });
    const arabic = await setStatus('active', {
      ...owner.headers,
      lang: 'ar',
    }).expect(422);
    expect(arabic.body.message).toBe(
      'لا يمكن تفعيل الوحدة قبل موافقة الإدارة عليها.',
    );
    expect(await statusInDb()).toBe('inactive');

    // Refused by the admin: still not.
    await ctx.prisma.unit.update({
      where: { id: unitId },
      data: { status: 'refuse', acceptByAdmin: 'refused' },
    });
    await setStatus('active').expect(422);
    expect(await statusInDb()).toBe('refuse');
    // Another owner gets the ownership error first, as before.
    await setStatus('active', STRANGER).expect(400);

    // Accepted: the owner switches it off and on again.
    await request(server())
      .put(`/api/v1/admin/unit/acceptUnit/${unitId}`)
      .set(ADMIN)
      .send({ status: 'accepted', message: 'ok' })
      .expect(200);
    expect((await setStatus('inactive').expect(200)).body.data).toBe(true);
    expect(await statusInDb()).toBe('inactive');
    expect((await setStatus('active').expect(200)).body.data).toBe(true);
    expect(await statusInDb()).toBe('active');

    // The admin can switch on any unit.
    await ctx.prisma.unit.update({
      where: { id: unitId },
      data: { status: 'inactive', acceptByAdmin: null },
    });
    const byAdmin = await request(server())
      .put(`/api/v1/admin/unit/updateStatus/${unitId}`)
      .set(ADMIN)
      .send({ status: 'active' })
      .expect(200);
    expect(byAdmin.body.data).toBe(true);
    expect(await statusInDb()).toBe('active');

    // The next test expects the unit switched off.
    await ctx.prisma.unit.update({
      where: { id: unitId },
      data: { status: 'inactive' },
    });
  });

  it('serves the owner lookups and the extra details with the calendar', async () => {
    await ctx.prisma.blockedDate.create({
      data: { unitId, blockedDate: new Date('2030-01-05T00:00:00Z') },
    });
    const details = await request(server())
      .get(business(`showUnitByIdWithExtraDetails/${unitId}`))
      .set(OWNER)
      .expect(200);
    expect(details.body.data.calender).toEqual([
      { day: '2030-01-05', hours: [], is_blocked: true, reservation_ids: [] },
    ]);
    expect(details.body.data.price.price).toBe('100');
    await request(server())
      .get(business(`showUnitByIdWithExtraDetails/${unitId}`))
      .set(STRANGER)
      .expect(404);

    const config = await request(server())
      .get(business('configUnitsForOwner'))
      .set(OWNER)
      .expect(200);
    expect(config.body.data.per_page).toBe(15);
    expect(config.body.data.data[0]).toMatchObject({ id: unitId });
    const names = await request(server())
      .get(business('Names'))
      .set(OWNER)
      .expect(200);
    expect(names.body.data.total).toBe(0); // the unit is inactive now
    const prices = await request(server())
      .get(business('allLongPrices'))
      .set(OWNER)
      .expect(200);
    expect(prices.body.data.map((row: { id: string }) => row.id)).toContain(
      fx.longPriceId,
    );

    const mine = await request(server())
      .get('/api/v1/business/unit')
      .query({ num_person_guest: 5 })
      .set(OWNER)
      .expect(200);
    expect(mine.body.data.total).toBe(0); // inactive units are not listed
    await ctx.prisma.unit.update({
      where: { id: unitId },
      data: { status: 'active' },
    });
    const listed = await request(server())
      .get('/api/v1/business/unit')
      .query({ num_person_guest: 5 })
      .set(OWNER)
      .expect(200);
    expect(listed.body.data.data.map((u: { id: string }) => u.id)).toEqual([
      unitId,
    ]);
    expect(listed.body.data.data[0].property).toMatchObject({
      id: propertyId,
      location: null,
    });
  });

  it('deletes a unit for its owner or an admin only', async () => {
    await request(server()).delete(business(unitId)).set(STRANGER).expect(404);
    const res = await request(server())
      .delete(business(unitId))
      .set(OWNER)
      .expect(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Data deleted successfully',
      data: true,
    });
    expect(
      (await ctx.prisma.unit.findUniqueOrThrow({ where: { id: unitId } }))
        .deletedAt,
    ).not.toBeNull();
    expect(
      await ctx.prisma.image.count({ where: { imageableId: unitId } }),
    ).toBe(0);
    await request(server()).delete(business(unitId)).set(OWNER).expect(404);
    await request(server())
      .delete(`/api/v1/admin/unit/${unitId}`)
      .set(ADMIN)
      .expect(404);
  });
});
