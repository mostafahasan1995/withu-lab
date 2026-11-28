import { Global, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Environment,
  EnvironmentVariables,
  QueueDriver,
} from '../../config/env.validation';
import { BullMqJobQueue, parseRedisUrl } from './bullmq-job-queue';
import { InMemoryJobQueue } from './in-memory-job-queue';
import { JOB_QUEUE, type JobQueue } from './job-queue';

export function createJobQueue(
  config: ConfigService<EnvironmentVariables, true>,
): JobQueue {
  const isTest = config.get('NODE_ENV', { infer: true }) === Environment.Test;
  const driver =
    config.get('QUEUE_DRIVER', { infer: true }) ??
    (isTest ? QueueDriver.Memory : QueueDriver.BullMq);

  return driver === QueueDriver.Memory
    ? new InMemoryJobQueue()
    : new BullMqJobQueue(
        parseRedisUrl(config.get('REDIS_URL', { infer: true })),
      );
}

/** Provides `JOB_QUEUE`: BullMQ on `REDIS_URL`, or an in-memory queue (`QUEUE_DRIVER=memory`, default in tests). */
@Global()
@Module({
  providers: [
    { provide: JOB_QUEUE, inject: [ConfigService], useFactory: createJobQueue },
  ],
  exports: [JOB_QUEUE],
})
export class QueueModule implements OnApplicationShutdown {
  constructor(@Inject(JOB_QUEUE) private readonly queue: JobQueue) {}

  async onApplicationShutdown(): Promise<void> {
    await this.queue.close();
  }
}
