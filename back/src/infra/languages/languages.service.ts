import { Injectable } from '@nestjs/common';
import {
  PageRequest,
  Paginated,
  paginateOrAll,
} from '../../common/pagination/paginate';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { isId, notFoundData } from '../http/problems';
import { LanguageDto } from './language.dto';
import { LanguageResource, toLanguageResource } from './language.resource';

@Injectable()
export class LanguagesService {
  constructor(private readonly prisma: PrismaService) {}

  list(
    page: PageRequest,
    filter: { search?: string; activeOnly?: boolean } = {},
  ): Promise<Paginated<LanguageResource> | LanguageResource[]> {
    const { search, activeOnly } = filter;
    const where: Prisma.LanguagesTranslationWhereInput = {
      ...(activeOnly ? { status: 1 } : {}),
      ...(search && search !== '0'
        ? { name: { contains: search, mode: 'insensitive' } }
        : {}),
    };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.languagesTranslation.findMany({
            where,
            orderBy: { id: 'desc' },
            skip,
            take,
          })
        ).map(toLanguageResource),
      () => this.prisma.languagesTranslation.count({ where }),
      page,
    );
  }

  async update(id: string, dto: LanguageDto): Promise<LanguageResource> {
    await this.require(id);
    const language = await this.prisma.languagesTranslation.update({
      where: { id },
      data: { name: dto.name, status: dto.status },
    });
    return toLanguageResource(language);
  }

  async remove(id: string): Promise<void> {
    await this.require(id);
    await this.prisma.languagesTranslation.delete({ where: { id } });
  }

  private async require(id: string): Promise<void> {
    const found = isId(id)
      ? await this.prisma.languagesTranslation.findUnique({ where: { id } })
      : null;
    if (!found) {
      throw notFoundData();
    }
  }
}
