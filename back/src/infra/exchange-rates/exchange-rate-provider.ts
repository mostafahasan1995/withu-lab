/** Provider name of the exchange-rate source. */
export const EXCHANGE_RATE_PROVIDER = 'EXCHANGE_RATE_PROVIDER';

export interface ExchangeRateProvider {
  /** Rates of every currency against `base`, e.g. `{ USD: 0.2666, EUR: 0.2457 }`. */
  fetchRates(base: string): Promise<Record<string, number>>;
}

type FetchLike = (url: string) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

/** fastforex.io, the source of the old daily refresh. */
export class FastForexProvider implements ExchangeRateProvider {
  constructor(
    private readonly apiKey: string,
    private readonly fetcher: FetchLike = fetch,
  ) {}

  async fetchRates(base: string): Promise<Record<string, number>> {
    const query = new URLSearchParams({ from: base, api_key: this.apiKey });
    const response = await this.fetcher(
      `https://api.fastforex.io/fetch-all?${query.toString()}`,
    );
    if (!response.ok) {
      throw new Error(
        `Exchange rate request failed with HTTP ${response.status}`,
      );
    }
    const { results } = (await response.json()) as {
      results?: Record<string, number>;
    };
    if (!results) {
      throw new Error('No results found in the exchange rate response');
    }
    return results;
  }
}

/** Fake for tests. */
export class FakeExchangeRateProvider implements ExchangeRateProvider {
  constructor(private readonly rates: Record<string, number> = {}) {}

  fetchRates(): Promise<Record<string, number>> {
    return Promise.resolve(this.rates);
  }
}
