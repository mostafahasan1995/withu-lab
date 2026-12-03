import { Inject, Injectable } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { PageRequest, paginate } from '../../common/pagination/paginate';
import { assertImageUpload } from '../../common/validation/uploaded-image';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { Employee, Prisma } from '../../generated/prisma/client';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../../infra/storage/storage.types';
import { PrismaService } from '../../prisma/prisma.service';
import {
  idOrNull,
  likeText,
  missing,
  notOwned,
  notOwnedId,
  searchOr,
  toDateOnly,
  toTimeOnly,
} from '../hr-support';
import { EmployeeDto } from './employee.dto';
import { employeeJson } from './employee-json';

const PHOTO_FOLDER = 'images/HumanResourcesSection/ResidencePermitPhoto';
const PHOTO_MAX_KB = 2048;
const WITH_PERMISSIONS = {
  permissions: { include: { permission: true } },
} as const;

const fail = (path: string, rule: string, fallback: string) =>
  new ValidationFailedException([{ path, rule, args: {}, fallback }]);

/** `dashboard` of the DTO: true / false, or undefined when it was not sent. */
const dashboardOf = (value: EmployeeDto['dashboard']): boolean | undefined =>
  value === undefined || value === null
    ? undefined
    : [true, 1, '1', 'true'].includes(value as never);

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
  ) {}

  list(userId: string, page: PageRequest, search?: string) {
    const where: Prisma.EmployeeWhereInput = {
      userId,
      ...searchOr(search, [
        likeText('employeeName', search),
        likeText('firstName', search),
        likeText('lastName', search),
      ]),
    };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.employee.findMany({
            where,
            include: WITH_PERMISSIONS,
            orderBy: { createdAt: 'desc' },
            skip,
            take,
          })
        ).map((employee) => employeeJson(employee, employee.permissions)),
      () => this.prisma.employee.count({ where }),
      page,
    );
  }

  async show(userId: string, id: string) {
    await this.owned(userId, id);
    const employee = await this.prisma.employee.findUniqueOrThrow({
      where: { id },
      include: WITH_PERMISSIONS,
    });
    return employeeJson(employee, employee.permissions);
  }

  async add(userId: string, dto: EmployeeDto, photo?: UploadedFile) {
    await this.checkReferences(userId, dto);
    // The column is NOT NULL: the old code crashed with a 500 when it was missing.
    if (!dto.employee_type_id) {
      throw fail(
        'employee_type_id',
        'required',
        'The employee type id field is required.',
      );
    }
    const residencePermitPhoto = await this.savePhoto(photo);
    const data = await this.toData(dto);

    const employee = await this.prisma.$transaction(async (tx) => {
      const created = await tx.employee.create({
        data: {
          ...data,
          userId,
          employeeTypeId: dto.employee_type_id as string,
          residencePermitPhoto,
        } as Prisma.EmployeeUncheckedCreateInput,
      });
      await tx.employeePermission.createMany({
        data: this.permissionRows(
          created.id,
          dashboardOf(dto.dashboard) === false ? [] : dto.permissionsId,
        ),
      });
      return created;
    });
    return employeeJson(employee);
  }

  /** Permissions are replaced by `permissionsId`; without it all of them are removed. */
  async update(
    userId: string,
    id: string,
    dto: EmployeeDto,
    photo?: UploadedFile,
  ) {
    const current = await this.owned(userId, id);
    await this.checkReferences(userId, dto, id);
    const residencePermitPhoto = await this.savePhoto(photo);
    const data = await this.toData(dto);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.employeePermission.deleteMany({ where: { employeeId: id } });
      await tx.employeePermission.createMany({
        data: this.permissionRows(
          id,
          dashboardOf(dto.dashboard) === false ? [] : dto.permissionsId,
        ),
      });
      return tx.employee.update({
        where: { id },
        data: { ...data, residencePermitPhoto },
      });
    });
    if (residencePermitPhoto && current.residencePermitPhoto) {
      await this.storage.delete(current.residencePermitPhoto);
    }
    return employeeJson(updated);
  }

  /** `status` is the old path value: true skips the "has subordinates" check. */
  async remove(userId: string, id: string, status: string) {
    const employee = await this.owned(userId, id);
    if (!['0', '1', 'true', 'false'].includes(status)) {
      throw fail(
        'status',
        'boolean',
        'The status field must be true or false.',
      );
    }
    const subordinates =
      status === '1' || status === 'true'
        ? 0
        : await this.prisma.employee.count({ where: { managerId: id } });
    if (subordinates > 0) {
      throw fail(
        'id',
        'has_children',
        `Relation 'subordinates' has ${subordinates} related records.`,
      );
    }
    await this.prisma.employee.delete({ where: { id } });
    if (employee.residencePermitPhoto) {
      await this.storage.delete(employee.residencePermitPhoto);
    }
    return true;
  }

  /** Employee of the user, or the validation error of the old Show / Update / Delete requests. */
  private async owned(userId: string, id: string): Promise<Employee> {
    const employee = idOrNull(id)
      ? await this.prisma.employee.findUnique({ where: { id } })
      : null;
    if (!employee) {
      throw missing('id');
    }
    if (employee.userId !== userId) {
      throw notOwnedId();
    }
    return employee;
  }

  private async savePhoto(photo?: UploadedFile): Promise<string | undefined> {
    if (!photo) {
      return undefined;
    }
    assertImageUpload(photo, 'residence_permit_photo', PHOTO_MAX_KB);
    return this.storage.save(photo, PHOTO_FOLDER);
  }

  /**
   * `unique` and `exists` rules of the request. The manager must also be an employee of the
   * same user (the old rule only checked that it exists).
   */
  private async checkReferences(
    userId: string,
    dto: EmployeeDto,
    selfId?: string,
  ) {
    if (dto.employee_name && dashboardOf(dto.dashboard) !== false) {
      const taken = await this.prisma.employee.findFirst({
        where: { employeeName: dto.employee_name, id: { not: selfId } },
      });
      if (taken) {
        throw fail(
          'employee_name',
          'unique',
          'The employee name has already been taken.',
        );
      }
    }
    const exists = async (
      path: string,
      id: string | undefined,
      find: (id: string) => Promise<unknown>,
    ) => {
      if (id !== undefined && (!idOrNull(id) || !(await find(id)))) {
        throw missing(path);
      }
    };
    await exists('employee_type_id', dto.employee_type_id, (id) =>
      this.prisma.employeeType.findUnique({ where: { id } }),
    );
    if (dto.manager_id !== undefined && dto.manager_id !== null) {
      const manager = idOrNull(dto.manager_id)
        ? await this.prisma.employee.findUnique({
            where: { id: dto.manager_id },
          })
        : null;
      if (!manager) {
        throw missing('manager_id');
      }
      if (manager.userId !== userId) {
        throw notOwned('manager_id');
      }
    }
    for (const [index, id] of (dto.permissionsId ?? []).entries()) {
      await exists(`permissionsId.${index}`, id, (permissionId) =>
        this.prisma.permission.findUnique({ where: { id: permissionId } }),
      );
    }
  }

  private permissionRows(employeeId: string, ids: string[] = []) {
    return [...new Set(ids)].map((permissionId) => ({
      employeeId,
      permissionId,
    }));
  }

  /**
   * Only the fields that were sent, as columns (`null` empties a field). `dashboard: false`
   * removes the login name and password.
   */
  private async toData(
    dto: EmployeeDto,
  ): Promise<Prisma.EmployeeUncheckedUpdateInput> {
    const decimal = (value?: number | null) =>
      value === undefined ? undefined : value === null ? null : String(value);
    const time = (value?: string | null) =>
      value === null ? null : value ? toTimeOnly(value) : undefined;
    const login =
      dashboardOf(dto.dashboard) === false
        ? { employeeName: null, password: null }
        : {
            employeeName: dto.employee_name,
            password: dto.password ? await hash(dto.password, 10) : undefined,
          };
    return {
      ...login,
      firstName: dto.first_name,
      lastName: dto.last_name,
      birthDate:
        dto.birth_date === null
          ? null
          : dto.birth_date
            ? toDateOnly(dto.birth_date)
            : undefined,
      gender: dto.gender,
      nationality: dto.nationality,
      employeeTypeId: dto.employee_type_id ?? undefined,
      jobTitle: dto.job_title,
      ide: dto.ide,
      mobileNumber: dto.mobile_number,
      bankName: dto.bank_name,
      accountNumber: dto.account_number,
      shiftStart: time(dto.shift_start),
      shiftEnd: time(dto.shift_end),
      overtimeStart: time(dto.overtime_start),
      overtimeEnd: time(dto.overtime_end),
      holidays: dto.holidays ?? undefined,
      salary: decimal(dto.salary),
      housingAllowance: decimal(dto.housing_allowance),
      transportationAllowance: decimal(dto.transportation_allowance),
      ratio: decimal(dto.ratio),
      profitCommission: decimal(dto.profit_commission),
      socialWelfare: dto.social_welfare,
      calculationMethod: dto.calculation_method,
      managerId: dto.manager_id,
    };
  }
}
