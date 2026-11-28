import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { JobHandler, JobQueue } from './job-queue';

type QueueLike = Pick<Queue, 'add' | 'close'>;
type WorkerLike = Pick<Worker, 'close'>;

/** Creates the BullMQ objects; replaced by fakes in tests. */
export interface BullMqFactory {
  queue(name: string, connection: ConnectionOptions): QueueLike;
  worker(
    name: string,
    handler: (job: { name: string; data: unknown }) => Promise<void>,
    connection: ConnectionOptions,
  ): WorkerLike;
}

const defaultFactory: BullMqFactory = {
  queue: (name, connection) => new Queue(name, { connection }),
  worker: (name, handler, connection) =>
    new Worker(name, handler, { connection }),
};

/** `redis://user:pass@host:6379/2` as BullMQ connection options. */
export function parseRedisUrl(url: string): ConnectionOptions {
  const { protocol, hostname, port, username, password, pathname } = new URL(
    url,
  );
  return {
    host: hostname,
    port: port ? Number(port) : 6379,
    username: username ? decodeURIComponent(username) : undefined,
    password: password ? decodeURIComponent(password) : undefined,
    db: pathname.length > 1 ? Number(pathname.slice(1)) : undefined,
    tls: protocol === 'rediss:' ? {} : undefined,
    // Required by BullMQ workers.
    maxRetriesPerRequest: null,
  };
}

const JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: true,
  removeOnFail: 100,
} as const;

/** BullMQ on Redis. Queues and workers are created lazily, so no connection opens until used. */
export class BullMqJobQueue implements JobQueue {
  private readonly queues = new Map<string, QueueLike>();
  private readonly workers: WorkerLike[] = [];

  constructor(
    private readonly connection: ConnectionOptions,
    private readonly factory: BullMqFactory = defaultFactory,
  ) {}

  async add<T>(queue: string, name: string, data: T): Promise<void> {
    await this.queueOf(queue).add(name, data, JOB_OPTIONS);
  }

  process<T>(queue: string, handler: JobHandler<T>): void {
    this.workers.push(
      this.factory.worker(
        queue,
        (job) => handler(job.data as T, job.name),
        this.connection,
      ),
    );
  }

  async close(): Promise<void> {
    await Promise.all(
      [...this.workers, ...this.queues.values()].map((item) => item.close()),
    );
  }

  private queueOf(name: string): QueueLike {
    let queue = this.queues.get(name);
    if (!queue) {
      queue = this.factory.queue(name, this.connection);
      this.queues.set(name, queue);
    }
    return queue;
  }
}
