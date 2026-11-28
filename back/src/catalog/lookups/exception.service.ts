import { Injectable } from '@nestjs/common';
import { PageRequest, paginate } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { presentException } from '../common/row-presenters';

/** Admin CRUD of unit exceptions (house rules): `Route::resource('exceptions')`. */
@Injectable()
export class ExceptionService {
  constructor(private readonly prisma: PrismaService) {}

  list(page: PageRequest) {
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.exception.findMany({
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map(presentException),
      () => this.prisma.exception.count(),
      page,
    );
  }

  async show(id: string) {
    const row = await this.find(id);
    return row && presentException(row);
  }

  async create(data: { title?: string; description?: string }) {
    await this.prisma.exception.create({ data });
  }

  async update(id: string, data: { title?: string; description?: string }) {
    await this.prisma.exception.update({ where: { id }, data });
  }

  async remove(id: string) {
    await this.prisma.exception.delete({ where: { id } });
  }

  find(id: string) {
    return isUuid(id)
      ? this.prisma.exception.findUnique({ where: { id } })
      : Promise.resolve(null);
  }
}
