import type { ConfigService } from '@nestjs/config';
import {
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../../common/morph-types';
import type { PrismaService } from '../../prisma/prisma.service';
import { ownerOf, PriceSnapshotService } from './price-snapshot.service';

interface Row {
  id: string;
  priceDetails: Record<string, unknown>;
  ownerId: string | null;
  ownerType: string | null;
  expiresAt: Date;
}

/** A tiny in-memory stand-in for the three queries the service uses. */
function fakePrisma(rows: Row[]) {
  const table = {
    create: ({ data }: { data: Omit<Row, 'id'> }) => {
      const row = { id: `s${rows.length + 1}`, ...data };
      rows.push(row);
      return Promise.resolve(row);
    },
    findUnique: ({ where }: { where: { id: string } }) =>
      Promise.resolve(rows.find((row) => row.id === where.id) ?? null),
    updateMany: ({
      where,
      data,
    }: {
      where: { id: string; ownerId: null };
      data: { ownerId: string; ownerType: string };
    }) => {
      const row = rows.find((r) => r.id === where.id && r.ownerId === null);
      if (row) {
        Object.assign(row, data);
      }
      return Promise.resolve({ count: row ? 1 : 0 });
    },
  };
  return { reservationPrice: table } as unknown as PrismaService;
}

const config = {
  get: () => 30,
} as unknown as ConfigService<never, true>;

const now = new Date('2030-01-01T10:00:00Z');
const alice = { id: 'alice', type: ORDINARY_MORPH_TYPE };
const bob = { id: 'bob', type: ORDINARY_MORPH_TYPE };

describe('PriceSnapshotService', () => {
  let rows: Row[];
  let service: PriceSnapshotService;

  beforeEach(() => {
    rows = [];
    service = new PriceSnapshotService(fakePrisma(rows), config);
  });

  it('maps actors to owners (only business and tenants own snapshots)', () => {
    expect(ownerOf('business', 'b')).toEqual({
      id: 'b',
      type: BUSINESS_MORPH_TYPE,
    });
    expect(ownerOf('ordinary', 'o')).toEqual({
      id: 'o',
      type: ORDINARY_MORPH_TYPE,
    });
    expect(ownerOf('admin', 'a')).toBeNull();
    expect(ownerOf('employee', 'e')).toBeNull();
  });

  it('saves with the owner and an expiry after the configured minutes', async () => {
    const id = await service.save({ a: 1 }, alice, now);
    expect(rows[0]).toMatchObject({
      id,
      ownerId: 'alice',
      ownerType: ORDINARY_MORPH_TYPE,
    });
    expect(rows[0].expiresAt).toEqual(new Date('2030-01-01T10:30:00Z'));
  });

  it('gives the details to the owner', async () => {
    const id = await service.save({ total: 5 }, alice, now);
    await expect(service.consume(id, alice, undefined, now)).resolves.toEqual({
      total: 5,
    });
  });

  it('rejects someone else, with the old message', async () => {
    const id = await service.save({}, alice, now);
    await expect(
      service.consume(id, bob, undefined, now),
    ).rejects.toMatchObject({
      issues: [
        {
          path: 'reservationPrice_id',
          fallback: 'The price is no longer valid. Please try again.',
        },
      ],
    });
  });

  it('rejects an expired snapshot, also for its owner', async () => {
    const id = await service.save({}, alice, now);
    const later = new Date('2030-01-01T10:30:00Z');
    await expect(
      service.consume(id, alice, undefined, later),
    ).rejects.toMatchObject({
      issues: [{ rule: 'custom' }],
    });
  });

  it('rejects an unknown id with the exists rule on the given field', async () => {
    await expect(
      service.consume('nope', alice, 'reservation_details'),
    ).rejects.toMatchObject({
      issues: [{ path: 'reservation_details', rule: 'exists' }],
    });
  });

  it('lets the first booker claim an ownerless snapshot and nobody after', async () => {
    const id = await service.save({ x: 1 }, null, now);
    await expect(service.consume(id, alice, undefined, now)).resolves.toEqual({
      x: 1,
    });
    expect(rows[0]).toMatchObject({ ownerId: 'alice' });
    await expect(service.consume(id, alice, undefined, now)).resolves.toEqual({
      x: 1,
    });
    await expect(
      service.consume(id, bob, undefined, now),
    ).rejects.toMatchObject({
      issues: [{ rule: 'custom' }],
    });
  });
});
