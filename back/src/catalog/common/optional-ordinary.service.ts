import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { findAccount } from '../../auth/accounts';
import { TokenService } from '../../auth/token/token.service';
import { PrismaService } from '../../prisma/prisma.service';

/** Public routes that behave differently for a logged-in tenant (`Auth::guard('api_ord')->check()`). */
@Injectable()
export class OptionalOrdinary {
  constructor(
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  /** Id of the tenant behind the bearer token, or null (no token, wrong actor, bad token). */
  async idOf(request: Request): Promise<string | null> {
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }
    try {
      const claims = await this.tokens.verify('ordinary', token);
      const user = await findAccount(this.prisma, 'ordinary', claims.sub);
      return user?.id ?? null;
    } catch {
      return null;
    }
  }
}
