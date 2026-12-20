import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  ENTRY_METHODS,
  EXCEPTIONS,
  FEATURES,
  LANGUAGES,
  PAYMENT_METHODS,
  RESERVATION_TYPES,
  TYPE_HOSTINGS,
  UNIT_CATEGORIES,
  UNIT_MAIN_INFOS,
  UNIT_TYPES,
} from '../../src/seed/reference-data';
import { Seeder } from '../../src/seed/seeder';
import { createTestApp } from '../create-test-app';

describe('Seeder (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const admin = { email: 'seed-admin@withu.test', password: 'Seed@12345' };
  const names = (list: readonly (string | { name: string })[]) => ({
    name: {
      in: list.map((item) => (typeof item === 'string' ? item : item.name)),
    },
  });
  const ARABIC_KEYS = [
    'UnitCategories.ar',
    'UnitTypes.ar',
    'AllFeatures.ar',
    'TypeHostings.ar',
    'EntryMethods.ar',
    'UnitMainInfos.ar',
  ];
  const CITY = 'جدة';

  const counts = () =>
    Promise.all([
      prisma.unitCategory.count({ where: names(UNIT_CATEGORIES) }),
      prisma.unitType.count({ where: names(UNIT_TYPES) }),
      prisma.unitMainInfo.count({ where: names(UNIT_MAIN_INFOS) }),
      prisma.allFeature.count({ where: names(FEATURES) }),
      prisma.paymentMethod.count({ where: names(PAYMENT_METHODS) }),
      prisma.unitTypeUnitMainInfoPivot.count({
        where: { unitType: names(UNIT_TYPES) },
      }),
    ]);

  let cityId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    // A city an admin added under its Arabic name, without an English one.
    cityId = (
      await prisma.city.create({ data: { name: CITY, uniqueId: 'SEED-E2E' } })
    ).id;
  });

  afterAll(async () => {
    await prisma.unitTypeUnitMainInfoPivot.deleteMany({
      where: { unitType: names(UNIT_TYPES) },
    });
    await prisma.unitCategory.deleteMany({ where: names(UNIT_CATEGORIES) });
    await prisma.unitType.deleteMany({ where: names(UNIT_TYPES) });
    await prisma.unitMainInfo.deleteMany({ where: names(UNIT_MAIN_INFOS) });
    await prisma.allFeature.deleteMany({ where: names(FEATURES) });
    await prisma.exception.deleteMany({
      where: { title: { in: [...EXCEPTIONS] } },
    });
    await prisma.typeHosting.deleteMany({ where: names(TYPE_HOSTINGS) });
    await prisma.reservationType.deleteMany({
      where: names(RESERVATION_TYPES),
    });
    await prisma.entryMethod.deleteMany({ where: names(ENTRY_METHODS) });
    await prisma.paymentMethod.deleteMany({ where: names(PAYMENT_METHODS) });
    await prisma.languagesTranslation.deleteMany({
      where: { code: { in: LANGUAGES.map((l) => l.code) } },
    });
    await prisma.admin.deleteMany({ where: { email: admin.email } });
    await prisma.tempData.deleteMany({ where: { key: { in: ARABIC_KEYS } } });
    await prisma.city.deleteMany({
      where: { name: CITY, uniqueId: 'SEED-E2E' },
    });
    await app.close();
  });

  it('creates the reference data and lets the admin log in', async () => {
    await new Seeder(prisma).run(admin);

    expect(await counts()).toEqual([
      UNIT_CATEGORIES.length,
      UNIT_TYPES.length,
      UNIT_MAIN_INFOS.length,
      FEATURES.length,
      PAYMENT_METHODS.length,
      UNIT_TYPES.length * UNIT_MAIN_INFOS.length,
    ]);
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/login')
      .send(admin)
      .expect(200);
    expect(res.body.data.access_token).toEqual(expect.any(String));
  });

  it('answers the Arabic names of the seeded lookups for lang ar, English for en', async () => {
    const config = (lang: string) =>
      request(app.getHttpServer())
        .get('/api/v1/translatedConfig')
        .set('lang', lang)
        .expect(200);
    const nameOf = (rows: { name: string }[], name: string) =>
      rows.find((row) => row.name === name);

    const ar = (await config('ar')).body.data;
    expect(nameOf(ar.categories, 'شاليه')).toBeDefined();
    expect(nameOf(ar.features, 'واي فاي')).toBeDefined();
    expect(nameOf(ar.types, 'وحدة كاملة')).toBeDefined();
    const en = (await config('en')).body.data;
    expect(nameOf(en.categories, 'Chalet')).toBeDefined();

    const hostings = await prisma.tempData.findFirstOrThrow({
      where: { key: 'TypeHostings.ar' },
    });
    expect(JSON.stringify(hostings.data)).toContain('المكان بالكامل');
    // The rooms of the unit form (QA B9).
    expect(nameOf(ar.main_info, 'غرف النوم')).toBeDefined();
    expect(nameOf(ar.main_info, 'دورات المياه')).toBeDefined();
    expect(nameOf(ar.main_info, 'الأسرّة')).toBeDefined();
  });

  it('names only (seed:names): writes the names again, adds no admin and no rows', async () => {
    const before = await counts();
    const admins = await prisma.admin.count();
    await prisma.tempData.deleteMany({ where: { key: 'UnitMainInfos.ar' } });

    await new Seeder(prisma).runNames();
    await new Seeder(prisma).runNames();

    expect(await counts()).toEqual(before);
    expect(await prisma.admin.count()).toBe(admins);
    const rooms = await prisma.tempData.findMany({
      where: { key: 'UnitMainInfos.ar' },
    });
    expect(rooms).toHaveLength(1);
    expect(JSON.stringify(rooms[0].data)).toContain('غرف النوم');
  });

  it('gives a known city its English name', async () => {
    const city = await prisma.city.findUniqueOrThrow({ where: { id: cityId } });
    expect(city.nameEn).toBe('Jeddah');
  });

  it('adds nothing when it runs again, and keeps an English name an admin set', async () => {
    const before = await counts();
    await prisma.city.update({
      where: { id: cityId },
      data: { nameEn: 'Jiddah' },
    });

    await new Seeder(prisma).run(admin);

    expect(await counts()).toEqual(before);
    expect(await prisma.admin.count({ where: { email: admin.email } })).toBe(1);
    const city = await prisma.city.findUniqueOrThrow({ where: { id: cityId } });
    expect(city.nameEn).toBe('Jiddah');
  });
});
