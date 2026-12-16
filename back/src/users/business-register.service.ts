import { ConflictException, Injectable } from '@nestjs/common';
import { PhoneLoginService } from '../auth/phone-login.service';
import { ValidationFailedException } from '../common/validation/validation-failed.exception';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessUsersService } from './business-users.service';
import { presentBusiness } from './user.presenter';
import {
  CompleteBusinessProfileDto,
  RegisterBusinessDto,
} from './dto/register-business.dto';

/** What the sign-up fills in. An account with any of them set already has a profile. */
const PROFILE_FIELDS = [
  'username',
  'companyName',
  'email',
  'commercialRegistrationNo',
  'cityId',
] as const;

export const hasProfile = (
  user: Pick<User, (typeof PROFILE_FIELDS)[number]>,
): boolean => PROFILE_FIELDS.some((field) => !!user[field]?.trim());

const issue = (path: string, rule: 'unique' | 'exists') => ({
  path,
  rule,
  args: {},
  fallback: `The ${path} is invalid.`,
});

/**
 * Service-provider sign-up from the web. A provider is a business account (`users`).
 * The code that `business/login` sent is checked exactly like `business/checkCode`; then the
 * profile is saved and the same login answer (account + token) is returned. The account
 * works at once (no approval step). An account that logged in already (phone only) saves the
 * same profile with `completeProfile`.
 */
@Injectable()
export class BusinessRegisterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly phoneLogin: PhoneLoginService,
    private readonly users: BusinessUsersService,
  ) {}

  /**
   * Errors, after the code is right (a refusal keeps the code usable):
   * 409 `auth.account_exists` when the phone's account already has a profile (nothing is
   * changed); 422 when the email or the commercial registration number belongs to another
   * business account (`unique`, as on the profile page) or the city is unknown (`exists`).
   */
  register(dto: RegisterBusinessDto) {
    return this.phoneLogin.checkCode('business', dto.phone, dto.code, (id) =>
      this.saveProfile(id, dto, 'auth.account_exists'),
    );
  }

  /**
   * `business/register/profile`: the same profile for the logged-in business account (the web
   * checks the code with `business/checkCode` first). Same rules as `register`; 409
   * `auth.profile_exists` when the account already has a profile. Answers the account.
   */
  async completeProfile(userId: string, dto: CompleteBusinessProfileDto) {
    await this.saveProfile(userId, dto, 'auth.profile_exists');
    return presentBusiness(
      await this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    );
  }

  /** Checks and saves the sign-up fields of account `id`; `conflict` when it has a profile. */
  private async saveProfile(
    id: string,
    dto: CompleteBusinessProfileDto,
    conflict: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id },
    });
    if (hasProfile(user)) {
      throw new ConflictException(conflict);
    }
    const cr = dto.commercial_registration_no || undefined;
    const taken = await this.users.takenFields(
      { email: dto.email, commercial_registration_no: cr },
      id,
    );
    const city = await this.prisma.city.findFirst({
      where: { id: dto.city_id, deletedAt: null },
      select: { id: true },
    });
    const issues = [
      ...taken.map((field) => issue(field, 'unique')),
      ...(city ? [] : [issue('city_id', 'exists')]),
    ];
    if (issues.length > 0) {
      throw new ValidationFailedException(issues);
    }
    await this.prisma.user.update({
      where: { id },
      data: {
        username: dto.username,
        companyName: dto.company_name,
        email: dto.email,
        cityId: dto.city_id,
        ...(cr && { commercialRegistrationNo: cr }),
      },
    });
  }
}
