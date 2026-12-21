import { userFilterWhere, type UserListFilters } from './user-list-filters';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import {
  paginate,
  paginateOrAll,
  PageRequest,
} from '../common/pagination/paginate';
import { toCamelCase } from '../common/serialization/to-api-row';
import { FILE_STORAGE } from '../common/storage/file-storage';
import type { FileStorage, UploadedFile } from '../common/storage/file-storage';
import { isUuid } from '../common/validation/is-uuid';
import { ruleFailure } from '../common/validation/rule-failure';
import { Prisma, UserOrdinary } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateOrdinaryProfileDto } from './dto/update-ordinary-profile.dto';
import { assertImage, replaceFile } from './profile-files';
import { presentOrdinary } from './user.presenter';

const IMAGE_FOLDER = 'images/Profile/UserOrdinary';
const UNIQUE_FIELDS = ['identity_residence', 'email', 'tax_number'] as const;
const PASSWORD_ROUNDS = 10;

/** Ordinary (tenant) profile and account management (the user's own and the admin's). */
@Injectable()
export class OrdinaryUsersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  async updateProfile(
    id: string,
    dto: UpdateOrdinaryProfileDto,
    image: UploadedFile | undefined,
  ) {
    assertImage(image, 'image');
    const existing = isUuid(id)
      ? await this.prisma.userOrdinary.findUnique({ where: { id } })
      : null;
    if (!existing) {
      throw ruleFailure('id', 'exists');
    }
    // The old code threw here (500); a deleted user is simply not found.
    if (existing.deletedAt) {
      throw new NotFoundException('auth.user_not_found');
    }
    await this.assertUnique(dto, id);

    const { status_by_admin, date_of_birth, ...fields } = dto;
    const data: Prisma.UserOrdinaryUpdateInput = Object.fromEntries(
      Object.entries(fields)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [toCamelCase(key), value]),
    );
    if (date_of_birth !== undefined) {
      data.dateOfBirth = new Date(date_of_birth);
    }
    if (image) {
      data.image = await replaceFile(
        this.storage,
        image,
        IMAGE_FOLDER,
        existing.image,
      );
    }
    if (dto.tax_number) {
      data.type = 'company';
    }
    if (status_by_admin) {
      data.deletedAt = new Date();
    }

    return presentOrdinary(
      await this.prisma.userOrdinary.update({ where: { id }, data }),
    );
  }

  /**
   * The user's own profile; an admin asks for any user by id. Null when there is none.
   * `last_update_password_at` is the date itself (ISO), next to the old "3 days ago" text.
   */
  async show(id: string | undefined, onlyActive: boolean) {
    const user =
      id && isUuid(id)
        ? await this.prisma.userOrdinary.findFirst({
            where: {
              id,
              deletedAt: null,
              ...(onlyActive && { status: 'active' }),
            },
          })
        : null;
    return (
      user && {
        ...presentOrdinary(user),
        last_update_password_at: user.lastUpdatePassword?.toISOString() ?? null,
      }
    );
  }

  /** Soft-deletes the account; its tokens stop working because the guard skips deleted users. */
  async deactivate(id: string) {
    const user = await this.findActive(id);
    return presentOrdinary(
      await this.prisma.userOrdinary.update({
        where: { id: user.id },
        data: { deletedAt: new Date() },
      }),
    );
  }

  async restore(id: string) {
    const user = isUuid(id)
      ? await this.prisma.userOrdinary.findUnique({ where: { id } })
      : null;
    if (!user) {
      throw new NotFoundException('auth.user_not_found');
    }
    return presentOrdinary(
      await this.prisma.userOrdinary.update({
        where: { id },
        data: { deletedAt: null },
      }),
    );
  }

  /** The old password is checked unless the account has none yet (then it may be left out). */
  async updatePassword(
    user: UserOrdinary,
    oldPassword: string | undefined,
    newPassword: string,
  ) {
    if (user.password && !(await compare(oldPassword ?? '', user.password))) {
      throw new BadRequestException('auth.incorrect_old_password');
    }
    return presentOrdinary(
      await this.prisma.userOrdinary.update({
        where: { id: user.id },
        data: {
          password: await hash(newPassword, PASSWORD_ROUNDS),
          lastUpdatePassword: new Date(),
        },
      }),
    );
  }

  listDeleted(page: PageRequest) {
    const where: Prisma.UserOrdinaryWhereInput = { deletedAt: { not: null } };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.userOrdinary.findMany({
            where,
            orderBy: [{ deletedAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          })
        ).map(presentOrdinary),
      () => this.prisma.userOrdinary.count({ where }),
      page,
    );
  }

  /** Active users, filtered by `search` (username, company, email, phone), customer type, status and creation date. */
  listAll(page: PageRequest, filters: UserListFilters = {}) {
    const { search } = filters;
    const where: Prisma.UserOrdinaryWhereInput = {
      deletedAt: null,
      ...userFilterWhere<Prisma.UserOrdinaryWhereInput>(filters, {
        types: ['individual', 'company'],
        typeField: 'type',
        statusField: 'status',
      }),
      ...(search && {
        OR: (['username', 'companyName', 'email', 'phone'] as const).map(
          (field) => ({
            [field]: { contains: search, mode: 'insensitive' as const },
          }),
        ),
      }),
    };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.userOrdinary.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          })
        ).map(presentOrdinary),
      () => this.prisma.userOrdinary.count({ where }),
      page,
    );
  }

  private async findActive(id: string): Promise<UserOrdinary> {
    const user = isUuid(id)
      ? await this.prisma.userOrdinary.findFirst({
          where: { id, deletedAt: null },
        })
      : null;
    if (!user) {
      throw new NotFoundException('auth.user_not_found');
    }
    return user;
  }

  private async assertUnique(dto: UpdateOrdinaryProfileDto, ignoreId: string) {
    const taken: string[] = [];
    for (const field of UNIQUE_FIELDS) {
      const value = dto[field];
      if (!value) {
        continue;
      }
      const count = await this.prisma.userOrdinary.count({
        where: { [toCamelCase(field)]: value, id: { not: ignoreId } },
      });
      if (count > 0) {
        taken.push(field);
      }
    }
    if (taken.length > 0) {
      throw ruleFailure(taken, 'unique');
    }
  }
}
