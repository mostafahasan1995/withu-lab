import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { CitiesModule } from './cities/cities.module';
import { ExchangeRatesModule } from './exchange-rates/exchange-rates.module';
import { LanguagesModule } from './languages/languages.module';
import { QueueModule } from './queue/queue.module';
import { RealtimeModule } from './realtime/realtime.module';
import { StorageModule } from './storage/storage.module';
import { TempMediaModule } from './temp-media/temp-media.module';
import { TranslationModule } from './translation/translation.module';

/** Shared infrastructure (storage, queue, realtime, translation, scheduler) and its routes. */
@Module({
  imports: [
    ScheduleModule.forRoot(),
    StorageModule,
    QueueModule,
    RealtimeModule,
    TranslationModule,
    TempMediaModule,
    CitiesModule,
    LanguagesModule,
    ExchangeRatesModule,
  ],
})
export class InfraModule {}
