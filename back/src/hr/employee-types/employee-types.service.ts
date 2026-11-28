import { Injectable } from '@nestjs/common';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PageRequest, paginate } from '../../common/pagination/paginate';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { apiRow, idOrNull, likeText, missing, searchOr } from '../hr-support';

const HIDDEN = { hidden: ['createdAt', 'updatedAt'] };

/** AddRequest of the old employee type routes. */
export class AddEmployeeTypeDto {
  @IsNotEmpty()
  @IsString()
  name: string;
}

/** UpdateRequest: `name` is only validated when sent. */
export class UpdateEmployeeTypeDto {
  @IsOptional()
  @IsString()
  name?: string;
}

@Injectable()
export class EmployeeTypesService {
  constructor(private readonly prisma: PrismaService) {}

  list(page: PageRequest, search?: string) {
    const where = searchOr(search, [likeText('name', search)]);
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.employeeType.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map((row) => apiRow(row, HIDDEN)),
      () => this.prisma.employeeType.count({ where }),
      page,
    );
  }

  async add(dto: AddEmployeeTypeDto) {
    return apiRow(
      await this.prisma.employeeType.create({ data: { name: dto.name } }),
      HIDDEN,
    );
  }

  async update(id: string, dto: UpdateEmployeeTypeDto) {
    await this.find(id);
    return apiRow(
      await this.prisma.employeeType.update({
        where: { id },
        data: { name: dto.name },
      }),
      HIDDEN,
    );
  }

  /** `status` is the old path value: true deletes even when employees use the type. */
  async remove(id: string, status: string) {
    await this.find(id);
    if (!['0', '1', 'true', 'false'].includes(status)) {
      throw new ValidationFailedException([
        {
          path: 'status',
          rule: 'boolean',
          args: {},
          fallback: 'The status field must be true or false.',
        },
      ]);
    }
    const employees =
      status === '1' || status === 'true'
        ? 0
        : await this.prisma.employee.count({ where: { employeeTypeId: id } });
    if (employees > 0) {
      throw new ValidationFailedException([
        {
          path: 'id',
          rule: 'has_children',
          args: {},
          fallback: `Relation 'employees' has ${employees} related records.`,
        },
      ]);
    }
    await this.prisma.employeeType.delete({ where: { id } });
    return true;
  }

  private async find(id: string) {
    const type = idOrNull(id)
      ? await this.prisma.employeeType.findUnique({ where: { id } })
      : null;
    if (!type) {
      throw missing('id');
    }
    return type;
  }
}
