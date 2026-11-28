import { Injectable } from '@nestjs/common';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import type { Contract } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { AddContractDto, UpdateContractDto } from './contract.dto';

const present = (row: Contract) => toApiRow(row, ['createdAt', 'updatedAt']);

/** Rental contract templates of a lessor. Every call is scoped to the lessor (the old code was not). */
@Injectable()
export class ContractService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const rows = await this.prisma.contract.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(present);
  }

  async show(userId: string, id: string) {
    const row = await this.find(userId, id);
    return row && present(row);
  }

  async add(userId: string, dto: AddContractDto) {
    const { name, description, content, active } = dto;
    return present(
      await this.prisma.contract.create({
        data: { name, description, content, active, userId },
      }),
    );
  }

  async update(userId: string, id: string, dto: UpdateContractDto) {
    const row = await this.find(userId, id);
    return (
      row &&
      present(await this.prisma.contract.update({ where: { id }, data: dto }))
    );
  }

  async remove(userId: string, id: string) {
    const row = await this.find(userId, id);
    if (!row) {
      return null;
    }
    await this.prisma.contract.delete({ where: { id } });
    return present(row);
  }

  private find(userId: string, id: string) {
    return isUuid(id)
      ? this.prisma.contract.findFirst({ where: { id, userId } })
      : Promise.resolve(null);
  }
}
