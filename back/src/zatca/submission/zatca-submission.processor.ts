import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { JOB_QUEUE, type JobQueue } from '../../infra/queue';
import { ZatcaSubmissionService } from './zatca-submission.service';

export const ZATCA_QUEUE = 'zatca';
export const SUBMIT_JOB = 'submit-document';

export interface SubmitJob {
  documentId: string;
}

/** Runs the submission jobs. The queue retries a throwing job with backoff (see the queue module). */
@Injectable()
export class ZatcaSubmissionProcessor implements OnModuleInit {
  constructor(
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    private readonly submission: ZatcaSubmissionService,
  ) {}

  onModuleInit(): void {
    this.queue.process<SubmitJob>(ZATCA_QUEUE, ({ documentId }) =>
      this.submission.submit(documentId),
    );
  }
}
