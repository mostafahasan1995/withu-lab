import { Injectable } from '@nestjs/common';
import { toApiRow } from '../common/serialization/to-api-row';
import type { Prisma } from '../generated/prisma/client';
import { toCityResource } from '../infra/cities/city.resource';
import { formatRate } from '../infra/exchange-rates/exchange-rate.resource';
import { PrismaService } from '../prisma/prisma.service';

const TIMESTAMPS = ['createdAt', 'updatedAt'];
const sortByNumber = (rows: Record<string, unknown>[]) =>
  [...rows].sort(
    (a, b) => Number(a.sort_number ?? 0) - Number(b.sort_number ?? 0),
  );

/** Public lookups of the unit forms (old `UnitCategoryController` read routes). */
@Injectable()
export class LookupsService {
  constructor(private readonly prisma: PrismaService) {}

  async categories(search?: string) {
    const where: Prisma.UnitCategoryWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};
    const rows = await this.prisma.unitCategory.findMany({
      where,
      orderBy: { sortNumber: 'asc' },
    });
    return rows.map((row) => toApiRow(row, TIMESTAMPS));
  }

  /** `configData`: raw lookups, not translated. */
  async config() {
    const [categories, types, features, cities] = await Promise.all([
      this.categories(),
      this.types(),
      this.features(),
      this.prisma.city.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { categories, types, features, cities: cities.map(toCityResource) };
  }

  /**
   * `translatedConfig`: each lookup comes from the rows the translation job
   * stored in `temp_data` for the locale, or from the tables when there are none.
   */
  async translatedConfig(lang: string, monetaryUnit: string) {
    const [categories, types, features, cities, mainInfo, rates] =
      await Promise.all([
        this.cached('UnitCategories', lang),
        this.cached('UnitTypes', lang),
        this.cached('AllFeatures', lang),
        this.cached('Cities', lang),
        this.cached('UnitMainInfos', lang),
        this.exchangeRates(),
      ]);

    return {
      categories: categories
        ? sortByNumber(categories)
        : await this.categories(),
      types: types ? sortByNumber(types) : await this.types(),
      features: features ?? (await this.features()),
      cities: cities ?? (await this.citiesByName()),
      main_info: mainInfo ?? (await this.mainInfos()),
      exchange_rates_sar: rates,
      exchange_monetary_unit:
        rates.find((rate) => rate.target_currency === monetaryUnit) ?? null,
    };
  }

  private async types() {
    const rows = await this.prisma.unitType.findMany({
      orderBy: { sortNumber: 'asc' },
    });
    return rows.map((row) => toApiRow(row, TIMESTAMPS));
  }

  private async features() {
    const rows = await this.prisma.allFeature.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => toApiRow(row, TIMESTAMPS));
  }

  private async mainInfos() {
    const rows = await this.prisma.unitMainInfo.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => toApiRow(row, TIMESTAMPS));
  }

  private async citiesByName() {
    const rows = await this.prisma.city.findMany({
      where: { deletedAt: null },
      orderBy: { name: 'asc' },
    });
    return rows.map(toCityResource);
  }

  private async exchangeRates() {
    const rows = await this.prisma.exchangeRate.findMany({
      where: { baseCurrency: 'SAR' },
    });
    return rows.map((row) => ({
      base_currency: row.baseCurrency,
      target_currency: row.targetCurrency,
      rate: formatRate(row.rate.toString()),
      country_target: row.countryTarget,
      country_base: row.countryBase,
    }));
  }

  /** Rows saved by the translation job under `<Key>.<lang>`; null when empty. */
  private async cached(
    key: string,
    lang: string,
  ): Promise<Record<string, unknown>[] | null> {
    const row = await this.prisma.tempData.findFirst({
      where: { key: `${key}.${lang}` },
    });
    return Array.isArray(row?.data) && row.data.length
      ? (row.data as Record<string, unknown>[])
      : null;
  }
}
