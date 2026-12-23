import { PriceService } from './price.service';
import type { UpdateUnitPriceDto } from './price.dto';
import type { PrismaService } from '../../prisma/prisma.service';
import type { UnitPresenter } from '../common/unit.presenter';
import type { CatalogTranslation } from '../common/catalog-translation';

const UNIT = '0b8f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a01';

function serviceWith() {
  const findFirst = jest.fn().mockResolvedValue(null);
  const findMany = jest.fn().mockResolvedValue([]);
  const count = jest.fn().mockResolvedValue(0);
  const prisma = {
    unit: { findFirst },
    property: { findMany, count },
  } as unknown as PrismaService;
  const presenter = {
    property: jest.fn((row: object) => Promise.resolve(row)),
  } as unknown as UnitPresenter;
  const service = new PriceService(prisma, presenter, {} as CatalogTranslation);
  return { service, findFirst, findMany, count };
}

const body = (less: number, more: number) =>
  ({
    type: 'day',
    less_time_reservation: less,
    more_time_reservation: more,
  }) as UpdateUnitPriceDto;

describe('unit price limits', () => {
  it('needs a maximum above the minimum', async () => {
    const { service, findFirst } = serviceWith();
    await expect(service.update(UNIT, body(5, 5))).rejects.toThrow();
    await expect(service.update(UNIT, body(3, 0))).rejects.toThrow();
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('takes 0 and 0 as "no limits"', async () => {
    const { service, findFirst } = serviceWith();
    // The unit is unknown here, so the save stops at the lookup (404 in the route).
    await expect(service.update(UNIT, body(0, 0))).resolves.toBeNull();
    await expect(service.update(UNIT, body(1, 6))).resolves.toBeNull();
    expect(findFirst).toHaveBeenCalledTimes(2);
  });
});

describe('owner price list', () => {
  const page = { page: 1, perPage: 10, path: '/x', lang: 'en' };

  it('lists newest first by default, and filters by property name', async () => {
    const { service, findMany, count } = serviceWith();
    await service.ownerList(page, 'owner', { search: 'Villa' });
    const args = findMany.mock.calls[0][0] as {
      where: object;
      orderBy: object;
    };
    expect(args.where).toMatchObject({
      userId: 'owner',
      isComplete: true,
      deletedAt: null,
      name: { contains: 'Villa', mode: 'insensitive' },
    });
    expect(args.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(count).toHaveBeenCalledWith({ where: args.where });
  });

  it('lists oldest first on request, without a name filter', async () => {
    const { service, findMany } = serviceWith();
    await service.ownerList(page, 'owner', { oldest: true });
    const args = findMany.mock.calls[0][0] as {
      where: object;
      orderBy: object;
    };
    expect(args.where).not.toHaveProperty('name');
    expect(args.orderBy).toEqual([{ createdAt: 'asc' }, { id: 'asc' }]);
  });
});
