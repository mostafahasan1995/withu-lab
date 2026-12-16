import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { apiRow } from './hr-support';

@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Permission tree: main departments (newest first) with their sub departments and permissions
   * (oldest first, the order of the seed in prisma/sql/hr-permissions.sql).
   */
  async tree() {
    const departments = await this.prisma.mainDepartment.findMany({
      include: {
        subDepartments: {
          include: { permissions: { orderBy: { createdAt: 'asc' } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return departments.map(({ subDepartments, ...department }) => ({
      ...apiRow(department, { hidden: ['createdAt', 'updatedAt'] }),
      sub_departments: subDepartments.map(({ permissions, ...sub }) => ({
        ...apiRow(sub, {
          hidden: ['createdAt', 'updatedAt', 'mainDepartmentId'],
        }),
        permissions: permissions.map((permission) => apiRow(permission)),
      })),
    }));
  }
}
