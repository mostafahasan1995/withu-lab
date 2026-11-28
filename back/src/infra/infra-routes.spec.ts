import { ValidationFailedException } from '../common/validation/validation-failed.exception';
import type { PrismaService } from '../prisma/prisma.service';
import { toCityResource } from './cities/city.resource';
import {
  buildOrderBy,
  buildWhere,
  selectedColumns,
} from './exchange-rates/exchange-rate-list';
import {
  FakeExchangeRateProvider,
  FastForexProvider,
} from './exchange-rates/exchange-rate-provider';
import { ExchangeRateUpdater } from './exchange-rates/exchange-rate-updater';
import {
  formatRate,
  toExchangeRateResource,
} from './exchange-rates/exchange-rate.resource';
import { dbDateTime, isoDate } from './http/resource-format';
import { assertImage, assertMimesMax } from './http/upload-rules';
import {
  isTempMediaPath,
  TempMediaService,
} from './temp-media/temp-media.service';

const png = {
  originalname: 'a.png',
  mimetype: 'image/png',
  buffer: Buffer.alloc(10),
};

describe('resource formats', () => {
  it('writes Eloquent timestamps with microseconds', () => {
    expect(isoDate(new Date('2024-05-01T09:30:00.123Z'))).toBe(
      '2024-05-01T09:30:00.123000Z',
    );
  });

  it('writes plain date-time columns in the UTC+3 app timezone', () => {
    expect(dbDateTime(new Date('2024-05-01T22:30:05Z'))).toBe(
      '2024-05-02 01:30:05',
    );
    expect(dbDateTime(null)).toBeNull();
  });

  it('formats rates like DecimalCast:4', () => {
    expect(formatRate('0.26670000')).toBe('0.2667');
    expect(formatRate('10.00000000')).toBe('10');
    expect(formatRate('3.75000000')).toBe('3.75');
    expect(formatRate('0.00005')).toBe('0.0001');
  });

  it('maps a city to the old snake_case JSON without deleted_at', () => {
    const date = new Date('2024-05-01T09:30:00Z');
    const json = toCityResource({
      id: 'i',
      uniqueId: 'C1',
      name: 'Riyadh',
      image: null,
      centerLatitude: '1',
      centerLongitude: '2',
      southwestLatitude: '3',
      northeastLatitude: '4',
      southwestLongitude: '5',
      northeastLongitude: '6',
      sortNumber: 999,
      deletedAt: new Date(),
      createdAt: date,
      updatedAt: date,
    } as never);

    expect(json).toMatchObject({
      unique_id: 'C1',
      sort_number: 999,
      center_latitude: '1',
    });
    expect(json).not.toHaveProperty('deleted_at');
  });

  it('maps an exchange rate', () => {
    const json = toExchangeRateResource({
      id: 'i',
      baseCurrency: 'SAR',
      targetCurrency: 'USD',
      countryTarget: null,
      countryBase: null,
      rate: { toString: () => '0.26670000' },
      rateUpdatedAt: null,
      autoUpdate: true,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    } as never);

    expect(json).toMatchObject({
      rate: '0.2667',
      auto_update: true,
      rate_updated_at: null,
    });
  });
});

describe('exchange rate list options', () => {
  it('builds filters, search and order', () => {
    const where = buildWhere({
      filters: [
        ['rate', '>=', '1'],
        ['base_currency', 'SAR'],
      ],
      searchInfo: { search: 'us', search_on_columns: ['target_currency'] },
    });

    expect(where).toEqual({
      AND: [
        { rate: { gte: '1' } },
        { baseCurrency: { equals: 'SAR' } },
        { OR: [{ targetCurrency: { contains: 'us', mode: 'insensitive' } }] },
      ],
    });
    expect(buildOrderBy({ orderBy: 'rate', orderDirection: 'asc' })).toEqual({
      rate: 'asc',
    });
    expect(buildOrderBy({})).toEqual({ id: 'desc' });
  });

  it('converts typed values', () => {
    expect(buildWhere({ filters: [['auto_update', '=', '1']] })).toEqual({
      AND: [{ autoUpdate: { equals: true } }],
    });
  });

  it('refuses unknown columns, operators and malformed filters with the 500 problem', () => {
    expect(() => buildWhere({ filters: [['password', '=', 'x']] })).toThrow(
      'infra.some_problem',
    );
    expect(() => buildWhere({ filters: [['rate', 'drop', '1']] })).toThrow(
      'infra.some_problem',
    );
    expect(() => buildWhere({ filters: ['rate'] })).toThrow(
      'infra.some_problem',
    );
    expect(() => buildOrderBy({ orderBy: 'x' })).toThrow('infra.some_problem');
    expect(() => selectedColumns({ columns: ['rate', 'x'] })).toThrow(
      'infra.some_problem',
    );
  });

  it('selects all columns for * or no list', () => {
    expect(selectedColumns({})).toBeNull();
    expect(selectedColumns({ columns: ['*'] })).toBeNull();
    expect(selectedColumns({ columns: ['rate'] })).toEqual(['rate']);
  });
});

describe('upload rules', () => {
  it('accepts images and rejects other files for the image rule', () => {
    expect(() => assertImage(png, 'image')).not.toThrow();
    expect(() =>
      assertImage({ ...png, mimetype: 'text/plain' }, 'image'),
    ).toThrow(ValidationFailedException);
  });

  it('checks mime type and size in kilobytes', () => {
    expect(() => assertMimesMax(png, 'image', ['png'], 1)).not.toThrow();
    expect(() =>
      assertMimesMax({ ...png, mimetype: 'image/webp' }, 'image', ['png'], 1),
    ).toThrow(/ValidationFailed|Unprocessable/);
    const big = { ...png, buffer: Buffer.alloc(2049) };
    try {
      assertMimesMax(big, 'image', ['png'], 2);
      throw new Error('not thrown');
    } catch (error) {
      expect((error as ValidationFailedException).issues[0]).toMatchObject({
        path: 'image',
        rule: 'max_file',
        args: { max: 2 },
      });
    }
  });
});

describe('TempMediaService', () => {
  const prisma = {
    tempMedia: { create: jest.fn(), deleteMany: jest.fn(), count: jest.fn() },
  };
  const storage = { save: jest.fn(), delete: jest.fn() };
  const service = new TempMediaService(
    prisma as unknown as PrismaService,
    storage,
  );
  const OWNER = 'owner-id';
  const A = 'images/PropertySection/TempMedia/a_20260101000000_abcdef.png';
  const B = 'images/PropertySection/TempMedia/b_20260101000000_abcdef.png';

  beforeEach(() => jest.clearAllMocks());

  it('stores the image in the temp folder and records it with its uploader', async () => {
    storage.save.mockResolvedValue('images/PropertySection/TempMedia/a.png');

    await expect(service.save(OWNER, png)).resolves.toBe(
      'images/PropertySection/TempMedia/a.png',
    );
    expect(storage.save).toHaveBeenCalledWith(
      png,
      'images/PropertySection/TempMedia',
    );
    expect(prisma.tempMedia.create).toHaveBeenCalledWith({
      data: { url: 'images/PropertySection/TempMedia/a.png', userId: OWNER },
    });
  });

  it('prefers the image over the video, and stores a video without checks', async () => {
    storage.save.mockResolvedValue('p');
    const video = {
      originalname: 'v.mp4',
      mimetype: 'video/mp4',
      buffer: Buffer.alloc(1),
    };

    await service.save(OWNER, undefined, video);
    expect(storage.save).toHaveBeenCalledWith(video, expect.any(String));
    await service.save(OWNER, png, video);
    expect(storage.save).toHaveBeenLastCalledWith(png, expect.any(String));
  });

  it('fails with the 500 problem when there is no file, and stores nothing for a bad image', async () => {
    await expect(service.save(OWNER)).rejects.toThrow('infra.some_problem');
    await expect(
      service.save(OWNER, { ...png, mimetype: 'text/plain' }),
    ).rejects.toBeInstanceOf(ValidationFailedException);
    expect(storage.save).not.toHaveBeenCalled();
  });

  it("deletes each of the caller's files and its row", async () => {
    prisma.tempMedia.count.mockResolvedValue(1);

    await service.remove([A, B, A], OWNER);

    expect(prisma.tempMedia.count).toHaveBeenCalledWith({
      where: { url: A, userId: OWNER },
    });
    expect(storage.delete.mock.calls).toEqual([[A], [B]]);
    expect(prisma.tempMedia.deleteMany).toHaveBeenLastCalledWith({
      where: { url: B, userId: OWNER },
    });
  });

  it('deletes nothing when one path is not a temp file of the caller', async () => {
    prisma.tempMedia.count.mockImplementation(
      ({ where }: { where: { url: string } }) =>
        Promise.resolve(where.url === A ? 1 : 0),
    );

    const failure = await service
      .remove([A, B, 'images/PropertySection/Unit/x.png'], OWNER)
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ValidationFailedException);
    expect((failure as ValidationFailedException).issues).toEqual([
      expect.objectContaining({
        path: 'deleted_images.1',
        rule: 'record_not_owned',
      }),
      expect.objectContaining({
        path: 'deleted_images.2',
        rule: 'record_not_owned',
      }),
    ]);
    expect(storage.delete).not.toHaveBeenCalled();
    expect(prisma.tempMedia.deleteMany).not.toHaveBeenCalled();
    // A path outside the temp folder is refused before any lookup.
    expect(prisma.tempMedia.count).toHaveBeenCalledTimes(2);
  });

  it('accepts only one stored file name right inside the temp folder', () => {
    expect(isTempMediaPath(A)).toBe(true);
    expect(
      isTempMediaPath('images/PropertySection/TempMedia/صورة_2026_ab.webp'),
    ).toBe(true);
    for (const path of [
      '',
      'images/PropertySection/TempMedia',
      'images/PropertySection/TempMedia/',
      'images/PropertySection/TempMedia/..',
      'images/PropertySection/TempMedia/../Unit/x.png',
      'images/PropertySection/TempMedia/sub/x.png',
      'images/PropertySection/TempMedia/..\\Unit\\x.png',
      'images/PropertySection/Unit/x.png',
      '/images/PropertySection/TempMedia/x.png',
      '/etc/passwd',
      '../images/PropertySection/TempMedia/x.png',
      'images/PropertySection/TempMediaX/x.png',
    ]) {
      expect(isTempMediaPath(path)).toBe(false);
    }
  });
});

describe('FastForexProvider', () => {
  const reply = (body: unknown, ok = true, status = 200) =>
    jest
      .fn()
      .mockResolvedValue({ ok, status, json: () => Promise.resolve(body) });

  it('asks for the rates of the base currency', async () => {
    const fetcher = reply({ results: { USD: 0.27 } });

    await expect(
      new FastForexProvider('demo', fetcher).fetchRates('SAR'),
    ).resolves.toEqual({
      USD: 0.27,
    });
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.fastforex.io/fetch-all?from=SAR&api_key=demo',
    );
  });

  it('fails on an HTTP error or a missing results field', async () => {
    await expect(
      new FastForexProvider('k', reply({}, false, 500)).fetchRates('SAR'),
    ).rejects.toThrow('HTTP 500');
    await expect(
      new FastForexProvider('k', reply({})).fetchRates('SAR'),
    ).rejects.toThrow('No results');
  });
});

describe('ExchangeRateUpdater', () => {
  const prisma = { exchangeRate: { upsert: jest.fn() } };
  const make = (provider: {
    fetchRates: () => Promise<Record<string, number>>;
  }) => new ExchangeRateUpdater(prisma as unknown as PrismaService, provider);

  beforeEach(() => jest.clearAllMocks());

  it('upserts every rate as auto-updated', async () => {
    const count = await make(
      new FakeExchangeRateProvider({ USD: 0.27, EUR: 0.25 }),
    ).refresh('SAR');

    expect(count).toBe(2);
    expect(prisma.exchangeRate.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          baseCurrency_targetCurrency: {
            baseCurrency: 'SAR',
            targetCurrency: 'USD',
          },
        },
        update: expect.objectContaining({ rate: 0.27, autoUpdate: true }),
      }),
    );
  });

  it('never throws: a failed fetch is logged and a bad row is skipped', async () => {
    const failing = { fetchRates: () => Promise.reject(new Error('down')) };
    await expect(make(failing).refresh()).resolves.toBe(0);

    prisma.exchangeRate.upsert
      .mockRejectedValueOnce(new Error('bad'))
      .mockResolvedValue({});
    await expect(
      make(new FakeExchangeRateProvider({ AAA: 1, BBB: 2 })).refresh(),
    ).resolves.toBe(1);
  });
});
