import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { findAccount } from '../../auth/accounts';
import { TokenService } from '../../auth/token/token.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ownerOf } from './price-snapshot.service';
import type { SnapshotOwner } from './price-snapshot.service';

/** Public routes that know the caller when a business or tenant token is sent. */
@Injectable()
export class OptionalOwner {
  constructor(
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  /** The business user or tenant behind the bearer token; null for no token or a bad one. */
  async of(request: Request): Promise<SnapshotOwner | null> {
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }
    for (const actor of ['business', 'ordinary'] as const) {
      const claims = await this.tokens.verify(actor, token).catch(() => null);
      const user =
        claims && (await findAccount(this.prisma, actor, claims.sub));
      if (user) {
        return ownerOf(actor, user.id);
      }
    }
    return null;
  }
}
