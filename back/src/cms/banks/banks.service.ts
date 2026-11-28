import { Inject, Injectable } from '@nestjs/common';
import {
  type PageRequest,
  paginateOrAll,
} from '../../common/pagination/paginate';
import { toApiRow } from '../../common/serialization/to-api-row';
import type { Prisma } from '../../generated/prisma/client';
import { isId, notFoundData } from '../../infra/http/problems';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import { checkImage } from '../support/image-upload';
import { BankDto } from './bank.dto';

export const BANK_FOLDER = 'images/Bank';
const IMAGE = { required: true };

@Injectable()
export class BanksService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
  ) {}

  list(page: PageRequest, search?: string) {
    const where: Prisma.BankWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.bank.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          })
        ).map((bank) => toApiRow(bank)),
      () => this.prisma.bank.count({ where }),
      page,
    );
  }

  async add(dto: BankDto, image?: UploadedFile) {
    checkImage(image, 'image', IMAGE);
    const path = await this.storage.save(image as UploadedFile, BANK_FOLDER);
    const bank = await this.prisma.bank.create({
      data: { name: dto.name, image: path },
    });
    return toApiRow(bank);
  }

  async update(id: string, dto: BankDto, image?: UploadedFile) {
    checkImage(image, 'image', IMAGE);
    const current = await this.require(id);
    const path = await this.storage.save(image as UploadedFile, BANK_FOLDER);
    const bank = await this.prisma.bank.update({
      where: { id },
      data: { name: dto.name, image: path },
    });
    if (current.image) {
      await this.storage.delete(current.image);
    }
    return toApiRow(bank);
  }

  async remove(id: string) {
    const bank = await this.require(id);
    await this.prisma.bank.delete({ where: { id } });
    if (bank.image) {
      await this.storage.delete(bank.image);
    }
    return toApiRow(bank);
  }

  private async require(id: string) {
    const bank = isId(id)
      ? await this.prisma.bank.findUnique({ where: { id } })
      : null;
    if (!bank) {
      throw notFoundData();
    }
    return bank;
  }
}
