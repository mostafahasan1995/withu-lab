import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../../config/env.validation';
import {
  EXCHANGE_RATE_PROVIDER,
  FastForexProvider,
} from './exchange-rate-provider';
import { ExchangeRateScheduler } from './exchange-rate.scheduler';
import { ExchangeRateUpdater } from './exchange-rate-updater';
import { ExchangeRatesController } from './exchange-rates.controller';
import { ExchangeRatesService } from './exchange-rates.service';

@Module({
  controllers: [ExchangeRatesController],
  providers: [
    ExchangeRatesService,
    ExchangeRateUpdater,
    ExchangeRateScheduler,
    {
      provide: EXCHANGE_RATE_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) =>
        new FastForexProvider(
          config.get('EXCHANGE_RATE_API_KEY', { infer: true }),
        ),
    },
  ],
  exports: [ExchangeRateUpdater],
})
export class ExchangeRatesModule {}
