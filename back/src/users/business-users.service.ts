import { userFilterWhere, type UserListFilters } from './user-list-filters';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { FILE_STORAGE } from '../common/storage/file-storage';
import { assertImageUpload } from '../common/validation/uploaded-image';
import type { FileStorage, UploadedFile } from '../common/storage/file-storage';
import { toApiRow, toCamelCase } from '../common/serialization/to-api-row';
import { isUuid } from '../common/validation/is-uuid';
import { ruleFailure } from '../common/validation/rule-failure';
import {
  paginate,
  paginateOrAll,
  PageRequest,
} from '../common/pagination/paginate';
import { Prisma, User } from '../generated/prisma/client';
import { HostResponseService } from '../chat/host-response.service';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateBusinessProfileDto } from './dto/update-business-profile.dto';
import { replaceFile } from './profile-files';
import { presentBusiness, presentPublicBusiness } from './user.presenter';

export type BusinessFiles = Partial<Record<string, UploadedFile>>;

const FOLDERS = {
  image: 'images/Business/Profile',
  logo: 'images/Business/Logo',
  seal: 'images/Business/Seal',
} as const;
// Fields that must stay unique across business users (old `Rule::unique`).
const UNIQUE_FIELDS = [
  'identity_residence',
  'email',
  'tax_number',
  'commercial_registration_no',
] as const;
type UniqueField = (typeof UNIQUE_FIELDS)[number];

/** Business user profile and account management (the user's own and the admin's). */
@Injectable()
export class BusinessUsersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    private readonly hostResponse: HostResponseService,
  ) {}

  /**
   * `{ user, review_count, average_rating }`, or null when the user does not exist.
   * `user` also has the host's chat `response_rate` and `response_time` (null with fewer than 3 chats)
   * and the reviews about the host, newest first.
   * `publicView` (no login): the private fields of the user are null.
   */
  async profile(
    id: string | undefined,
    hidePhone: boolean,
    publicView = false,
  ) {
    const user =
      id && isUuid(id)
        ? await this.prisma.user.findFirst({
            where: { id, deletedAt: null },
            include: {
              businessReviews: {
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                include: {
                  userOrdinary: {
                    select: {
                      id: true,
                      username: true,
                      companyName: true,
                      image: true,
                    },
                  },
                },
              },
            },
          })
        : null;
    if (!user) {
      return null;
    }

    const { businessReviews, ...fields } = user;
    const ratings = businessReviews.map((review) => Number(review.rating));
    const average = ratings.length
      ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
      : 0;
    return {
      user: {
        ...(publicView
          ? presentPublicBusiness(fields)
          : presentBusiness(fields)),
        ...(hidePhone && { phone: undefined }),
        ...(await this.hostResponse.of(user.id)),
        reviews: businessReviews.map(({ userOrdinary, ...review }) => ({
          ...toApiRow(review),
          user_ordinary: userOrdinary && toApiRow(userOrdinary),
        })),
      },
      review_count: ratings.length,
      average_rating: average,
    };
  }

  async updateProfile(
    id: string,
    dto: UpdateBusinessProfileDto,
    files: BusinessFiles,
    byAdmin: boolean,
  ) {
    // Like the old `exists:users,id` rule: a soft-deleted user passes it and is then "not found".
    const existing = isUuid(id)
      ? await this.prisma.user.findUnique({ where: { id } })
      : null;
    if (!existing) {
      throw ruleFailure('id', 'exists');
    }
    if (existing.deletedAt) {
      throw new NotFoundException('auth.user_not_found');
    }
    await this.assertUnique(dto, id);
    // Photo, logo and seal are shown as images (the web proxies only image types).
    for (const field of Object.keys(FOLDERS) as (keyof typeof FOLDERS)[]) {
      const file = files[field];
      if (file) {
        assertImageUpload(file, field);
      }
    }

    const { status_by_admin, ...fields } = dto;
    const data: Prisma.UserUpdateInput = Object.fromEntries(
      Object.entries(fields)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [toCamelCase(key), value]),
    );
    for (const field of Object.keys(FOLDERS) as (keyof typeof FOLDERS)[]) {
      const file = files[field];
      if (file) {
        data[field] = await replaceFile(
          this.storage,
          file,
          FOLDERS[field],
          existing[field],
        );
      }
    }
    if (byAdmin && status_by_admin) {
      data.deletedAt = new Date();
    }

    return presentBusiness(
      await this.prisma.user.update({ where: { id }, data }),
    );
  }

  /** Soft-deletes the account; its tokens stop working because the guard skips deleted users. */
  async deactivate(id: string) {
    const user = await this.findActive(id);
    return presentBusiness(
      await this.prisma.user.update({
        where: { id: user.id },
        data: { deletedAt: new Date() },
      }),
    );
  }

  async restore(id: string) {
    const user = isUuid(id)
      ? await this.prisma.user.findUnique({ where: { id } })
      : null;
    if (!user) {
      throw new NotFoundException('auth.user_not_found');
    }
    return presentBusiness(
      await this.prisma.user.update({
        where: { id },
        data: { deletedAt: null },
      }),
    );
  }

  listDeleted(page: PageRequest) {
    const where: Prisma.UserWhereInput = { deletedAt: { not: null } };
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.user.findMany({
            where,
            orderBy: [{ deletedAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          })
        ).map(presentBusiness),
      () => this.prisma.user.count({ where }),
      page,
    );
  }

  /** Active users, filtered by `search` (username, phone, email), account type, status and creation date. */
  listAll(page: PageRequest, filters: UserListFilters = {}) {
    const { search } = filters;
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...userFilterWhere<Prisma.UserWhereInput>(filters, {
        types: ['business', 'company'],
        typeField: 'typeAccount',
        statusField: 'statusAccount',
      }),
      ...(search && {
        OR: (['username', 'phone', 'email'] as const).map((field) => ({
          [field]: { contains: search, mode: 'insensitive' as const },
        })),
      }),
    };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.user.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          })
        ).map(presentBusiness),
      () => this.prisma.user.count({ where }),
      page,
    );
  }

  private async findActive(id: string): Promise<User> {
    const user = isUuid(id)
      ? await this.prisma.user.findFirst({ where: { id, deletedAt: null } })
      : null;
    if (!user) {
      throw new NotFoundException('auth.user_not_found');
    }
    return user;
  }

  /** The given fields another business user already has (old `Rule::unique`). */
  async takenFields(
    fields: Partial<Record<UniqueField, string>>,
    ignoreId: string,
  ): Promise<UniqueField[]> {
    const taken: UniqueField[] = [];
    for (const field of UNIQUE_FIELDS) {
      const value = fields[field];
      if (!value) {
        continue;
      }
      const count = await this.prisma.user.count({
        where: { [toCamelCase(field)]: value, id: { not: ignoreId } },
      });
      if (count > 0) {
        taken.push(field);
      }
    }
    return taken;
  }

  private async assertUnique(dto: UpdateBusinessProfileDto, ignoreId: string) {
    const taken = await this.takenFields(dto, ignoreId);
    if (taken.length > 0) {
      throw ruleFailure(taken, 'unique');
    }
  }
}
