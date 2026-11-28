import { JobHandler, JobQueue } from './job-queue';

export interface RecordedJob {
  queue: string;
  name: string;
  data: unknown;
}

/** Queue without Redis for tests and local runs: jobs wait until `drain()` runs them. */
export class InMemoryJobQueue implements JobQueue {
  readonly jobs: RecordedJob[] = [];
  private readonly handlers = new Map<string, JobHandler>();

  add<T>(queue: string, name: string, data: T): Promise<void> {
    this.jobs.push({ queue, name, data });
    return Promise.resolve();
  }

  process<T>(queue: string, handler: JobHandler<T>): void {
    this.handlers.set(queue, handler as JobHandler);
  }

  /** Runs the waiting jobs, including jobs added by running jobs. */
  async drain(): Promise<void> {
    for (let job = this.jobs.shift(); job; job = this.jobs.shift()) {
      await this.handlers.get(job.queue)?.(job.data, job.name);
    }
  }

  close(): Promise<void> {
    this.jobs.length = 0;
    return Promise.resolve();
  }
}
