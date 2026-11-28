import { ConfigService } from '@nestjs/config';
import { BullMqJobQueue, parseRedisUrl } from './bullmq-job-queue';
import { InMemoryJobQueue } from './in-memory-job-queue';
import { createJobQueue } from './queue.module';

describe('InMemoryJobQueue', () => {
  it('runs waiting jobs through the handler of their queue', async () => {
    const queue = new InMemoryJobQueue();
    const seen: unknown[] = [];
    queue.process('mail', (data, name) => {
      seen.push([name, data]);
      return Promise.resolve();
    });

    await queue.add('mail', 'send', { to: 'a' });
    await queue.add('other', 'ignored', {});
    await queue.drain();

    expect(seen).toEqual([['send', { to: 'a' }]]);
    expect(queue.jobs).toHaveLength(0);
  });

  it('also runs jobs that a running job adds', async () => {
    const queue = new InMemoryJobQueue();
    const seen: string[] = [];
    queue.process('q', async (_data, name) => {
      seen.push(name);
      if (name === 'first') await queue.add('q', 'second', {});
    });

    await queue.add('q', 'first', {});
    await queue.drain();

    expect(seen).toEqual(['first', 'second']);
  });
});

describe('BullMqJobQueue', () => {
  const add = jest.fn().mockResolvedValue(undefined);
  const close = jest.fn().mockResolvedValue(undefined);
  const factory = {
    queue: jest.fn(() => ({ add, close })),
    worker: jest.fn(
      (
        _name: string,
        _handler: (job: { name: string; data: unknown }) => Promise<void>,
      ) => ({ close }),
    ),
  };
  const connection = { host: 'redis' };

  beforeEach(() => jest.clearAllMocks());

  it('creates each queue once and adds jobs with retry options', async () => {
    const queue = new BullMqJobQueue(connection, factory as never);

    await queue.add('translation', 'run', { id: 1 });
    await queue.add('translation', 'run', { id: 2 });

    expect(factory.queue).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledWith(
      'run',
      { id: 1 },
      expect.objectContaining({ attempts: 3 }),
    );
  });

  it('passes job data and name to the registered handler', async () => {
    const queue = new BullMqJobQueue(connection, factory as never);
    const handler = jest.fn().mockResolvedValue(undefined);

    queue.process('translation', handler);
    await factory.worker.mock.calls[0][1]({ name: 'run', data: { id: 1 } });

    expect(handler).toHaveBeenCalledWith({ id: 1 }, 'run');
  });

  it('closes workers and queues', async () => {
    const queue = new BullMqJobQueue(connection, factory as never);
    await queue.add('a', 'x', {});
    queue.process('a', jest.fn());

    await queue.close();

    expect(close).toHaveBeenCalledTimes(2);
  });
});

describe('parseRedisUrl', () => {
  it('reads host, port and credentials', () => {
    expect(parseRedisUrl('redis://u:p%40ss@cache:6380/2')).toMatchObject({
      host: 'cache',
      port: 6380,
      username: 'u',
      password: 'p@ss',
      db: 2,
      maxRetriesPerRequest: null,
    });
  });

  it('uses defaults and TLS for rediss', () => {
    expect(parseRedisUrl('rediss://localhost')).toMatchObject({
      host: 'localhost',
      port: 6379,
      tls: {},
    });
  });
});

describe('createJobQueue', () => {
  const config = (values: Record<string, string>) =>
    ({ get: (key: string) => values[key] }) as unknown as ConfigService<
      never,
      true
    >;

  it('uses memory in tests and bullmq otherwise, unless set', async () => {
    expect(createJobQueue(config({ NODE_ENV: 'test' }))).toBeInstanceOf(
      InMemoryJobQueue,
    );
    const bull = createJobQueue(
      config({ NODE_ENV: 'development', REDIS_URL: 'redis://localhost:6379' }),
    );
    expect(bull).toBeInstanceOf(BullMqJobQueue);
    expect(
      createJobQueue(
        config({ NODE_ENV: 'production', QUEUE_DRIVER: 'memory' }),
      ),
    ).toBeInstanceOf(InMemoryJobQueue);
    await bull.close();
  });
});
