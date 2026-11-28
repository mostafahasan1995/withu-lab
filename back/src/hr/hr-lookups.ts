import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { idOrNull, missing, notOwned } from './hr-support';

/** The `exists` and ownership rules the old HR requests share. */
@Injectable()
export class HrLookups {
  constructor(private readonly prisma: PrismaService) {}

  /** Laravel `exists:employees,id` + `UserOwnsModel(Employee)`. */
  async employee(userId: string, id: string, path = 'employee_id') {
    const employee = idOrNull(id)
      ? await this.prisma.employee.findUnique({ where: { id } })
      : null;
    if (!employee) {
      throw missing(path);
    }
    if (employee.userId !== userId) {
      throw notOwned(path);
    }
    return employee;
  }

  /** Laravel `exists:account_trees,id`. */
  async accountTree(id: string, path: string) {
    if (
      !idOrNull(id) ||
      !(await this.prisma.accountTree.findUnique({ where: { id } }))
    ) {
      throw missing(path);
    }
  }
}
