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

describe('Add-property wizard and approval (e2e)', () => {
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
  });

  afterAll(async () => {
    await removeBusiness(ctx.prisma, ownerId);
    await removeBusiness(ctx.prisma, strangerId);
    await admin.remove();
    await fx.remove();
    await ctx.close();
  });

  it('needs a business token', async () => {
    await request(server())
      .post('/api/v1/business/property/add')
      .send({})
      .expect(401);
    await request(server())
      .post('/api/v1/business/property/add')
      .set(ADMIN)
      .send({})
      .expect(401);
  });

  describe('step rules (addUnitRequest)', () => {
    const post = (body: object) =>
      request(server())
        .post('/api/v1/business/property/add')
        .set(OWNER)
        .send(body);

    it('requires num_step between 1 and 20', async () => {
      const missing = await post({ nameProperty: 'x' }).expect(400);
      expect(missing.body.message).toBe('The num step field is required.');
      for (const num_step of [0, 21]) {
        const res = await post({ num_step }).expect(400);
        expect(res.body.message).toBe('The num step must be between 1 and 20.');
      }
    });

    it('checks every rule and joins the first message of each field', async () => {
      const res = await post({
        num_step: 1,
        reservation_type: 'sometimes',
        price: 'abc',
        type: 'week',
        is_complete_unit: 0,
        access_time: '25:00',
      }).expect(400);
      expect(res.body.message.split(' \n ')).toEqual([
        'The selected reservation type is invalid.',
        'The price must be an integer.',
        'The selected type is invalid.',
        'The selected is complete unit is invalid.',
        'The access time does not match the format H:i.',
      ]);
    });

    it("checks that referenced rows exist and that services are the caller's", async () => {
      const unknown = '9d2e313c-0000-4000-8000-000000000000';
      const res = await post({
        num_step: 1,
        unit_type_id: unknown,
        features: [unknown],
        mainInfo: [{ id: unknown, count: 1 }],
      }).expect(400);
      expect(res.body.message).toBe(
        'The selected unit type id is invalid. \n The selected features.0 is invalid. \n The selected main info.0.id is invalid.',
      );
    });
  });

  it('creates the property and its draft unit in step 1', async () => {
    ctx.queue.jobs.length = 0;
    const image = pngFile('main.png');
    const res = await request(server())
      .post('/api/v1/business/property/add')
      .set(OWNER)
      .field('nameProperty', 'E2E tower')
      .field('descriptionProperty', 'A property')
      .field('location[lat]', '24.7136')
      .field('location[lng]', '46.6753')
      .field('location[city]', 'Riyadh')
      .field('nameUnit', 'E2E flat')
      .field('descriptionUnit', 'A flat')
      .field('num_step', '1')
      .field('reservation_type', 'request')
      .field('unit_category_id', fx.categoryId)
      .field('type_hosting_id', fx.typeHostingId)
      .attach('main-image', image.buffer, image.options)
      .attach('images[]', image.buffer, image.options)
      .attach('images[]', image.buffer, {
        filename: 'second.png',
        contentType: 'image/png',
      })
      .expect(201);

    expect(res.body.message).toBe('Data created successfully');
    propertyId = res.body.data.property.id as string;
    unitId = res.body.data.unit_id as string;
    expect(res.body.data.property).toMatchObject({
      name: 'E2E tower',
      user_id: ownerId,
      is_complete: 0,
      translated_data: null,
    });

    const unit = await ctx.prisma.unit.findUniqueOrThrow({
      where: { id: unitId },
    });
    expect(unit).toMatchObject({
      numStep: 1,
      isComplete: false,
      status: 'wait',
      reservationType: 'request',
      title: 'E2E flat',
      description: 'A flat',
      propertyId,
    });
    expect(unit.mainImage).toMatch(/^images\/PropertySection\/Unit\//);
    expect(unit.ratingDetails).toMatchObject({
      total_reviewers: 0,
      current_badge_code: 0,
    });
    const location = await ctx.prisma.propertyLocation.findUniqueOrThrow({
      where: { propertyId },
    });
    expect(location).toMatchObject({ city: 'Riyadh', lat: '24.7136' });
    expect(
      await ctx.prisma.image.count({ where: { imageableId: unitId } }),
    ).toBe(2);

    // The old observers translated the unit, the property and its location.
    expect(ctx.queue.jobs.map((job) => job.data)).toEqual(
      expect.arrayContaining([
        { key: 'Properties', id: propertyId },
        { key: 'PropertyLocations', id: location.id },
        { key: 'Units', id: unitId },
      ]),
    );
  });

  it("does not add a unit to another owner's property", async () => {
    const before = await ctx.prisma.unit.count({ where: { propertyId } });
    const res = await request(server())
      .post('/api/v1/business/property/add')
      .set(STRANGER)
      .send({ num_step: 1, property_id: propertyId, nameUnit: 'Intruder' })
      .expect(400);
    expect(res.body.message).toBe(
      'The selected record does not belong to the authenticated user.',
    );
    expect(await ctx.prisma.unit.count({ where: { propertyId } })).toBe(before);
  });

  it('lists the draft and returns it to continue the wizard', async () => {
    const drafts = await request(server())
      .get('/api/v1/business/property/propertyWithAnCompletedUnits')
      .set(OWNER)
      .expect(200);
    expect(drafts.body.data).toHaveLength(1);
    expect(drafts.body.data[0].units).toEqual([
      {
        id: unitId,
        title: 'E2E flat',
        property_id: propertyId,
        is_complete: 0,
        translated_data: null,
      },
    ]);

    const draft = await request(server())
      .get(`/api/v1/business/property/${propertyId}/${unitId}`)
      .set(OWNER)
      .expect(200);
    expect(draft.body.data.unit.id).toBe(unitId);
    expect(draft.body.data.location.city).toBe('Riyadh');
    expect(draft.body.data.unit.images).toHaveLength(2);
    expect(draft.body.data).not.toHaveProperty('units');

    // Another owner's draft fails like an unknown property.
    const foreign = await request(server())
      .get(`/api/v1/business/property/${propertyId}/${unitId}`)
      .set(STRANGER)
      .expect(400);
    expect(foreign.body.message).toBe('The selected property id is invalid.');
  });

  it('saves type, main info, features and guests in step 2', async () => {
    const res = await request(server())
      .put('/api/v1/business/property/updatePropertyUnit')
      .set(OWNER)
      .send({
        property_id: propertyId,
        unit_id: unitId,
        unit_type_id: fx.unitTypeId,
        mainInfo: [{ id: fx.mainInfoId, count: 3 }],
        features: [fx.featureId, fx.safetyId],
        num_person_guest: 4,
        num_step: 2,
      })
      .expect(200);
    expect(res.body.message).toBe('Data created successfully');
    expect(res.body.data.mainInfo.mainInfo).toMatchObject({
      unit_main_info_id: fx.mainInfoId,
      count: 3,
    });
    expect(res.body.data.mainInfo.unit).toMatchObject({
      num_person_guest: 4,
      unit_type_id: fx.unitTypeId,
    });
    expect(res.body.data.features).toHaveLength(2);
    expect(res.body.data.unit).toMatchObject({ num_step: 2, is_complete: 0 });

    // The unit type is required when main info is sent.
    const invalid = await request(server())
      .put('/api/v1/business/property/updatePropertyUnit')
      .set(OWNER)
      .send({ unit_id: unitId, mainInfo: [{ id: fx.mainInfoId, count: 1 }] })
      .expect(400);
    expect(invalid.body.message).toBe(
      'The unit type id field is required when mainInfo.*.id is present.',
    );
  });

  it('stores day price, weekend prices and long-stay discounts in step 3', async () => {
    const res = await request(server())
      .put('/api/v1/business/property/updatePropertyUnit')
      .set(OWNER)
      .send({
        unit_id: unitId,
        price: 150,
        type: 'day',
        last_week_price: [{ day: 'thursday', price: 200 }],
        long_time_prices: [{ id: fx.longPriceId, price: 10 }],
        num_step: 3,
      })
      .expect(200);
    expect(res.body.data.price).toMatchObject({
      price: '150',
      type: 'day',
      unit_id: unitId,
    });
    expect(res.body.data.last_week_price).toHaveLength(1);
    expect(res.body.data.long_time_prices[0]).toMatchObject({
      long_price_id: fx.longPriceId,
      price: 10,
    });

    // The reservations module reads these rows through Prisma.
    expect(
      await ctx.prisma.price.findUniqueOrThrow({ where: { unitId } }),
    ).toMatchObject({ type: 'day' });
    expect(
      await ctx.prisma.priceLastWeek.count({
        where: { unitId, day: 'thursday' },
      }),
    ).toBe(1);
    expect(
      await ctx.prisma.longPriceUnitPivot.count({ where: { unitId } }),
    ).toBe(1);
  });

  it('answers 404 when a step changes nothing (empty result)', async () => {
    const res = await request(server())
      .put('/api/v1/business/property/updatePropertyUnit')
      .set(OWNER)
      .send({ num_step: 4 })
      .expect(404);
    expect(res.body).toEqual({ success: false, message: 'not found data' });
  });

  it('does not let another business user touch the unit', async () => {
    const res = await request(server())
      .put('/api/v1/business/property/updatePropertyUnit')
      .set(STRANGER)
      .send({ unit_id: unitId, num_step: 5 })
      .expect(400);
    expect(res.body.message).toBe('cant execute this operation unit not your');
  });

  it("does not let another business user edit the owner's property", async () => {
    const res = await request(server())
      .put('/api/v1/business/property/updatePropertyUnit')
      .set(STRANGER)
      .send({ property_id: propertyId, nameProperty: 'Hijacked', num_step: 2 })
      .expect(400);
    expect(res.body.message).toBe(
      'The selected record does not belong to the authenticated user.',
    );
    const property = await ctx.prisma.property.findUniqueOrThrow({
      where: { id: propertyId },
    });
    expect(property.name).toBe('E2E tower');
  });

  it('completes the unit and the property, then hides the draft', async () => {
    const final = {
      property_id: propertyId,
      unit_id: unitId,
      title: 'E2E final title',
      is_complete_unit: 1,
      is_complete_property: 1,
      num_step: 20,
    };
    // A complete unit needs its check-in and check-out times (QA B4).
    const missing = await request(server())
      .put('/api/v1/business/property/updatePropertyUnit')
      .set(OWNER)
      .send(final)
      .expect(400);
    expect(missing.body.message).toBe(
      'The access time field is required. \n The leaving time field is required.',
    );
    const res = await request(server())
      .put('/api/v1/business/property/updatePropertyUnit')
      .set(OWNER)
      .send({ ...final, access_time: '15:00', leaving_time: '12:00' })
      .expect(200);
    expect(res.body.data.property.is_complete).toBe(1);
    expect(res.body.data.unit).toMatchObject({
      is_complete: 1,
      num_step: 20,
      title: 'E2E final title',
    });

    const unit = await ctx.prisma.unit.findUniqueOrThrow({
      where: { id: unitId },
    });
    expect(unit).toMatchObject({
      isComplete: true,
      numStep: 20,
      status: 'wait',
    });

    const done = await request(server())
      .get(`/api/v1/business/property/${propertyId}/${unitId}`)
      .set(OWNER)
      .expect(400);
    expect(done.body.message).toBe('The selected unit is completed.');

    // Others learn nothing about the unit: the answers of unknown ids.
    const unknown = '9d2e313c-0000-4000-8000-000000000000';
    for (const path of [`${propertyId}/${unitId}`, `${unknown}/${unitId}`]) {
      const res = await request(server())
        .get(`/api/v1/business/property/${path}`)
        .set(STRANGER)
        .expect(400);
      expect(res.body.message).toBe('The selected property id is invalid.');
    }
    const own = await ctx.prisma.property.create({
      data: { userId: strangerId, name: 'E2E stranger property' },
    });
    for (const id of [unitId, unknown]) {
      const res = await request(server())
        .get(`/api/v1/business/property/${own.id}/${id}`)
        .set(STRANGER)
        .expect(400);
      expect(res.body.message).toBe('The selected unit id is invalid.');
    }
    const drafts = await request(server())
      .get('/api/v1/business/property/propertyWithAnCompletedUnits')
      .set(OWNER)
      .expect(200);
    expect(drafts.body.data).toEqual([]);
  });

  it('keeps the unit out of the public search until an admin accepts it', async () => {
    const waiting = await request(server())
      .get('/api/v1/displayActiveUnits')
      .query({ per_page: 50 })
      .expect(200);
    expect(
      waiting.body.data.data.map((u: { id: string }) => u.id),
    ).not.toContain(unitId);

    const queue = await request(server())
      .get('/api/v1/admin/unit/notAccepted')
      .query({ per_page: 100 })
      .set(ADMIN)
      .expect(200);
    const queued = queue.body.data.data.find(
      (u: { id: string }) => u.id === unitId,
    ) as {
      property: { user: { id: string } };
      created_at: string;
    };
    expect(queued.property.user.id).toBe(ownerId);
    // The day the owner added it, for the admin approvals page.
    expect(queued.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    await request(server())
      .put(`/api/v1/admin/unit/acceptUnit/${unitId}`)
      .set(OWNER)
      .send({})
      .expect(401);
    const invalid = await request(server())
      .put(`/api/v1/admin/unit/acceptUnit/${unitId}`)
      .set(ADMIN)
      .send({ status: 'maybe' })
      .expect(400);
    expect(invalid.body.message).toBe('The selected status is invalid.');
  });

  it('refuses, then accepts, notifying the owner each time', async () => {
    const refused = await request(server())
      .put(`/api/v1/admin/unit/acceptUnit/${unitId}`)
      .set(ADMIN)
      .send({ status: 'refused', message: 'Photos are blurry' })
      .expect(200);
    expect(refused.body.data).toMatchObject({
      status: 'refuse',
      message_of_admin: 'Photos are blurry',
    });

    const accepted = await request(server())
      .put(`/api/v1/admin/unit/acceptUnit/${unitId}`)
      .set(ADMIN)
      .send({ status: 'accepted', message: 'Looks good' })
      .expect(200);
    expect(accepted.body.message).toBe('Update data successfully');
    expect(accepted.body.data).toMatchObject({
      status: 'active',
      message_of_admin: 'Looks good',
    });

    const notes = await ctx.prisma.notification.findMany({
      where: { userId: ownerId },
      orderBy: { createdAt: 'asc' },
    });
    expect(
      notes.map((n) => (n.data as { data: { title: string } }).data.title),
    ).toEqual(['وحدة مرفوضة', 'وحدة مقبولة']);
    expect(notes[1].data).toMatchObject({ type: 'Unit', target_id: unitId });

    const visible = await request(server())
      .get('/api/v1/displayActiveUnits')
      .query({ per_page: 50 })
      .expect(200);
    expect(visible.body.data.data.map((u: { id: string }) => u.id)).toContain(
      unitId,
    );
  });

  it('shows the finished unit to its owner and the admin, not to others', async () => {
    await request(server())
      .get(`/api/v1/business/unit/show/${unitId}`)
      .set(OWNER)
      .expect(200);
    await request(server())
      .get(`/api/v1/admin/unit/show/${unitId}`)
      .set(ADMIN)
      .expect(200);
    const other = await request(server())
      .get(`/api/v1/business/unit/show/${unitId}`)
      .set(STRANGER)
      .expect(400);
    expect(other.body.message).toBe(
      'The attribute does not belong to the authenticated user',
    );
  });

  it('adds another unit to the own property', async () => {
    const res = await request(server())
      .post('/api/v1/business/property/add')
      .set(OWNER)
      .send({ num_step: 1, property_id: propertyId, nameUnit: 'E2E second' })
      .expect(201);
    const unit = await ctx.prisma.unit.findUniqueOrThrow({
      where: { id: res.body.data.unit_id as string },
    });
    expect(unit).toMatchObject({ propertyId, title: 'E2E second' });
  });

  it('saves furnished, the deposit percent and both day and hour prices', async () => {
    const res = await request(server())
      .post('/api/v1/business/property/add')
      .set(OWNER)
      .send({
        num_step: 1,
        is_complete_unit: 1,
        property_id: propertyId,
        nameUnit: 'E2E furnished',
        descriptionUnit: 'Day and hour',
        access_time: '16:00',
        leaving_time: '11:00',
        reservation_type: 'auto',
        furnished: 1,
        deposit: 30,
        price: 400,
        type: 'day',
        hour_price: 60,
      })
      .expect(201);
    const added = res.body.data.unit_id as string;
    const unit = await ctx.prisma.unit.findUniqueOrThrow({
      where: { id: added },
      include: { price: true },
    });
    expect(unit.furnished).toBe(true);
    expect(Number(unit.deposit)).toBe(30);
    expect(unit.price).toMatchObject({ type: 'day' });
    expect(Number(unit.price?.price)).toBe(400);
    expect(Number(unit.price?.hourPrice)).toBe(60);

    const shown = await request(server())
      .get(`/api/v1/business/unit/show/${added}`)
      .set(OWNER)
      .expect(200);
    expect(shown.body.data).toMatchObject({
      furnished: true,
      deposit: '30',
      price: { price: '400', type: 'day', hour_price: '60' },
    });

    // A later step changes them; a unit without the fields keeps null (old clients).
    await request(server())
      .put('/api/v1/business/property/updatePropertyUnit')
      .set(OWNER)
      .send({ unit_id: added, furnished: 0, hour_price: null, num_step: 2 })
      .expect(200);
    const changed = await ctx.prisma.unit.findUniqueOrThrow({
      where: { id: added },
      include: { price: true },
    });
    expect(changed.furnished).toBe(false);
    expect(changed.price?.hourPrice).toBeNull();
    const old = await ctx.prisma.unit.findUniqueOrThrow({
      where: { id: unitId },
      include: { price: true },
    });
    expect(old.furnished).toBeNull();
    expect(old.price?.hourPrice).toBeNull();
  });

  it('validates furnished and the hour price', async () => {
    const res = await request(server())
      .post('/api/v1/business/property/add')
      .set(OWNER)
      .send({
        num_step: 1,
        property_id: propertyId,
        nameUnit: 'E2E invalid',
        furnished: 'yes',
        hour_price: 'cheap',
      })
      .expect(400);
    expect(res.body.message.split(' \n ')).toEqual([
      'The hour price must be an integer.',
      'The furnished field must be true or false.',
    ]);
  });

  describe('QA rules: letters, unit numbers, check-in and check-out', () => {
    const add = (body: object, lang = 'en') =>
      request(server())
        .post('/api/v1/business/property/add')
        .set({ ...OWNER, lang })
        .send({ num_step: 1, ...body });

    it('refuses names, a city or a street without a letter (QA B5)', async () => {
      const name = await add({
        nameProperty: '..',
        location: { city: 'Riyadh' },
      }).expect(400);
      expect(name.body.message).toBe(
        'The property name must contain at least one letter (Arabic or English).',
      );
      const place = await add({
        nameProperty: 'E2E letters',
        location: { city: '..', street: '12' },
      }).expect(400);
      expect(place.body.message.split(' \n ')).toEqual([
        'The city must contain at least one letter (Arabic or English).',
        'The street must contain at least one letter (Arabic or English).',
      ]);
      const unit = await add(
        { property_id: propertyId, nameUnit: '...' },
        'ar',
      ).expect(400);
      expect(unit.body.message).toBe(
        'يجب أن يحتوي اسم الوحدة على حرف واحد على الأقل (عربي أو إنجليزي).',
      );
      const title = await request(server())
        .put('/api/v1/business/property/updatePropertyUnit')
        .set(OWNER)
        .send({ unit_id: unitId, title: '..', num_step: 3 })
        .expect(400);
      expect(title.body.message).toBe(
        'The title must contain at least one letter (Arabic or English).',
      );
      const property = await request(server())
        .put(`/api/v1/business/property/update/${propertyId}`)
        .set(OWNER)
        .send({ nameProperty: '. .' })
        .expect(400);
      expect(property.body.message).toBe(
        'The property name must contain at least one letter (Arabic or English).',
      );
      // Arabic and Latin names with digits and dots pass.
      await add({
        nameProperty: 'برج 2.',
        location: { city: 'الرياض', street: 'St. 15' },
      }).expect(201);
      expect(await ctx.prisma.property.count({ where: { name: '..' } })).toBe(
        0,
      );
    });

    it('a unit created complete needs check-in and check-out (QA B4)', async () => {
      const res = await add(
        {
          property_id: propertyId,
          nameUnit: 'E2E no times',
          is_complete_unit: 1,
          access_time: '15:00',
        },
        'ar',
      ).expect(400);
      expect(res.body.message).toBe('وقت الخروج مطلوب.');
      // A draft (not complete) may still leave them for a later step (the app's wizard).
      await add({
        property_id: propertyId,
        nameUnit: 'E2E draft times',
      }).expect(201);
    });

    it('keeps unit numbers unique within a property (QA B8)', async () => {
      const first = await add({
        property_id: propertyId,
        nameUnit: 'E2E unit 101',
        num_unit: '101',
      }).expect(201);
      const firstId = first.body.data.unit_id as string;

      for (const num_unit of ['101', ' 101 ']) {
        const taken = await add({
          property_id: propertyId,
          nameUnit: 'E2E unit 101 again',
          num_unit,
        }).expect(400);
        expect(taken.body.message).toBe(
          'The unit number is already used by another unit of this property. Choose another number.',
        );
      }
      const ar = await add(
        { property_id: propertyId, nameUnit: 'E2E 101 ar', num_unit: '101' },
        'ar',
      ).expect(400);
      expect(ar.body.message).toBe(
        'رقم الوحدة مستخدم لوحدة أخرى في نفس العقار. اختر رقمًا آخر.',
      );

      // Another unit of the property may not take it on edit; the unit itself keeps it.
      const second = await add({
        property_id: propertyId,
        nameUnit: 'E2E unit 102',
        num_unit: '102',
      }).expect(201);
      const secondId = second.body.data.unit_id as string;
      await request(server())
        .put('/api/v1/business/property/updatePropertyUnit')
        .set(OWNER)
        .send({ unit_id: secondId, num_unit: '101', num_step: 2 })
        .expect(400);
      await request(server())
        .put(`/api/v1/business/unit/update/${secondId}`)
        .set(OWNER)
        .send({ num_unit: '101' })
        .expect(400);
      await request(server())
        .put('/api/v1/business/property/updatePropertyUnit')
        .set(OWNER)
        .send({
          unit_id: firstId,
          num_unit: '101',
          title: 'E2E unit 101 renamed',
          num_step: 2,
        })
        .expect(200);
      const units = await ctx.prisma.unit.findMany({
        where: { propertyId, numUnit: '101' },
      });
      expect(units.map((u) => u.id)).toEqual([firstId]);

      // A new property starts its own numbers.
      const other = await add({
        nameProperty: 'E2E other building',
        location: { city: 'Jeddah' },
        nameUnit: 'E2E other 101',
        num_unit: '101',
      }).expect(201);
      expect(other.body.data.unit_id).toEqual(expect.any(String));
    });
  });
});
