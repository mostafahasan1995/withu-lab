/** Provider name of the job queue. */
export const JOB_QUEUE = 'JOB_QUEUE';

/** Names of the queues of the app; add one per kind of background work. */
export const QUEUES = {
  translation: 'translation',
} as const;

export type JobHandler<T = unknown> = (
  data: T,
  jobName: string,
) => Promise<void>;

export interface JobQueue {
  /** Adds a job to a named queue (the queue is created on first use). */
  add<T>(queue: string, name: string, data: T): Promise<void>;
  /** Registers the handler that runs the jobs of a named queue. One per queue. */
  process<T>(queue: string, handler: JobHandler<T>): void;
  close(): Promise<void>;
}
