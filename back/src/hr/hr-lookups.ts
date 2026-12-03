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

  /**
   * Laravel `exists:account_trees,id`. With `userId`, the account must also be the user's own
   * or a shared one (no owner) and not archived, like the chart of accounts shows them.
   */
  async accountTree(id: string, path: string, userId?: string) {
    const account = idOrNull(id)
      ? await this.prisma.accountTree.findUnique({ where: { id } })
      : null;
    if (!account || (userId !== undefined && account.deletedAt !== null)) {
      throw missing(path);
    }
    if (
      userId !== undefined &&
      account.userId !== null &&
      account.userId !== userId
    ) {
      throw notOwned(path);
    }
  }
}
