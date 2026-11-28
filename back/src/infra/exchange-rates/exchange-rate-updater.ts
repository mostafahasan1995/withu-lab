import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  EXCHANGE_RATE_PROVIDER,
  type ExchangeRateProvider,
} from './exchange-rate-provider';

/** Old `ExchangeRate::updateExchangeRates()`: upserts every rate of the provider. */
@Injectable()
export class ExchangeRateUpdater {
  private readonly logger = new Logger(ExchangeRateUpdater.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(EXCHANGE_RATE_PROVIDER)
    private readonly provider: ExchangeRateProvider,
  ) {}

  /** Never throws: a failed refresh is logged and tried again the next day. Returns the number of saved rates. */
  async refresh(base = 'SAR'): Promise<number> {
    let rates: Record<string, number>;
    try {
      rates = await this.provider.fetchRates(base);
    } catch (error) {
      this.logger.error(`Error fetching exchange rates: ${String(error)}`);
      return 0;
    }

    const now = new Date();
    let updated = 0;
    for (const [target, rate] of Object.entries(rates)) {
      const values = { rate, rateUpdatedAt: now, autoUpdate: true };
      try {
        await this.prisma.exchangeRate.upsert({
          where: {
            baseCurrency_targetCurrency: {
              baseCurrency: base,
              targetCurrency: target,
            },
          },
          create: { baseCurrency: base, targetCurrency: target, ...values },
          update: values,
        });
        updated++;
      } catch (error) {
        this.logger.error(`Rate ${base}/${target} not saved: ${String(error)}`);
      }
    }
    this.logger.log(`Exchange rate update done: ${updated} rates for ${base}`);
    return updated;
  }
}
