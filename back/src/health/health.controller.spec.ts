import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { REALTIME_PUBLISHER } from '../infra/realtime/realtime-publisher';
import { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  const prisma = { $queryRaw: jest.fn() };
  const realtime: { ping?: jest.Mock } = {};
  let controller: HealthController;

  beforeEach(async () => {
    prisma.$queryRaw.mockReset();
    realtime.ping = undefined;
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: REALTIME_PUBLISHER, useValue: realtime },
      ],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('reports ok when the database answers and Redis is not used', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    await expect(controller.check()).resolves.toEqual({
      status: 'ok',
      database: 'up',
      redis: 'not_used',
    });
  });

  it('reports Redis up when it answers', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    realtime.ping = jest.fn().mockResolvedValue(undefined);

    await expect(controller.check()).resolves.toMatchObject({
      status: 'ok',
      redis: 'up',
    });
  });

  it('is degraded, not failed, when only Redis is down', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    realtime.ping = jest.fn().mockRejectedValue(new Error('down'));

    await expect(controller.check()).resolves.toEqual({
      status: 'degraded',
      database: 'up',
      redis: 'down',
    });
  });

  it('throws 503 when the database is unreachable', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));

    await expect(controller.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
