import { Global, Inject, Module, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../../config/env.validation';
import { JOB_QUEUE, QUEUES, type JobQueue } from '../queue/job-queue';
import { GoogleTranslationService } from './google-translation.service';
import { LocalTranslationFiles, TRANSLATION_FILES } from './translation-files';
import { TranslationDispatcher } from './translation-dispatcher';
import { TranslationJob, TranslationProcessor } from './translation-processor';
import { TranslationSources } from './translation-sources';
import { TRANSLATION_SERVICE } from './translation.types';

/**
 * Automatic translation of lookup tables and content. Import once; modules inject
 * `TranslationSources` (to register their tables) and `TranslationDispatcher` (to queue work).
 */
@Global()
@Module({
  providers: [
    {
      provide: TRANSLATION_SERVICE,
      useFactory: () => new GoogleTranslationService(),
    },
    {
      provide: TRANSLATION_FILES,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) =>
        new LocalTranslationFiles(
          config.get('TRANSLATIONS_DIR', { infer: true }),
        ),
    },
    TranslationSources,
    TranslationProcessor,
    TranslationDispatcher,
  ],
  exports: [
    TranslationSources,
    TranslationDispatcher,
    TRANSLATION_SERVICE,
    TRANSLATION_FILES,
  ],
})
export class TranslationModule implements OnModuleInit {
  constructor(
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    private readonly processor: TranslationProcessor,
  ) {}

  onModuleInit(): void {
    this.queue.process<TranslationJob>(QUEUES.translation, (job, name) =>
      this.processor.run(name, job),
    );
  }
}
