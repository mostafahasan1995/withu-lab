import { Injectable } from '@nestjs/common';
import { PageRequest, paginateOrAll } from '../../common/pagination/paginate';
import { PrismaService } from '../../prisma/prisma.service';
import { presentRow } from '../common/present';

/** Payment terms and tax rates: shared lists every business reads. */
@Injectable()
export class ReferenceDataService {
  constructor(private readonly prisma: PrismaService) {}

  async paymentTerms(page: PageRequest) {
    const result = await paginateOrAll(
      (skip, take) =>
        this.prisma.paymentTerm.findMany({
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        }),
      () => this.prisma.paymentTerm.count(),
      page,
    );
    return Array.isArray(result)
      ? result.map((row) => presentRow(row))
      : { ...result, data: result.data.map((row) => presentRow(row)) };
  }

  async taxes() {
    const rows = await this.prisma.tax.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map((row) => presentRow(row));
  }
}
