import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { compare } from 'bcryptjs';
import { toApiRow } from '../common/serialization/to-api-row';
import { isUuid } from '../common/validation/is-uuid';
import { ruleFailure } from '../common/validation/rule-failure';
import { PrismaService } from '../prisma/prisma.service';
import { presentBusiness } from '../users/user.presenter';
import { IssuedToken, TokenService } from './token/token.service';

type WithToken = Record<string, unknown> & IssuedToken;

/** Admin and employee logins (email or name + password) and the admin "login as". */
@Injectable()
export class StaffAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  async adminLogin(email: string, password: string): Promise<WithToken> {
    const admin = await this.prisma.admin.findUnique({ where: { email } });
    if (!admin || !(await compare(password, admin.password))) {
      throw new UnauthorizedException('auth.unauthorized_user');
    }
    const token = await this.tokens.issue('admin', admin.id);
    // The old response repeated the token as `token`.
    return {
      ...toApiRow(admin, ['password', 'createdAt', 'updatedAt']),
      token: token.access_token,
      ...token,
    };
  }

  /** A business user and a token for it, so an admin can act as that user. */
  async loginAsBusiness(userId: string): Promise<WithToken> {
    // Like Laravel's `exists`, a soft-deleted user passes validation but is then not found.
    const user = isUuid(userId)
      ? await this.prisma.user.findUnique({ where: { id: userId } })
      : null;
    if (!user) {
      throw ruleFailure('userId', 'exists');
    }
    if (user.deletedAt) {
      throw new NotFoundException();
    }
    const token = await this.tokens.issue('business', user.id);
    return { ...presentBusiness(user), ...token };
  }

  /** New route: the old API had no employee login. */
  async employeeLogin(name: string, password: string): Promise<WithToken> {
    const employee = await this.prisma.employee.findUnique({
      where: { employeeName: name },
    });
    if (!employee?.password || !(await compare(password, employee.password))) {
      throw new UnauthorizedException('auth.unauthorized_user');
    }
    const token = await this.tokens.issue('employee', employee.id);
    return { ...toApiRow(employee, ['password']), ...token };
  }
}
