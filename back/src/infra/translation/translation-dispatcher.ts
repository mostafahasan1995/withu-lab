import { Inject, Injectable } from '@nestjs/common';
import { JOB_QUEUE, QUEUES, type JobQueue } from '../queue/job-queue';
import { TRANSLATION_JOBS, TranslationJob } from './translation-processor';

/** Queues translation work; call it after a row of a registered source changes. */
@Injectable()
export class TranslationDispatcher {
  constructor(@Inject(JOB_QUEUE) private readonly queue: JobQueue) {}

  /** Re-translates the whole table (old `TransConstants`, e.g. cities). */
  constants(key: string): Promise<void> {
    return this.add(TRANSLATION_JOBS.constants, { key });
  }

  /** Translates one row into its JSON file (old `TransContent`). */
  content(key: string, id: string): Promise<void> {
    return this.add(TRANSLATION_JOBS.content, { key, id });
  }

  private add(name: string, job: TranslationJob): Promise<void> {
    return this.queue.add(QUEUES.translation, name, job);
  }
}
