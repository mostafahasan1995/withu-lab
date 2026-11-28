import { Injectable } from '@nestjs/common';
import {
  PageRequest,
  Paginated,
  paginateOrAll,
} from '../../common/pagination/paginate';
import {
  ValidationFailedException,
  ValidationIssue,
} from '../../common/validation/validation-failed.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { isId, notFoundData } from '../http/problems';
import { ExchangeRateDto } from './exchange-rate.dto';
import {
  buildOrderBy,
  buildWhere,
  selectedColumns,
} from './exchange-rate-list';
import { ExchangeRateQueryDto } from './exchange-rate-query.dto';
import {
  ExchangeRateResource,
  toExchangeRateResource,
} from './exchange-rate.resource';

type Row = Partial<ExchangeRateResource>;

@Injectable()
export class ExchangeRatesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Old `indexAdvanced`: filters, search, order and columns chosen by the client. */
  list(
    query: ExchangeRateQueryDto,
    page: PageRequest,
  ): Promise<Paginated<Row> | Row[]> {
    const where = buildWhere(query);
    const orderBy = buildOrderBy(query);
    const columns = selectedColumns(query);
    const pick = (row: ExchangeRateResource): Row =>
      columns
        ? (Object.fromEntries(
            columns.map((name) => [name, row[name as keyof typeof row]]),
          ) as Row)
        : row;

    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.exchangeRate.findMany({
            where,
            orderBy,
            skip,
            take,
          })
        )
          .map(toExchangeRateResource)
          .map(pick),
      () => this.prisma.exchangeRate.count({ where }),
      page,
    );
  }

  async find(id: string): Promise<ExchangeRateResource | null> {
    const rate = isId(id)
      ? await this.prisma.exchangeRate.findUnique({ where: { id } })
      : null;
    return rate ? toExchangeRateResource(rate) : null;
  }

  async create(dto: ExchangeRateDto): Promise<ExchangeRateResource> {
    await this.assertValidPair(dto);
    const rate = await this.prisma.exchangeRate.create({
      data: this.toColumns(dto),
    });
    return toExchangeRateResource(rate);
  }

  async update(
    id: string,
    dto: ExchangeRateDto,
  ): Promise<ExchangeRateResource> {
    await this.assertValidPair(dto, id);
    await this.require(id);
    const rate = await this.prisma.exchangeRate.update({
      where: { id },
      data: this.toColumns(dto),
    });
    return toExchangeRateResource(rate);
  }

  async remove(id: string): Promise<void> {
    await this.require(id);
    await this.prisma.exchangeRate.delete({ where: { id } });
  }

  private toColumns(dto: ExchangeRateDto) {
    return {
      baseCurrency: dto.base_currency,
      targetCurrency: dto.target_currency,
      rate: dto.rate,
      autoUpdate: dto.auto_update,
    };
  }

  /** The two custom rules of the old request: a different target, and a pair that is not taken yet. */
  private async assertValidPair(
    dto: ExchangeRateDto,
    ignoreId?: string,
  ): Promise<void> {
    const taken = await this.prisma.exchangeRate.findFirst({
      where: {
        baseCurrency: dto.base_currency,
        targetCurrency: dto.target_currency,
        ...(ignoreId && isId(ignoreId) ? { id: { not: ignoreId } } : {}),
      },
    });
    const issues: ValidationIssue[] = [];
    if (taken) {
      issues.push(pairIssue('base_currency', 'target_currency'));
    }
    if (dto.base_currency === dto.target_currency) {
      issues.push({
        path: 'target_currency',
        rule: 'different',
        args: { other: 'base currency' },
        fallback: 'The target currency and base currency must be different.',
      });
    }
    if (taken) {
      issues.push(pairIssue('target_currency', 'base_currency'));
    }
    if (issues.length > 0) {
      throw new ValidationFailedException(issues);
    }
  }

  private async require(id: string): Promise<void> {
    if (!(await this.find(id))) {
      throw notFoundData();
    }
  }
}

function pairIssue(path: string, other: string): ValidationIssue {
  return {
    path,
    rule: 'pair_exists',
    args: {},
    fallback: `The ${path} and ${other} combination already exists.`,
  };
}
